import hashlib
import io
import runpy
import tarfile
import tempfile
import unittest
import zipfile
from pathlib import Path

m=runpy.run_path(str(Path(__file__).resolve().parents[1]/"ops/pull-release.py"))
sha="a"*40

class Delivery(unittest.TestCase):
    def test_retry_public_without_redeploy(self):
        from unittest.mock import patch
        import subprocess
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            current=root/"current"
            current.mkdir()
            for f in [root/".env",current/"compose.prod.yml",current/".deployed-sha"]:
                f.write_text(sha)
            sync=m["sync"]
            with patch.dict(sync.__globals__,ROOT=root,head=lambda:sha), patch("subprocess.run") as run:
                run.side_effect=[subprocess.CalledProcessError(1,"health"),None]
                with self.assertRaises(subprocess.CalledProcessError):
                    sync()
                self.assertFalse((current/".verified-sha").exists())
                sync()
                sync()
                self.assertEqual((current/".verified-sha").read_text(),sha)
                self.assertEqual(run.call_count,2)

    def test_main_only(self):
        run=dict(head_sha=sha,head_branch="main",event="push",status="completed",
                 conclusion="success",head_repository=dict(full_name="lunesko/howtosaymap"))
        for event in ("push","workflow_dispatch"):
            self.assertTrue(m["select_run"]([dict(run,event=event)],sha))
        for change in (dict(head_sha="b"*40),dict(head_branch="other"),dict(event="pull_request"),
                       dict(conclusion="failure"),dict(status="queued"),dict(head_repository=None),
                       dict(head_repository=dict(full_name="other/howtosaymap"))):
            self.assertIsNone(m["select_run"]([{**run,**change}],sha))

    def test_delivery(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            archive=root/"artifact.zip"
            for path in ("ops/deploy.sh","ops/../../escape","/etc/foo",".env","ops/link"):
                stream=io.BytesIO()
                with tarfile.open(fileobj=stream,mode="w") as tar:
                    entry=tarfile.TarInfo(path)
                    if path=="ops/link":
                        entry.type=tarfile.SYMTYPE
                        entry.linkname="/etc"
                    entry.size=3
                    tar.addfile(entry,io.BytesIO(b"abc"))
                with zipfile.ZipFile(archive,"w") as z:
                    z.writestr("release.tar",stream.getvalue())
                digest="sha256:"+hashlib.sha256(archive.read_bytes()).hexdigest()
                with self.assertRaises(ValueError):
                    m["unpack"](archive,"wrong",root)
                if path=="ops/deploy.sh":
                    m["unpack"](archive,digest,root)
                    self.assertEqual((root/path).read_bytes(),b"abc")
                else:
                    with self.assertRaises(ValueError):
                        m["unpack"](archive,digest,root)

    def test_alert_webhook_on_failure(self):
        import json
        from unittest.mock import patch, MagicMock
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            (root/".alert-webhook").write_text("https://alerts.example.test/hook")
            captured=[]
            def fake_urlopen(req, timeout=10):
                captured.append((req.full_url, json.loads(req.data.decode("utf-8"))))
                resp=MagicMock()
                resp.__enter__.return_value=resp
                return resp
            run_with_alerts=m["run_with_alerts"]
            with patch.dict(run_with_alerts.__globals__, ROOT=root, sync=lambda: (_ for _ in ()).throw(RuntimeError("boom"))), \
                 patch.dict(m["notify_failure"].__globals__, ROOT=root), \
                 patch("urllib.request.urlopen", side_effect=fake_urlopen):
                with self.assertRaisesRegex(RuntimeError, "boom"):
                    run_with_alerts()
            self.assertEqual(len(captured), 1)
            self.assertEqual(captured[0][0], "https://alerts.example.test/hook")
            self.assertIn("boom", captured[0][1]["text"])

    def test_atlas_catalog_and_licenses(self):
        import json
        repo = Path(__file__).resolve().parents[1]
        atlas = json.loads((repo / "backend/src/main/resources/atlas.json").read_text(encoding="utf-8"))
        phrase_ids = set()
        for phrase in atlas["phrases"]:
            self.assertTrue(phrase.get("id"))
            self.assertTrue(phrase.get("labelUk"))
            self.assertTrue(phrase.get("labelEn"))
            phrase_ids.add(phrase["id"])
        for ctx_key, ctx_val in atlas.get("contexts", {}).items():
            self.assertIn(ctx_key.split(":")[0], phrase_ids, ctx_key)
            self.assertTrue(ctx_val.get("uk") and ctx_val.get("en"), ctx_key)
        allowed_licenses = {"CC0 1.0", "Public domain", "CC BY 3.0 US", "CC BY 4.0", "CC BY-SA 3.0", "CC BY-SA 4.0"}
        for voice in atlas["voices"]:
            self.assertIn(voice.get("phraseKey"), phrase_ids, voice.get("id"))
            self.assertTrue(voice.get("source"), voice.get("id"))
            self.assertTrue(voice.get("licenseUrl"), voice.get("id"))
            self.assertTrue(voice.get("speakerName") or voice.get("credit"), voice.get("id"))
            self.assertIn(voice.get("license"), allowed_licenses, voice.get("id"))
        places = json.loads((repo / "frontend/src/places.json").read_text(encoding="utf-8"))
        self.assertGreaterEqual(len(places), 48)
        for place in places:
            for field in ("uk", "en", "countryUk", "countryEn"):
                self.assertTrue(place.get(field), place)
            self.assertTrue(-90 <= place["lat"] <= 90, place)
            self.assertTrue(-180 <= place["lon"] <= 180, place)

if __name__=="__main__":
    unittest.main()
