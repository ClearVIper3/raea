// The models raea looks at footage and listens to it with. Each is one file that's the same on every computer, fetched the first time it's
// needed, kept in ~/.cache/raea/models, and refused if it isn't exactly the file named here.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { availableParallelism, homedir } from "node:os";
import { join } from "../sdk/path.ts";
import { inflateRawSync } from "node:zlib";

const CACTUS =
  "https://huggingface.co/Cactus-Compute/cactus/resolve/d5ad8824d2f5305114f9b2eceb1e7c682b4edfc1/releases/4.2.2/wasm";
const PARAKEET =
    "https://huggingface.co/istupakov/parakeet-tdt-0.6b-v3-onnx/resolve/14bad591109f9512ad41f964d38c55b3c5d4a67e",
  YAMNET =
    "https://huggingface.co/zeropointnine/yamnet-onnx/resolve/ac2ca3bd45d12ec1f19f1144205ea529b4e9dedf";
const LETTERS =
  "https://huggingface.co/SajayR/omniasr-ctc-300m-forced-aligner/resolve/3bf7ccf2e5215a7ae70e3d64442732c6cbdde945";
const FILES = {
  // RTMO-t (Apache-2.0): everyone in a picture and 17 joints of each
  "rtmo-t.onnx": [
    "https://download.openmmlab.com/mmpose/v1/projects/rtmo/onnx_sdk/rtmo-t_8xb32-600e_body7-416x416-f48f75cb_20231219.zip",
    "6c71dea1d9d948917f2c562d58c881e4a11d7c8ce335d2920bcaa73d75e7c898",
  ],
  // Mirage and its engine (Apache-2.0): what a picture shows and says
  "mirage.cact": [
    "https://huggingface.co/Cactus-Compute/mirage/resolve/76c1e9e53381aca8fc3843c636216c96ff220122/mirage.cact",
    "4249a0f7515272ff76b9414bec17d7e7daf84b15b66c7fb4f17fce1e66f9f237",
  ],
  "cactus.cjs": [
    `${CACTUS}/cactus.js`,
    "5c86183d227d5a4a82f7cc80079fff3d85543841c7086a357953218a4a7f0912",
  ],
  "cactus.wasm": [
    `${CACTUS}/cactus.wasm`,
    "97e7cd983709da956bd9a9baf53ca452d4c82c78a128ca04ec5676310e554b39",
  ],
  // Parakeet TDT 0.6B v3 (CC-BY-4.0, NVIDIA): the words, in 25 languages, where there's no key for Groq. 660 MB
  "parakeet-mel.onnx": [
    `${PARAKEET}/nemo128.onnx`,
    "52a876971ab68a567d3654ae5790234601146ca2808381204e00fdc5b99a3c07",
  ],
  "parakeet-encoder.onnx": [
    `${PARAKEET}/encoder-model.int8.onnx`,
    "9aae7296cc0207f48dab8f983a8a359ec21cf7bdc224d0e70af1a817681cc441",
  ],
  "parakeet-decoder.onnx": [
    `${PARAKEET}/decoder_joint-model.int8.onnx`,
    "4a4a463225c6fb65618ce2d26b4a38e825a372a170b7dcbc1cd23a3e6d6dc5b0",
  ],
  "parakeet-vocab.txt": [
    `${PARAKEET}/vocab.txt`,
    "d58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d",
  ],
  // Meta's Omnilingual CTC 300M (Apache-2.0): the letters in a sound, in over 1,600 languages, to find when each word is
  // said. 367 MB
  "letters.onnx": [
    `${LETTERS}/onnx/model_quantized.onnx`,
    "d71a6b19e0a5300682653028bb20552984ca96f23a0b827a641e6b88a4468716",
  ],
  "letters.json": [
    `${LETTERS}/vocab.json`,
    "13692bf30ce4491ff583b72b469a4ee7f6196d5c286136f7f7024dbbd9e44b7c",
  ],
  // CAM++ (Apache-2.0): a voice as 192 numbers, alike for the same person
  "campplus.onnx": [
    "https://huggingface.co/Luigi/campplus-zh-en-onnx/resolve/aa79cf9b8628a46ca362bf9bf7cde226a470a282/campplus_zh_en_fp32.onnx",
    "aa3cfc16963a10586a9393f5035d6d6b57e98d358b347f80c2a30bf4f00ceba2",
  ],
  // Beat This, the small one (MIT): where a song's beats and bars are
  "beats.onnx": [
    "https://github.com/shinyobjectz/raea/releases/download/models-1/beat_this_small0.onnx",
    "3f650a9f36d708d575808220a2874b0b84cf402db645b7eac2d9069a53642d4b",
  ],
  // YAMNet (Apache-2.0): 521 kinds of sound, and their names
  "yamnet.onnx": [
    `${YAMNET}/yamnet.onnx`,
    "1510041dce24a2e9e84ec546807ac408ae496da6d1ed41bc3ccba649623f8e19",
  ],
  "yamnet-names.csv": [
    `${YAMNET}/yamnet_class_map.csv`,
    "cdf24d193e196d9e95912a2667051ae203e92a2ba09449218ccb40ef787c6df2",
  ],
} as const;

/** Where they're kept. */
export const MODELS = process.env.RAEA_MODELS ?? join(homedir(), ".cache/raea/models");
/** Has all of them here, but for some. */
export async function models(not?: RegExp) {
  for (const name of Object.keys(FILES) as (keyof typeof FILES)[])
    if (!not?.test(name)) await model(name);
}
/** Where a model is, fetched if it isn't here yet. */
export async function model(name: keyof typeof FILES): Promise<string> {
  const dir = MODELS,
    [url, hash] = FILES[name],
    file = join(dir, `${hash.slice(0, 12)}-${name}`);
  if (existsSync(file)) return file;
  // a workspace on a server can't put one here: the server is fetching it
  if (process.env.RAEA_HELD) {
    for (const from = Date.now(); !existsSync(file); await new Promise((r) => setTimeout(r, 1000)))
      if (Date.now() - from > 1_200_000) throw new Error(`${name} isn't here yet`);
    return file;
  }
  const r = await fetch(url, { signal: AbortSignal.timeout(1_200_000) });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  const got = Buffer.from(await r.arrayBuffer());
  if (createHash("sha256").update(got).digest("hex") !== hash)
    throw new Error(`${url} isn't the file it was`);
  mkdirSync(dir, { recursive: true });
  const part = `${file}.${process.pid}`;
  writeFileSync(part, url.endsWith(".zip") ? unzip(got, ".onnx") : got);
  renameSync(part, file);
  return file;
}
let engine: any;
/** A model ready to run, the same way on every computer. */
export async function session(name: keyof typeof FILES): Promise<any> {
  const file = await model(name);
  engine ??= await import("onnxruntime-web").then((m: any) => {
    const ort = m.default ?? m;
    ort.env.wasm.numThreads = Math.min(8, Math.ceil(availableParallelism() / 2));
    ort.env.logLevel = "error";
    return ort;
  });
  return engine.InferenceSession.create(readFileSync(file), { logSeverityLevel: 3 });
}
/** Numbers for a model, once there's a session. */
export const tensor = (data: Float32Array | Int32Array | BigInt64Array, shape: number[]) =>
  new engine.Tensor(
    data instanceof Float32Array ? "float32" : data instanceof Int32Array ? "int32" : "int64",
    data,
    shape,
  );
function unzip(b: Buffer, ending: string) {
  for (let i = b.readUInt32LE(b.length - 6); b.readUInt32LE(i) === 0x02014b50; ) {
    const size = b.readUInt32LE(i + 20),
      n = b.readUInt16LE(i + 28),
      at = b.readUInt32LE(i + 42),
      from = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28);
    if (b.toString("utf8", i + 46, i + 46 + n).endsWith(ending))
      return b.readUInt16LE(i + 10)
        ? inflateRawSync(b.subarray(from, from + size))
        : b.subarray(from, from + size);
    i += 46 + n + b.readUInt16LE(i + 30) + b.readUInt16LE(i + 32);
  }
  throw new Error(`there's no ${ending} in it`);
}
