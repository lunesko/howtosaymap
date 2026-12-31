#!/usr/bin/env python3
"""Pull only a successful build of the current upstream main commit."""
import hashlib
import json
import os
import re
import shutil
import subprocess
import tarfile
import tempfile
import urllib.request
import zipfile
from pathlib import Path

REPO = "lunesko/howtosaymap"
API = "https://api.github.com/repos/" + REPO
ROOT = Path.home() / "howtosaymaps"
TOKEN = ROOT / ".actions-read"


def request(path, token_file=TOKEN):
    req = urllib.request.Request(API + path, headers={"User-Agent": "HowToSayMaps-release"})
    # Don't forward the credential to the signed artifact download URL.
    req.add_unredirected_header("Authorization", "Bearer " + token_file.read_text().strip())
    return urllib.request.urlopen(req, timeout=90)


def api(path):
    with request(path) as response:
        return json.load(response)


def head():
    sha = subprocess.check_output(
        ["git", "ls-remote", "--exit-code", "https://github.com/"+REPO+".git", "refs/heads/main"],
        text=True, timeout=45).split()[0]
    if not re.fullmatch("[0-9a-f]{40}", sha):
        raise ValueError("Invalid main SHA")
    return sha


def select_run(runs, sha):
    for run in runs:
        if (run["head_sha"] == sha and run["head_branch"] == "main"
                and run["event"] in ("push", "workflow_dispatch")
                and run["status"] == "completed" and run["conclusion"] == "success"
                and (run.get("head_repository") or {}).get("full_name") == REPO):
            return run
    return None


def artifact_for(sha):
    runs = api("/actions/workflows/verify.yml/runs?branch=main&head_sha="+sha+"&status=success")
    run = select_run(runs["workflow_runs"], sha)
    if not run:
        return None
    name = f"howtosaymaps-{sha}-{run['run_attempt']}"
    items = api(f"/actions/runs/{run['id']}/artifacts")["artifacts"]
    for item in items:
        if item["name"] == name and not item["expired"]:
            return item
    raise RuntimeError("Missing or expired artifact. Run HowToSayMaps CI/CD on main again.")


def unpack(archive, digest, dest):
    checksum = hashlib.sha256()
    with archive.open("rb") as src:
        for chunk in iter(lambda: src.read(1024*1024), b""):
            checksum.update(chunk)
    if digest != "sha256:" + checksum.hexdigest():
        raise ValueError("GitHub artifact digest mismatch")
    with zipfile.ZipFile(archive) as z:
        if z.namelist() != ["release.tar"]:
            raise ValueError("Unexpected artifact layout")
        with z.open("release.tar") as data, tarfile.open(fileobj=data, mode="r|") as bundle:
            for entry in bundle:
                path = Path(entry.name)
                if (path.is_absolute() or ".." in path.parts or not path.parts or
                        path.parts[0] not in ("ops","nginx","compose.prod.yml","images.tar.gz")):
                    raise ValueError("Unexpected release path")
                if entry.isdir():
                    continue
                if not entry.isfile():
                    raise ValueError("Expected a regular file")
                target = dest / path
                target.parent.mkdir(parents=True, exist_ok=True)
                with bundle.extractfile(entry) as source, target.open("xb") as output:
                    shutil.copyfileobj(source, output, 1024*1024)


def verify_public(current, sha):
    verified = current / ".verified-sha"
    if verified.is_file() and verified.read_text().strip() == sha:
        return
    subprocess.run(["bash","ops/health.sh","https://howtosaymaps.com"],cwd=current,check=True)
    # A concurrent manual deploy must not inherit the result for a prior build.
    if (current / ".deployed-sha").read_text().strip() != sha:
        raise RuntimeError("Release changed during public checks")
    verified.write_text(sha)
    print("Public checks passed", sha)


def sync():
    os.umask(0o077)
    sha = head()
    current = ROOT / "current"
    if not (ROOT/".env").is_file() or not (current/"compose.prod.yml").is_file():
        raise RuntimeError("Expected an existing installation")
    stamp = current/".deployed-sha"
    if stamp.is_file() and stamp.read_text().strip() == sha:
        verify_public(current, sha)
        return
    item = artifact_for(sha)
    if not item:
        print("Waiting for a successful GitHub Actions run on main", sha)
        return
    failed = ROOT/".failed-artifact"
    if failed.is_file() and failed.read_text().strip() == str(item["id"]):
        raise RuntimeError("Deployment failed previously; fix the cause and rerun the workflow on main")
    if shutil.disk_usage(ROOT).free < 8*1024**3:
        raise RuntimeError("Less than 8 GiB available")
    stage = Path(tempfile.mkdtemp(prefix=sha+".", dir=ROOT/"releases"))
    try:
        archive = stage/"artifact.zip"
        with request(f"/actions/artifacts/{item['id']}/zip") as response, archive.open("xb") as output:
            shutil.copyfileobj(response, output, 1024*1024)
        unpack(archive, item["digest"], stage)
        archive.unlink()
        if head() != sha:
            print("Newer main detected. Skipping superseded build.")
            return
        print("Installing", sha, flush=True)
        failed.write_text(str(item["id"]))
        subprocess.run(["bash","ops/deploy.sh",sha],cwd=stage,check=True)
        failed.unlink()
    finally:
        if current.resolve() != stage:
            shutil.rmtree(stage)
    verify_public(current, sha)


def notify_failure(message):
    webhook = os.environ.get("ALERT_WEBHOOK_URL", "").strip()
    if not webhook:
        webhook_file = ROOT / ".alert-webhook"
        if webhook_file.is_file():
            webhook = webhook_file.read_text().strip()
    if not webhook:
        return
    try:
        payload = json.dumps({"text": f"[HowToSayMaps CD] {message}"}).encode("utf-8")
        req = urllib.request.Request(
            webhook,
            data=payload,
            headers={"Content-Type": "application/json", "User-Agent": "HowToSayMaps-release"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=10):
            pass
    except Exception as exc:
        print(f"Alert webhook failed: {exc.__class__.__name__}", flush=True)


def run_with_alerts():
    try:
        sync()
    except Exception as exc:
        notify_failure(f"Release failed: {exc}")
        raise


if __name__ == "__main__":
    run_with_alerts()
