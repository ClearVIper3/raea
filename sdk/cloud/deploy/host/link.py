"""A file fetched from a link raea cloud signed: what a workspace's server (originals.py) and a library file's own
container (indexer/box.py) both do."""
from __future__ import annotations

import hashlib
import time
import urllib.error
import urllib.request
from pathlib import Path

import farm_media

WINDOW_S, LEAST = 30.0, 1 << 20  # slower than this and the connection is dropped for a new one, but never the last try


class Gone(Exception):
    """the file's own address wouldn't give it, and the status it gave"""

    def __init__(self, status: int | None, why: str):
        super().__init__(f"couldn't fetch the file: {status or why}")
        self.status = status


class Slow(OSError):
    pass


class TooLarge(Exception):
    pass


def get(url: str, dest: Path, limit: int | None, patient: bool) -> str:
    """the file at `url` into `dest`: its SHA-256"""
    h, n, since, then = hashlib.sha256(), 0, 0, time.monotonic()
    with urllib.request.urlopen(urllib.request.Request(url, headers=farm_media.AGENT), timeout=60) as r, open(dest, "wb") as f:
        size = r.headers.get("content-length")
        while piece := r.read1(4 << 20):
            h.update(piece)
            f.write(piece)
            n += len(piece)
            if limit and n > limit:
                raise TooLarge(f"the file is over {limit >> 30} GB")
            if time.monotonic() - then > WINDOW_S:
                if n - since < LEAST and not patient:
                    raise Slow(f"{n - since} bytes in {WINDOW_S:.0f} s")
                since, then = n, time.monotonic()
    if size is not None and int(size) != n:
        raise OSError(f"cut off at {n} of {size} bytes")
    return h.hexdigest()


def fetch(url: str, dest: Path, limit: int | None = None) -> str:
    """the file at `url` into `dest`, asked for once more when its connection fails or crawls: its SHA-256"""
    try:
        try:
            return get(url, dest, limit, False)
        except urllib.error.HTTPError:
            raise
        except OSError as e:
            print(f"raea: a file asked for again: {e!r}", flush=True)
            return get(url, dest, limit, True)
    except urllib.error.HTTPError as e:
        raise Gone(e.code, "") from e
    except OSError as e:
        raise Gone(None, repr(e)[:200]) from e
