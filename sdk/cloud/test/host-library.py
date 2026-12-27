"""What a workspace's library still asks of its own server (deploy/host/library.py) with real ffmpeg: a stand-in for
Docker that runs the program here, and a clip made on the spot."""
import hashlib
import http.server
import json
import stat
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

CLOUD = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(CLOUD / "deploy" / "host"))
import farm_media
import library as host
import link

tmp = Path(tempfile.mkdtemp())
fake = tmp / "docker"
fake.write_text(f"""#!{sys.executable}
import os, sys
a = sys.argv[1:]
if a[0] == "rm": raise SystemExit
if "raea-search" in a: open({str(tmp / 'search')!r}, "w").write(" ".join(a) + " PASS=" + os.environ["RAEA_INGEST_TOKEN"]); raise SystemExit
job = a[a.index("-v") + 1].split(":")[0]
open({str(tmp / 'ran')!r}, "a").write(" ".join(a) + chr(10))
said = open(job + "/in.json").read()
assert '"url"' not in said, said  # no job is given the file's own link
open(job + "/in.host.json", "w").write(said.replace("/job/", job + "/"))
os.execv(sys.executable, [sys.executable, {str(host.MEDIA)!r}, job + "/in.host.json", job + "/frame.jpg"])
""")
fake.chmod(fake.stat().st_mode | stat.S_IXUSR)

clip = tmp / "clip.mp4"
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=1080x1920:rate=30", "-f", "lavfi", "-i", "sine=440", "-t", "3", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", clip], check=True)
fetched = []


class Cloud(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def say(self, code, body, kind="application/json"):
        body = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(code); self.send_header("content-type", kind); self.send_header("content-length", str(len(body))); self.end_headers()
        try: self.wfile.write(body)
        except BrokenPipeError: pass

    def do_GET(self):
        fetched.append((self.path, self.headers.get("range")))
        if self.path == "/slow.mp4" and len(fetched) == 1:
            self.send_response(200); self.send_header("content-length", "9999999"); self.end_headers(); self.wfile.write(b"x"); self.wfile.flush(); threading.Event().wait(0.6)
            try: self.wfile.write(b"x")
            except OSError: pass
            return
        self.say(200, clip.read_bytes(), "video/mp4") if self.path.split("?")[0] in ("/clip.mp4", "/slow.mp4") else self.say(404, {})

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["content-length"])))
        self.say(200, {"vectors": body["texts"]}) if self.headers["authorization"] == f"Bearer {lib.pass_}" else self.say(401, {})


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Cloud)
threading.Thread(target=server.serve_forever, daemon=True).start()
at = f"http://127.0.0.1:{server.server_port}"
sha = hashlib.sha256(clip.read_bytes()).hexdigest()

(tmp / "farm/library/frame-cut-off").mkdir(parents=True)
lib = host.Library(tmp / "farm", [str(fake)])
jpg, no = lib.frame({"url": f"{at}/clip.mp4", "at": 0.5})
assert jpg[:2] == b"\xff\xd8" and not no
assert lib.frame({"url": f"{at}/no.mp4", "at": 0.5})[1]["status"] == 502
assert not list(lib.dir.iterdir())
assert all("--cpu-shares=128" in r and "--read-only" in r and "--cap-drop=ALL" in r and "--network none" in r for r in (tmp / "ran").read_text().splitlines())

# a render reads the copy a frame brought: its link is asked for one byte
work = tmp / "render/work"; work.mkdir(parents=True)
(work / farm_media.MANIFEST).write_text(json.dumps({"objects": [{"path": "take.mov", "oid": sha, "size": 0, "href": f"{at}/clip.mp4?c"}]}))
assert farm_media.fetch(str(work), str(lib.blobs.dir))["fetched"] == 0 and fetched[-1] == ("/clip.mp4?c", "bytes=0-0")
# a link that no longer opens it is refused though it's here
key = hashlib.sha256(b"the file, version 3").hexdigest()
assert lib.originals.bring(f"{at}/clip.mp4", key) == sha
try: lib.originals.bring(f"{at}/no.mp4", key); raise AssertionError("opened")
except link.Gone as e: assert e.status == 404
# a trickle is dropped for a new connection
link.WINDOW_S = 0.3
fetched.clear()
assert lib.originals.bring(f"{at}/slow.mp4") == sha and len(fetched) == 2
host.FRAME_MOST = 1000
assert lib.frame({"url": f"{at}/clip.mp4?bigger"})[1]["status"] == 413
assert not list(lib.blobs.dir.glob("*.part-*"))
# let go by the cache, its name goes too
import shutil
shutil.rmtree(work.parent)
lib.blobs.trim(0); lib.originals.sweep()
assert not list(lib.originals.dir.iterdir())

# search words: one server kept up, on this machine only, its pass not on the command line
lib.search()
host.SEARCH_PORT = server.server_port
said = (tmp / "search").read_text()
assert "--restart=unless-stopped" in said and " 127.0.0.1:" in said and said.count(lib.pass_) == 1 and said.endswith(f"PASS={lib.pass_}"), said
assert lib.embed(["a dog"]) == (200, b'{"vectors": ["a dog"]}')
host.SEARCH_PORT = 1
assert lib.embed(["a dog"])[0] == 503
print("host-library: ok")
