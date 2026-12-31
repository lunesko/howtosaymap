const $ = id => document.getElementById(id);
const main = document.querySelector('main');
let token = '', page = 0, version = 0;
let player;

function stop() {
  if (!player) return;
  player.pause();
  URL.revokeObjectURL(player.src);
  player.remove();
  player = null;
}
function logout() {
  version++;
  token = '';
  cancelBatch=true; importVersion++; $('imports').open=false; $('importRows').replaceChildren();
  $('importStats').textContent=''; $('importProgress').textContent='';
  stop();
  $('rows').replaceChildren();
  main.hidden = true;
  $('login').hidden = false;
  $('message').textContent = '';
}
async function request(path, method = 'GET', data) {
  const headers = {'X-Admin-Token':token};
  if (data) headers['Content-Type'] = 'application/json';
  const response = await fetch('/api/admin/recordings' + path, {
    headers, method, body: JSON.stringify(data), cache:'no-store'
  });
  if (response.status === 401) logout();
  if (!response.ok) throw new Error('Помилка ' + response.status + '. Перевірте доступ і дані.');
  return response;
}
async function run(action) {
  $('message').textContent = '';
  try { await action(); } catch (err) { $('message').textContent = err.message; }
}
function button(title, action) {
  const el = document.createElement('button');
  el.textContent = title;
  el.type = 'button';
  el.onclick = () => run(async () => {
    el.disabled = true;
    try { await action(); } finally { el.disabled = false; }
  });
  return el;
}
function card(row) {
  const article = document.createElement('article');
  const title = document.createElement('h3');
  title.textContent = [row.phraseKey, row.phraseText, row.city, row.speakerName, row.language].filter(Boolean).join(' · ');
  const path = '/' + encodeURIComponent(row.id);
  const actions = document.createElement('div');
  actions.className = 'actions';
  if ($('filter').value === 'archive') {
    const link = document.createElement('a');
    link.href = '/?' + new URLSearchParams({phrase:row.phraseKey, voice:row.id});
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = 'Відкрити запис';
    actions.append(link,button('Закрити скаргу',async () => {
      await request('/archive'+path+'/report','DELETE');
      await refresh();
    }));
    article.append(title,actions);
    return article;
  }
  actions.append(button('Прослухати', async () => {
    const blob = await (await request(path + '/audio')).blob();
    if (!article.isConnected) return;
    stop();
    player = new Audio(URL.createObjectURL(blob));
    player.controls = true;
    article.insertBefore(player, actions);
    await player.play();
  }));
  for (const [status,label] of Object.entries({approved:'Схвалити',rejected:'Відхилити',pending:'На перевірку'})) {
    const control = button(label,async () => {
      await request(path,'PATCH',{status});
      await refresh();
    });
    control.dataset.action = status;
    actions.append(control);
  }
  actions.append(button('Видалити',async () => {
    if (!confirm('Видалити запис і файл назавжди?')) return;
    await request(path,'DELETE');
    await refresh();
  }));
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = 'Редагувати запис';
  const form = document.createElement('form');
  const fields = {phraseText:'Текст',city:'Місто',country:'Країна',language:'Мова',dialect:'Діалект',lat:'Широта',lng:'Довгота'};
  for (const [key,name] of Object.entries(fields)) {
    const label = document.createElement('label');
    label.textContent = name;
    const input = document.createElement('input');
    input.value = row[key] ?? '';
    input.name = key;
    input.required = key !== 'dialect';
    if (key === 'lat' || key === 'lng') {
      input.type = 'number';
      input.step = 'any';
    }
    label.append(input);
    form.append(label);
  }
  const scope = document.createElement('select');
  scope.name = 'scope';
  scope.setAttribute('aria-label','Тип місця');
  for (const [key,name] of Object.entries({city:'Місто',region:'Регіон',country:'Країна',area:'Мовний ареал'})) {
    scope.add(new Option(name,key));
  }
  scope.value = row.scope || 'city';
  form.append(scope);
  const save = document.createElement('button');
  save.textContent = 'Зберегти';
  form.append(save);
  form.onsubmit = event => {
    event.preventDefault();
    run(async () => {
      await request(path+'/metadata','PUT',Object.fromEntries(new FormData(form)));
      await refresh();
    });
  };
  details.append(summary,form);
  article.append(title,actions,details);
  return article;
}
async function refresh() {
  const seq = ++version;
  const filter = $('filter').value;
  const {counts,rows} = await (await request('?filter='+filter+'&page='+page)).json();
  if (seq !== version) return;
  if (!rows.length && page) {page--; return refresh();}
  stop();
  $('login').hidden = true;
  main.hidden = false;
  $('stats').textContent = [...$('filter').options].map(o=>o.text+' · '+counts[o.value]).join(' | ');
  $('rows').replaceChildren(...rows.map(card));
  if (!rows.length) $('rows').textContent = 'Черга порожня';
  $('page').textContent = String(page+1);
  $('prev').disabled = page === 0;
  $('next').disabled = (page+1)*20 >= counts[filter];
}
async function dictionary() {
  const terms = await (await fetch('/api/phrases')).json();
  updateTerms(terms);
  $('terms').replaceChildren(new Option('Нова фраза',''),...terms.map(t=>new Option(t.labelUk,t.id)));
  $('terms').onchange = () => {
    const term = terms.find(t=>t.id === $('terms').value);
    const inputs = $('dictionary').elements;
    inputs.namedItem('id').value = term?.id ?? '';
    inputs.uk.value = term?.labelUk ?? '';
    inputs.en.value = term?.labelEn ?? '';
  };
  $('terms').onchange();
}
$('login').onsubmit = e => {
  e.preventDefault();
  token = e.target.elements.token.value.trim();
  e.target.reset();
  page = 0;
  run(async()=>{await refresh(); if(token) await dictionary();});
};
$('dictionary').onsubmit = e => {
  e.preventDefault();
  run(async()=>{
    await request('/dictionary','PUT',Object.fromEntries(new FormData(e.target)));
    await dictionary();
    $('message').textContent='Фразу збережено';
  });
};
$('filter').onchange = () => {page=0; run(refresh);};
$('reload').onclick = () => run(refresh);
$('prev').onclick = () => {page--; run(refresh);};
$('next').onclick = () => {page++; run(refresh);};
$('logout').onclick = logout;
window.addEventListener('pagehide',logout);

// Imported audio stays separate from community submissions and their ownership keys.
let importVersion=0, importPage=0, cancelBatch=false, running=false, termsForImport=[];
const names=new Intl.DisplayNames(['uk'],{type:'language'});
function updateTerms(terms){
  termsForImport=terms;
  $('importPhrase').replaceChildren(new Option('Усі без голосу',''),
    ...terms.map(t=>new Option(t.labelUk+' ('+t.voiceCount+')',t.id)));
  updateLanguages();
}
function updateLanguages(){
  const current=$('importLang').value;
  const langs=new Set();
  for(const t of selectedTerms())for(const lang of Object.keys(t.words))langs.add(lang);
  $('importLang').replaceChildren(...[...langs].sort().map(lang=>new Option(names.of(lang),lang)));
  if(langs.has(current))$('importLang').value=current;
  else if(langs.has('uk'))$('importLang').value='uk';
}
function selectedTerms(){
  const id=$('importPhrase').value;
  return termsForImport.filter(t=>id?t.id===id:!t.voiceCount);
}
function node(tag,text){
  const el=document.createElement(tag);
  el.textContent=text;
  return el;
}
function link(label,url){
  const a=node('a',label);
  a.href=url;
  a.target='_blank';
  a.rel='noopener noreferrer';
  return a;
}
function importedCard(row){
  const path='/imports/'+encodeURIComponent(row.id);
  const card=document.createElement('article');
  const term=termsForImport.find(t=>t.id===row.phraseKey);
  card.append(node('h3',row.phraseText+' · '+names.of(row.language)+' → '+(term?.labelUk||row.phraseKey)),
    node('p',row.city+' · '+({area:'орієнтир, місце невідоме',country:'країна',city:'місто'})[row.scope]),
    link(row.importProvider==='commons'?'Wikimedia Commons':'Tatoeba',row.source),' · ',
    link(row.license,row.licenseUrl),' · ',row.attributionUrl?link(row.credit,row.attributionUrl):row.credit);
  if(row.reviewNote)card.append(node('p',row.reviewNote));
  const actions=document.createElement('div');
  actions.className='actions';
  const review=async decision=>{
    await request(path+'/review?decision='+decision+'&confirmed='+(decision==='approve'),'PUT');
    await refreshImports();
    await dictionary();
  };
  if(row.status==='pending'){
    actions.append(button('Завантажити аудіо',async()=>{
      await request(path+'/prepare','PUT');
      $('importProgress').textContent='Готово. Відкрийте чергу «Прослухати».';
      await refreshImports();
    }));
  }
  if(row.status==='ready'||row.status==='approved'){
    let heard=false;
    const confirmBox=document.createElement('input');
    confirmBox.type='checkbox';
    const publish=button('Опублікувати',()=>review('approve'));
    const gate=()=>{publish.disabled=!heard||!confirmBox.checked;};
    confirmBox.onchange=gate;
    gate();
    actions.append(button('Прослухати',async()=>{
      const blob=await (await request(path+'/audio')).blob();
      if(!card.isConnected||!token)return;
      stop();
      player=new Audio(URL.createObjectURL(blob));
      player.controls=true;
      const preview=player;
      preview.addEventListener('ended',()=>{
        heard=preview.played.length===1&&preview.played.start(0)<0.1&&preview.played.end(0)>=preview.duration-0.1;
        gate();
      });
      card.insertBefore(preview,actions);
      await preview.play();
    }));
    if(row.status==='ready'){
      const label=document.createElement('label');
      label.className='check';
      label.append(confirmBox,'Перевірено звук, фразу, місце, автора та ліцензію за джерелом');
      card.append(label);
      actions.append(publish);
    }
  }
  if(row.status==='rejected')actions.append(button('Повернути в кандидати',()=>review('restore')));
  else actions.append(button(row.status==='approved'?'Зняти з публікації':'Відхилити',async()=>{
    if(confirm('Вилучити локальне аудіо та відхилити запис?'))await review('reject');
  }));
  card.append(actions);
  return card;
}
async function getImports(status,page){
  return (await request('/imports?status='+status+'&page='+page)).json();
}
async function refreshImports(){
  const seq=++importVersion;
  const status=$('importState').value;
  const {rows,counts}=await getImports(status,importPage);
  if(seq!==importVersion||!token)return;
  if(!rows.length&&importPage){importPage--;return refreshImports();}
  stop();
  $('importStats').textContent=[...$('importState').options].map(o=>o.text+' · '+counts[o.value]).join(' | ');
  $('importRows').replaceChildren(...rows.map(importedCard));
  if(!rows.length)$('importRows').textContent='Черга порожня';
  $('importPage').textContent=String(importPage+1);
  $('importPrev').disabled=!importPage;
  $('importNext').disabled=(importPage+1)*20>=counts[status];
  $('prepareAll').disabled=running||!counts.pending;
}
async function batch(search){
  if(running)return;
  running=true;
  cancelBatch=false;
  $('discover').disabled=$('prepareAll').disabled=true;
  $('cancelImport').hidden=false;
  const progress=$('importProgress');
  const lang=$('importLang').value, provider=$('provider').value;
  try{
    const work=[];
    if(search){
      const selection=$('importPhrase').value;
      if(!selection)termsForImport=await (await fetch('/api/phrases',{cache:'no-store'})).json();
      for(const t of selectedTerms())if(t.words[lang])work.push(t.id);
    }else{
      for(let i=0;!cancelBatch&&token;i++){
        const {rows,counts}=await getImports('pending',i);
        work.push(...rows.map(r=>r.id));
        if(work.length>=counts.pending||!rows.length)break;
      }
    }
    let added=0,errors=0,done=0;
    for(const key of work){
      if(cancelBatch||!token)break;
      progress.textContent='Обробка '+(done+1)+' / '+work.length;
      try{
        if(search){
          const result=await request('/imports/search?'+new URLSearchParams({provider,key,lang}),'PUT');
          added+=(await result.json()).added;
        }else{
          await request('/imports/'+encodeURIComponent(key)+'/prepare','PUT');
          added++;
        }
      }catch{errors++;}
      done++;
      if(done<work.length)await new Promise(resolve=>setTimeout(resolve,1200));
    }
    if(!token)return;
    progress.textContent='Оброблено '+done+' з '+work.length+'. '+(search?'Нових кандидатів':'Завантажено')+
      ' — '+added+'. Помилки або дублікати — '+errors+'.';
    $('importState').value=search?'pending':'ready';
    importPage=0;
  }finally{
    running=false;
    $('cancelImport').hidden=true;
    $('discover').disabled=false;
    if(token)await refreshImports();
  }
}
$('discovery').onsubmit=e=>{e.preventDefault();run(()=>batch(true));};
$('importPhrase').onchange=updateLanguages;
$('cancelImport').onclick=()=>{cancelBatch=true;};
$('prepareAll').onclick=()=>run(()=>batch(false));
$('imports').ontoggle=()=>{if($('imports').open)run(refreshImports);else stop();};
$('importState').onchange=()=>{importPage=0;run(refreshImports);};
$('importPrev').onclick=()=>{importPage--;run(refreshImports);};
$('importNext').onclick=()=>{importPage++;run(refreshImports);};
