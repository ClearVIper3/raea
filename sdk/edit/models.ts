// The models raea looks at footage with. Each is one file that's the same on every computer, fetched the first time it's
// needed, kept in ~/.cache/raea/models, and refused if it isn't exactly the file named here.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";

const CACTUS = "https://huggingface.co/Cactus-Compute/cactus/resolve/d5ad8824d2f5305114f9b2eceb1e7c682b4edfc1/releases/4.2.2/wasm";
const FILES = {
  // RTMO-t (Apache-2.0): everyone in a picture and 17 joints of each
  "rtmo-t.onnx": ["https://download.openmmlab.com/mmpose/v1/projects/rtmo/onnx_sdk/rtmo-t_8xb32-600e_body7-416x416-f48f75cb_20231219.zip", "6c71dea1d9d948917f2c562d58c881e4a11d7c8ce335d2920bcaa73d75e7c898"],
  // Mirage and its engine (Apache-2.0): what a picture shows and says
  "mirage.cact": ["https://huggingface.co/Cactus-Compute/mirage/resolve/76c1e9e53381aca8fc3843c636216c96ff220122/mirage.cact", "4249a0f7515272ff76b9414bec17d7e7daf84b15b66c7fb4f17fce1e66f9f237"],
  "cactus.cjs": [`${CACTUS}/cactus.js`, "5c86183d227d5a4a82f7cc80079fff3d85543841c7086a357953218a4a7f0912"],
  "cactus.wasm": [`${CACTUS}/cactus.wasm`, "97e7cd983709da956bd9a9baf53ca452d4c82c78a128ca04ec5676310e554b39"],
} as const;

/** Where a model is, fetched if it isn't here yet. */
export async function model(name: keyof typeof FILES): Promise<string> {
  const dir = process.env.RAEA_MODELS ?? join(homedir(), ".cache/raea/models"), [url, hash] = FILES[name], file = join(dir, `${hash.slice(0, 12)}-${name}`); if (existsSync(file)) return file;
  const r = await fetch(url, { signal: AbortSignal.timeout(120_000) }); if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  const got = Buffer.from(await r.arrayBuffer()); if (createHash("sha256").update(got).digest("hex") !== hash) throw new Error(`${url} isn't the file it was`);
  mkdirSync(dir, { recursive: true }); const part = `${file}.${process.pid}`; writeFileSync(part, url.endsWith(".zip") ? unzip(got, ".onnx") : got); renameSync(part, file); return file;
}
function unzip(b: Buffer, ending: string) {
  for (let i = b.readUInt32LE(b.length - 6); b.readUInt32LE(i) === 0x02014b50; ) {
    const size = b.readUInt32LE(i + 20), n = b.readUInt16LE(i + 28), at = b.readUInt32LE(i + 42), from = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28);
    if (b.toString("utf8", i + 46, i + 46 + n).endsWith(ending)) return b.readUInt16LE(i + 10) ? inflateRawSync(b.subarray(from, from + size)) : b.subarray(from, from + size);
    i += 46 + n + b.readUInt16LE(i + 30) + b.readUInt16LE(i + 32);
  }
  throw new Error(`there's no ${ending} in it`);
}
