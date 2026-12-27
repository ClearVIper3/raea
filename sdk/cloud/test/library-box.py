"""One library file in its own container (deploy/host/indexer/box.py) with real ffmpeg: a stand-in for the indexer, one
for raea cloud that takes the proxy in parts, and a clip made on the spot."""
import hashlib
import http.server
import json
import subprocess
import sys
import tempfile
import threading
import urllib.request
from pathlib import Path

HOST = Path(__file__).resolve().parents[1] / "deploy" / "host"
sys.path[:0] = [str(HOST), str(HOST / "indexer")]
import box

tmp = Path(tempfile.mkdtemp())
indexer = tmp / "indexer.py"
indexer.write_text(f"""
import json, os, sys
job = json.load(open(sys.argv[1]))
open({str(tmp / 'read')!r}, "a").write(job["file"] + chr(10))
if os.path.exists({str(tmp / 'once')!r}): os.remove({str(tmp / 'once')!r}); raise SystemExit(1)
if os.path.exists({str(tmp / 'crash')!r}): raise SystemExit("out of memory")
json.dump({{"fragment": {{"rows": 1, "sha256": "of what it read", "width": 540, "height": 960}}, "posters": {{}}}}, open(sys.argv[2], "w"))
""")
clip = tmp / "clip.mp4"
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=1080x1920:rate=30", "-f", "lavfi", "-i", "sine=440", "-t", "3", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", clip], check=True)
light = tmp / "light.mp4"
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", clip, "-vf", "scale=360:640", "-b:v", "300k", "-c:v", "libx264", "-pix_fmt", "yuv420p", light], check=True)
kept, parts, fetched = {}, [], []


class Cloud(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def say(self, code, body, kind="application/json"):
        body = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(code); self.send_header("content-type", kind); self.send_header("content-length", str(len(body))); self.end_headers(); self.wfile.write(body)

    def do_GET(self):
        fetched.append(self.path)
        of = {"/clip.mp4": clip, "/light.mp4": light}.get(self.path.split("?")[0])
        self.say(200, of.read_bytes(), "video/mp4") if of else self.say(404, {})

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["content-length"])) or b"{}")
        name = self.path.split("/")[-1].split("?")[0]
        if "step=begin" in self.path:
            return self.say(200, {"have": True} if name in kept else {"upload": "u1"})
        assert [p["n"] for p in body["parts"]] == list(range(1, len(parts) + 1)) and "exp=1&sig=x" in self.path
        kept[name] = b"".join(parts)
        self.say(200, {"id": name})

    def do_PUT(self):
        parts.append(self.rfile.read(int(self.headers["content-length"])))
        self.say(200, {"n": len(parts)})


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Cloud)
threading.Thread(target=server.serve_forever, daemon=True).start()
at = f"http://127.0.0.1:{server.server_port}"
sha = hashlib.sha256(clip.read_bytes()).hexdigest()


def new():
    dir = Path(tempfile.mkdtemp())
    web = box.serve(box.Box(dir, [sys.executable, str(indexer)]), 0)
    threading.Thread(target=web.serve_forever, daemon=True).start()
    return dir, f"http://127.0.0.1:{web.server_port}"


def ask(web, wants):
    """asked again until all of it is done, as library-box.ts does"""
    while "running" in json.load(urllib.request.urlopen(f"{web}/jobs", json.dumps(wants).encode())).values():
        threading.Event().wait(0.05)
    return {k: json.load(urllib.request.urlopen(f"{web}/jobs/{k}")) for k in wants}


def index(url, kind="video", id="i"): return {"id": id, "url": url, "name": "../My take.mov", "kind": kind}


def proxy(url, id="p"): return {"id": id, "url": url, "put": f"{at}/u/ws/", "ticket": "exp=1&sig=x"}


# a video: one download, one proxy, and an index made from that proxy which says what the original is
dir, web = new()
got = ask(web, {"proxy": proxy(f"{at}/clip.mp4?a"), "index": index(f"{at}/clip.mp4?b")})
assert got["index"] == {"state": "done", "fragment": {"rows": 1, "sha256": sha, "width": 1080, "height": 1920}, "posters": {}}, got
assert (got["proxy"]["state"], got["proxy"]["sha256"], got["proxy"]["proxy"]) == ("done", sha, f"file-{sha[:24]}"), got
assert len(fetched) == 1 and (tmp / "read").read_text() == f"{dir / 'light.mp4'}\n"
assert kept[got["proxy"]["proxy"]] == (dir / "light.mp4").read_bytes()
info = json.loads(subprocess.run(["ffprobe", "-v", "error", "-count_frames", "-show_entries", "stream=codec_name,width,height,nb_read_frames:format_tags=comment", "-of", "json", dir / "light.mp4"], capture_output=True, text=True).stdout)
assert (info["streams"][0]["width"], info["streams"][0]["height"], info["streams"][0]["nb_read_frames"]) == (540, 960, "90") and info["format"]["tags"]["comment"] == "raea-light-copy", info
# asked again under the same id it isn't made again; under a new one it is, and R2 has the proxy already
ask(web, {"index": index(f"{at}/clip.mp4")})
assert (tmp / "read").read_text().count("\n") == 1
assert ask(web, {"proxy": proxy(f"{at}/clip.mp4", "p2")})["proxy"]["kept"] is True and len(kept) == 1 and len(fetched) == 1

# one light enough is its own proxy, and anything else is read by its own name
dir, web = new()
got = ask(web, {"proxy": proxy(f"{at}/light.mp4"), "index": index(f"{at}/light.mp4")})
assert got["proxy"]["proxy"] is None and got["index"]["fragment"]["sha256"] == "of what it read"
dir, web = new()
ask(web, {"index": index(f"{at}/clip.mp4", "audio")})
assert (tmp / "read").read_text().splitlines()[-1] == str(dir / "named/My_take.mov")

# a file that's gone says so; an indexer that crashes once is run again, and one that goes on crashing is a failure said
got = ask(new()[1], {"proxy": proxy(f"{at}/no.mp4"), "index": index(f"{at}/no.mp4")})
assert [(x["state"], x["fetched"]) for x in got.values()] == [("failed", 404)] * 2, got
(tmp / "once").touch()
assert ask(new()[1], {"index": index(f"{at}/clip.mp4")})["index"]["state"] == "done"
(tmp / "crash").touch()
got = ask(new()[1], {"index": index(f"{at}/clip.mp4")})["index"]
assert got["state"] == "failed" and "stopped (1): out of memory" in got["error"], got
print("library-box: ok")
