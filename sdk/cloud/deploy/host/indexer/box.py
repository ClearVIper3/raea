"""One library file in a container of its own on Cloudflare (../library-box.ts starts it and ends it): the original comes
down once, its proxy is made from it once, and a video is indexed from its proxy. The model sees no more in the original:
two 4K takes gave the same shots at the same times either way, their vectors 0.98 to 0.99 alike, in 60 to 70% of the
time (26 December 2026). What the index says of the file itself (its hash, its size) is the original's.

    POST /jobs  {proxy?: {id, url, put, ticket}, index?: {id, url, name, kind}}   what is wanted, said again each time it's
                asked after: {proxy: "running" | "done", ...}
    GET  /jobs/proxy | /jobs/index   its answer once done: {state: "done" | "failed", ...}
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import threading
from concurrent.futures import Future, ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import library_media as media
import link

MOST = 36 << 30  # of the container's 40 GB of disk: its image, the original and its proxy
MOST_S = 3300
INDEXER = ("node", "/app/cloud-cli.mjs")


class Box:
    def __init__(self, dir: Path, indexer=INDEXER):
        self.dir, self.indexer = dir, list(indexer)
        self.pool, self.lock = ThreadPoolExecutor(4), threading.Lock()
        self.jobs: dict[str, tuple[str, Future]] = {}  # by kind: the id it was asked under, and its answer
        self.once: dict[str, Future] = {}

    def ask(self, wants: dict) -> dict:
        with self.lock:
            for kind, job in wants.items():
                if self.jobs.get(kind, ("",))[0] != job["id"]:
                    self.jobs[kind] = (job["id"], self.pool.submit(self.run, kind, job))
            return {kind: "done" if self.jobs[kind][1].done() else "running" for kind in wants}

    def answer(self, kind: str) -> dict | None:
        job = self.jobs.get(kind)
        return job[1].result() if job and job[1].done() else None

    def run(self, kind: str, job: dict) -> dict:
        try:
            return {"state": "done", **getattr(self, kind)(job)}
        except link.Gone as e:
            return {"state": "failed", "error": str(e), **({"fetched": e.status} if e.status else {})}
        except Exception as e:  # this job's own failure
            return {"state": "failed", "error": str(e)[-400:] or repr(e)}

    def made(self, what: str, make):
        """what both jobs need, made by the first of them; a failure isn't kept"""
        with self.lock:
            f = self.once.get(what)
            mine = f is None
            if mine:
                f = self.once[what] = Future()
        if mine:
            try:
                f.set_result(make())
            except BaseException as e:
                with self.lock:
                    del self.once[what]
                f.set_exception(e)
        return f.result()

    def original(self, url: str) -> tuple[Path, str]:
        at = self.dir / "original"
        return at, self.made("original", lambda: link.fetch(url, at, MOST))

    def light(self, url: str) -> tuple[dict, Path | None]:
        """what the original is, and its proxy when it needs one"""
        src, sha = self.original(url)

        def make():
            of, needs = media.look(str(src), sha)
            if not needs:
                return of, None
            media.make(str(src), str(self.dir / "light.mp4"))
            return of, self.dir / "light.mp4"

        return self.made("light", make)

    def proxy(self, job: dict) -> dict:
        of, copy = self.light(job["url"])
        return {**of, **media.send(str(copy), of["sha256"], job["put"], job["ticket"])} if copy else of

    def index(self, job: dict) -> dict:
        src, sha = self.original(job["url"])
        of, copy = self.light(job["url"]) if job["kind"] == "video" else ({}, None)
        # by its own name: its kind is read from its ending
        named = self.dir / "named" / (re.sub(r"[^\w.-]+", "_", os.path.basename(job.get("name") or "file"))[-120:] or "file")
        named.parent.mkdir(exist_ok=True)
        if not copy and not named.exists():
            os.link(src, named)
        given, out = self.dir / "in.json", self.dir / "out.json"
        given.write_text(json.dumps({"file": str(copy or named), "name": job.get("name") or "file", "kind": job["kind"]}))
        for last in (False, True):  # Node can crash as a connection closes; a file's own failure is an answer, not this
            out.unlink(missing_ok=True)
            r = subprocess.run([*self.indexer, str(given), str(out)], capture_output=True, text=True, errors="replace", timeout=MOST_S)
            if out.exists() and not r.returncode:
                break
            if last:
                raise RuntimeError(f"stopped ({r.returncode}): {r.stderr.strip()[-300:]}")
        got = json.loads(out.read_text())
        if got.get("error"):
            raise RuntimeError(got["error"])
        if copy:
            got["fragment"].update(sha256=sha, width=of["width"], height=of["height"])
        return got


def serve(box: Box, port: int) -> ThreadingHTTPServer:
    class Ask(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def say(self, code: int, body: dict):
            b = json.dumps(body).encode()
            self.send_response(code)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(b)))
            self.end_headers()
            self.wfile.write(b)

        def do_POST(self):
            self.say(200, box.ask(json.loads(self.rfile.read(int(self.headers["content-length"])))))

        def do_GET(self):
            got = box.answer(self.path.rsplit("/", 1)[-1])
            self.say(200 if got else 404, got or {"error": "not done"})

    return ThreadingHTTPServer(("0.0.0.0", port), Ask)


if __name__ == "__main__":
    Path("/job").mkdir(exist_ok=True)
    serve(Box(Path("/job")), 8080).serve_forever()
