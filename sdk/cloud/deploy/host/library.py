"""What a workspace's library still asks of its own server (index-run.ts, raea-platform): a frame of a file while the
caller waits (library_media.py), from the one copy renders read too (originals.py), and search words, answered by the
indexer's own server (indexer/cloud-server.ts), kept up with its model loaded. A file's proxy and index are made in a
container of its own on Cloudflare (library-box.ts)."""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import threading
import urllib.error
import urllib.request
import uuid
from pathlib import Path

import farm_media
from jobs import IMAGE, THREADS, Blobs, put
from link import Gone, TooLarge
from originals import Originals

FRAME_MOST = 2 << 30  # the largest file fetched for a frame alone: a phone's minute of 4K is about 400 MB
FRAME_MOST_S = 300
INDEXER = "raea-library:1"
SEARCH_PORT = int(os.environ.get("RAEA_HOST_SEARCH_PORT", "8091"))
MEDIA = Path(__file__).resolve().parent / "library_media.py"


class Library:
    def __init__(self, root: Path, docker=("docker",), blobs: Blobs | None = None):
        self.dir, self.docker = root / "library", list(docker)
        self.blobs = blobs or Blobs(root / "blobs")
        self.originals = Originals(root, self.blobs)
        shutil.rmtree(self.dir, ignore_errors=True)  # frames a restart cut off
        self.dir.mkdir(parents=True)
        self.pass_ = uuid.uuid4().hex

    def start(self):
        threading.Thread(target=self.search, daemon=True).start()

    def search(self):
        """search words' server, made anew with this process's pass; Docker keeps it up"""
        subprocess.run([*self.docker, "rm", "-f", "raea-search"], capture_output=True)
        r = subprocess.run([*self.docker, "run", "-d", "--init", "--pull=never", "--name", "raea-search", "--restart=unless-stopped", "--cap-drop=ALL", "--security-opt=no-new-privileges",
                            "--read-only", "--tmpfs", "/tmp", "--memory", "4g", "--cpus=4", "--pids-limit=256", "-p", f"127.0.0.1:{SEARCH_PORT}:8080",
                            "-e", "RAEA_INGEST_TOKEN", INDEXER, "node", "/app/cloud-server.mjs"], capture_output=True, text=True, env={**os.environ, "RAEA_INGEST_TOKEN": self.pass_})
        if r.returncode:
            print(f"raea host: no search: {r.stderr.strip()[-300:]}", flush=True)

    def embed(self, texts: list) -> tuple[int, bytes]:
        q = urllib.request.Request(f"http://127.0.0.1:{SEARCH_PORT}/v1/embed", json.dumps({"texts": texts}).encode(), {"authorization": f"Bearer {self.pass_}", "content-type": "application/json"})
        try:
            with urllib.request.urlopen(q, timeout=60) as r:
                return r.status, r.read()
        except urllib.error.HTTPError as e:
            return e.code, e.read()
        except OSError as e:
            return 503, json.dumps({"error": f"search isn't up: {e}"}).encode()

    def frame(self, body: dict) -> tuple[bytes | None, dict]:
        """a frame's JPEG, made while the caller waits; or why there's none"""
        d = self.dir / f"frame-{uuid.uuid4()}"
        d.mkdir(mode=0o700)
        try:
            put(d / "in.json", body)
            try:
                self.original(d, limit=FRAME_MOST)
            except Gone as e:
                return None, {"status": 502, "error": str(e)}
            except TooLarge as e:
                return None, {"status": 413, "error": str(e)}
            r = self.container(d)
            if (d / "frame.jpg").exists() and not r.returncode:
                return (d / "frame.jpg").read_bytes(), {}
            said = d / "frame.jpg.json"
            return None, json.loads(said.read_text()) if said.exists() else {"status": 422, "error": f"stopped ({r.returncode})"}
        finally:
            shutil.rmtree(d, ignore_errors=True)
            self.originals.sweep()

    def original(self, d: Path, limit=None):
        """the job's file by its own name in the job's folder, read-only there: a link to the cache, which keeps it while it's named"""
        job = json.loads((d / "in.json").read_text())
        oid = self.originals.bring(job.pop("url"), job.pop("key", None), limit)
        name = re.sub(r"[^\w.-]+", "_", os.path.basename(job.get("name") or "file"))[-120:] or "file"
        at = farm_media.named(str(self.blobs.dir), oid, name, str(d / "named"))
        put(d / "in.json", {**job, "file": f"/job/{os.path.relpath(at, d)}", "sha256": oid})

    def container(self, d: Path) -> subprocess.CompletedProcess:
        name = f"raea-library-{d.name}"
        cmd = [*self.docker, "run", "--rm", "--init", "--pull=never", "--name", name, "--cap-drop=ALL", "--security-opt=no-new-privileges",
               "--read-only", "--tmpfs", "/tmp", "--memory", "2g", "--cpus=8", f"--cpuset-cpus={THREADS}", "--cpu-shares=128", "--pids-limit=512", "--network", "none",
               "--user", f"{os.getuid()}:{os.getgid()}", "-v", f"{d}:/job", "-v", f"{d / 'named'}:/job/named:ro", "-v", f"{MEDIA}:/opt/library_media.py:ro", IMAGE, "python3", "-B", "/opt/library_media.py", "/job/in.json", "/job/frame.jpg"]
        try:
            return subprocess.run(cmd, capture_output=True, text=True, errors="replace", timeout=FRAME_MOST_S)
        except subprocess.TimeoutExpired:
            subprocess.run([*self.docker, "rm", "-f", name], capture_output=True)
            return subprocess.CompletedProcess(cmd, 124, "", "the file took too long")
