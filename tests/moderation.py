"""Run against a disposable local Docker Compose stack."""
import io
import json
import os
import tempfile
import subprocess
import time
import uuid
import wave
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

base = 'http://127.0.0.1:8088/api/'
admin = {'X-Admin-Token': os.environ['ADMIN_TOKEN']}
key = str(uuid.uuid4())


def call(path, method='GET', data=None, headers=None, expected=200):
    req = Request(base + path, data=data, headers=headers or {}, method=method)
    try:
        with urlopen(req, timeout=15) as response:
            code, body = response.status, response.read()
    except HTTPError as error:
        code, body = error.code, error.read()
        if code == 429 and method == 'POST':
            # Respect the 10 writes/minute limiter on the isolated Compose proxy.
            time.sleep(6.2)
            try:
                with urlopen(req, timeout=15) as response:
                    code, body = response.status, response.read()
            except HTTPError as retry:
                code, body = retry.code, retry.read()
    assert code == expected, (path, code, expected, body[:200])
    return body


def upload(audio, consent='true', expected=201, owner=key, phrase='hello', text='Привіт'):
    boundary = uuid.uuid4().hex
    fields = dict(phraseKey=phrase, phraseText=text, language='uk-UA',
                  country='Україна', city='Kharkiv', lat=50, lng=36.23,
                  consent=consent, ownershipKey=owner)
    body = b''
    for name, value in fields.items():
        body += f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode()
    body += f'--{boundary}\r\nContent-Disposition: form-data; name="audio"; filename="clip.wav"\r\nContent-Type: audio/wav\r\n\r\n'.encode()
    body += audio + f'\r\n--{boundary}--\r\n'.encode()
    result = call('recordings', 'POST', body, {'Content-Type':'multipart/form-data; boundary='+boundary}, expected)
    return json.loads(result)


def fixture(seconds):
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as wav:
        wav.setparams((1, 2, 16000, 0, 'NONE', ''))
        wav.writeframes(bytes(32000 * seconds))
    return buf.getvalue()


for attempt in range(60):
    try:
        phrases = json.loads(call('phrases'))
        if any(p['id'] == 'hello' for p in phrases):
            break
    except (URLError, AssertionError):
        pass
    time.sleep(2)
else:
    raise RuntimeError('API did not initialize')
def details(key):
    return json.loads(call('phrases/'+key+'/details'))

hello = details('hello')
index = {p['id']:p['aliases'] for p in phrases}
counts = {p['id']:p['voiceCount'] for p in phrases}
assert counts['hello'] >= 1 and counts['water'] == 0
initial_hello_count = counts['hello']
for voice in json.load(open('backend/src/main/resources/atlas.json'))['voices']:
    if voice['status']=='approved':
        assert voice['phraseText'] in index[voice['phraseKey']]
archive_id=hello['recordings'][0]['id']
call('recordings/'+archive_id+'/report','POST',b'')
archive_queue='admin/recordings?filter=archive'
assert archive_id in [r['id'] for r in json.loads(call(archive_queue,headers=admin))['rows']]
call('admin/recordings/archive/'+archive_id+'/report','DELETE',headers=admin)
assert not json.loads(call(archive_queue,headers=admin))['counts']['archive']
variants = {t['text']:t for t in hello['translations']}
assert variants['Bonjour']['hasAudio'] and not variants['Salut']['hasAudio']
assert variants['Oi']['contextUk'] != variants['Olá']['contextUk']
assert any(r['scope']=='area' for r in hello['recordings'])
assert any(r['languageUk']=='Швейцарська німецька' for r in hello['recordings'])
call('phrases/unknown/details', expected=404)
clip = fixture(1)
# The build never depends on external providers. Seed a prepared review fixture
# directly into the disposable MongoDB only, then use the real HTTP API.
imports = 'admin/recordings/imports'
call(imports+'?status=pending',expected=401)
def queue(status,page=0):
    return json.loads(call(imports+'?status='+status+'&page='+str(page),headers=admin))
pending=queue('pending')
assert pending['counts']['pending']==28, pending['counts']
candidates=pending['rows']+queue('pending',1)['rows']
assert len({r['id'] for r in candidates})==28
candidate=next(r for r in candidates if r['phraseKey']=='water' and r['language']=='uk')
assert candidate['city']=='Київ'
cid=candidate['id']
action=imports+'/'+cid
public=candidate['audioUrl'].removeprefix('/api/')
def decide(decision, expected=200, confirmed=False):
    call(action+'/review?decision='+decision+'&confirmed='+str(confirmed).lower(),'PUT',b'',admin,expected)
call(public,expected=404)
decide('approve',409,True)
import base64
fixture_audio=base64.b64encode(clip).decode()
script='db.archive.updateOne({_id:"'+cid+'"},{$set:{status:"ready",importAudio:BinData(0,"'+fixture_audio+'")}})'
subprocess.run(['docker','compose','exec','-T','mongo','mongosh','--quiet','howtosaymap','--eval',script],check=True)
call(public,expected=404)
assert call(action+'/audio',headers=admin)==clip
assert 'importAudio' not in queue('ready')['rows'][0]
decide('approve',400)
decide('approve',confirmed=True)
assert call(public)==clip
published=next(v for v in details('water')['recordings'] if v['id']==cid)
assert published['credit']==candidate['credit'] and published['licenseUrl']==candidate['licenseUrl']
assert not {'importAudio','reviewNote','importDigest'}.intersection(published)
decide('reject')
call(public,expected=404)
assert not details('water')['recordings']
decide('restore')
assert queue('pending')['counts']['pending']==28
print('Archive import queue, privacy, attribution, publication and withdrawal passed')

for wrong in ('Hi', 'Ні'):
    upload(clip, expected=400, phrase='good_morning', text=wrong)
upload(clip, expected=400, phrase='unknown')
upload(clip, 'false', 400)
upload(b'not audio', expected=400)
upload(fixture(11), expected=400)
row = upload(clip)
assert row['city'] == 'Харків' and row['scope']=='city'
assert not any(v['id']==row['id'] for v in details('hello')['recordings'])
assert row['status'] == 'pending' and row['durationMs'] == 1000
assert upload(clip)['id'] == row['id']
assert json.loads(call('recordings/mine', headers={'X-Owner-Key':key}))['id']==row['id']
call('recordings/mine', headers={'X-Owner-Key':str(uuid.uuid4())},expected=404)
audio = row['audioUrl'].removeprefix('/api/')
item = 'recordings/' + row['id']
call(audio, expected=404)
call('admin/recordings/pending', expected=401)
assert call('admin/'+item+'/audio', headers=admin).startswith(b'RIFF')
def moderate(status):
    call('admin/'+item, 'PATCH', json.dumps({'status':status}).encode(),
         {**admin, 'Content-Type':'application/json'})
moderate('approved')
assert any(v['id']==row['id'] and v['cityEn']=='Kharkiv' for v in details('hello')['recordings'])
assert {p['id']:p['voiceCount'] for p in json.loads(call('phrases'))}['hello'] == initial_hello_count + 1
assert call(audio).startswith(b'RIFF')
assert row['id'] in [r['id'] for r in json.loads(call('recordings?phraseKey=hello'))]
call(item+'/report','POST', b'')
assert json.loads(call('admin/recordings?filter=reported',headers=admin))['counts']['reported'] >= 1
if os.getenv('CHECK_BACKUP') == '1':
    pending_owner = str(uuid.uuid4())
    pending_row = upload(clip, owner=pending_owner, text='Вітаю')
    assert pending_row['status'] == 'pending'
    with tempfile.TemporaryDirectory() as parent:
        dest = parent + '/backup'
        subprocess.run(['bash', 'ops/backup.sh', dest], check=True)
        subprocess.run(['bash', 'ops/restore-check.sh', dest], check=True)
        for attempt in range(30):
            try:
                assert call(audio).startswith(b'RIFF')
                break
            except (URLError, AssertionError):
                time.sleep(2)
        else:
            raise RuntimeError('Recording unavailable after restart')
    call('recordings/' + pending_row['id'], 'DELETE', headers={'X-Owner-Key': pending_owner})
moderate('rejected')
assert not any(v['id']==row['id'] for v in details('hello')['recordings'])
assert {p['id']:p['voiceCount'] for p in json.loads(call('phrases'))}['hello'] == initial_hello_count
call(audio, expected=404)
call(item, 'DELETE', headers={'X-Owner-Key':str(uuid.uuid4())}, expected=404)
# Exercise a temporary storage error on the disposable CI volume only.
if os.getenv('CHECK_BACKUP') == '1':
    def storage(script):
        return subprocess.run(['docker','compose','exec','-T','backend','sh','-ec',
            'cd /app/uploads/incoming; '+script,'test',audio.split('/')[-1]], check=True)
    storage('mv "$1" original.wav; mkdir "$1"; mv original.wav "$1/voice.wav"')
call(item, 'DELETE', headers={'X-Owner-Key':key})
if os.getenv('CHECK_BACKUP') == '1':
    call(audio,expected=404)
    call('recordings/mine',headers={'X-Owner-Key':key},expected=404)
    call('admin/'+item,'PATCH',json.dumps({'status':'approved'}).encode(),
         {**admin,'Content-Type':'application/json'},expected=404)
    storage('mv "$1/voice.wav" original.wav; rmdir "$1"; mv original.wav "$1"')
    storage('for n in $(seq 1 75); do test -e "$1" || exit 0; sleep 1; done; exit 1')
    print('Deferred audio deletion passed')
call('admin/'+item+'/audio', headers=admin, expected=404)
call('recordings/mine', headers={'X-Owner-Key':key},expected=404)
print('Moderation, retry, report, playback and deletion passed')

