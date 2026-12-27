"""A library file's original, on this server once: its frame and every render of it 
in blobs/ (jobs.Blobs), which came over the network once and is held under its own hash.

    originals/KEY     the hash of what KEY names; KEY is the file and its version as the platform names it, else its link's hash"""
from __future__ import annotations

import hashlib
import os
import threading
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

import farm_media
import link
from jobs import Blobs, hexes, put
from link import Gone


class Originals:
    def __init__(self, root: Path, blobs: Blobs):
        self.dir, self.blobs = root / "originals", blobs
        self.dir.mkdir(parents=True, exist_ok=True)
        self.lock, self.locks = threading.Lock(), {}

    def held(self, key: str) -> str | None:
        p = self.dir / key
        oid = p.read_text() if p.exists() else ""
        blob = self.blobs.dir / oid
        if not hexes(oid, 64) or not blob.exists():
            return None
        os.utime(blob)  # used now: let go last
        return oid

    def bring(self, url: str, key: str | None = None, limit: int | None = None) -> str:
        """the hash its original is held under in blobs/. One already here is still asked for at its link, a byte of it: what
        is cached opens nothing the workspace can no longer open"""
        key = key if key and hexes(key, 64) else hashlib.sha256(url.encode()).hexdigest()
        with self.lock:
            one = self.locks.setdefault(key, threading.Lock())
        with one:
            try:
                if oid := self.held(key):
                    farm_media.probe(url, None)
                    print(f"raea host: original {key[:12]} is here", flush=True)
                    return oid
                tmp = self.blobs.dir / f"{key}.part-{uuid.uuid4().hex}"
                try:
                    t = time.monotonic()
                    oid = link.fetch(url, tmp, limit)
                    n = tmp.stat().st_size
                    os.replace(tmp, self.blobs.dir / oid)
                    put(self.dir / key, oid)
                    print(f"raea host: original {key[:12]} fetched, {n / 1e6:.1f} MB in {time.monotonic() - t:.1f} s", flush=True)
                    return oid
                finally:
                    tmp.unlink(missing_ok=True)
            except urllib.error.HTTPError as e:
                raise Gone(e.code, "") from e
            except OSError as e:
                raise Gone(None, repr(e)[:200]) from e

    def sweep(self):
        """the names of what the cache let go"""
        for p in self.dir.iterdir():
            if self.lock.acquire(blocking=False):
                try:
                    if hexes(p.name, 64) and not (self.blobs.dir / p.read_text()).exists():
                        p.unlink(missing_ok=True)
                        self.locks.pop(p.name, None)
                finally:
                    self.lock.release()
