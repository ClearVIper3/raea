// What a browser is given: the engine once, in files that stay the same from film to film, and each film as its own code
// alone, which is small and takes the engine's modules by name.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { transform } from "@solidjs/compiler";
import { build, type Plugin } from "esbuild";
import { basename, dirname, join, resolve } from "../sdk/path.ts";
import { fileURLToPath } from "node:url";
import type { Loaded } from "../sdk/edit/timeline";

const here = dirname(fileURLToPath(import.meta.url)),
  sdk = join(here, "../sdk"),
  modules = join(here, "../node_modules"),
  /** where Mediabunny and Takumi's WebAssembly are, until they're among raea's own packages */
  packages = [
    modules,
    ...(process.env.RAEA_PLAYER_PACKAGES ? [process.env.RAEA_PLAYER_PACKAGES] : []),
  ],
  three = (name: string) => join(modules, "three/build", name),
  seam = (name: string) => join(here, "seams", `${name}.ts`);

/** The parts of the engine that know they're on a computer, and what stands in for each. */
const SEAMS: Record<string, string> = {
  [join(sdk, "gpu")]: seam("gpu"),
  [join(sdk, "ffmpeg")]: seam("ffmpeg"),
  [join(sdk, "footage")]: seam("footage"),
  [join(sdk, "paint")]: seam("paint"),
  [join(here, "../zoo/models")]: seam("models"),
};
/** The names a film's code has for the engine, and what each is. */
const NAMES: Record<string, string> = {
  raea: `export * from ${JSON.stringify(join(sdk, "index.tsx"))}`,
  "raea/scene": `export * from ${JSON.stringify(join(sdk, "scene.ts"))}`,
  "solid-js": `export * from "solid-js"`,
  "three/webgpu": `export * from "three/webgpu"`,
  "three/tsl": `export * from "three/tsl"`,
};
const jsx = (moduleName: string): Plugin => ({
  name: "jsx",
  setup(b) {
    b.onLoad({ filter: /\.tsx$/ }, (a) => ({
      contents: transform(readFileSync(a.path, "utf8"), {
        filename: a.path,
        generate: "universal",
        moduleName,
      }).code,
      loader: "ts",
    }));
  },
});
const threes: Plugin = {
  name: "three",
  setup(b) {
    b.onResolve({ filter: /^three(\/webgpu|\/tsl)?$/ }, (a) => ({
      path:
        a.importer.endsWith("sdk/stage.ts") && a.path === "three/webgpu"
          ? seam("three")
          : three(a.path === "three/tsl" ? "three.tsl.js" : "three.webgpu.js"),
    }));
    b.onResolve({ filter: /^three\/addons\// }, (a) => ({
      path: three(a.path.replace("three/addons", "../examples/jsm")),
    }));
  },
};
const seams: Plugin = {
  name: "seams",
  setup(b) {
    b.onResolve({ filter: /^\.{1,2}\// }, (a) => {
      if (a.importer.startsWith(join(here, "seams"))) return;
      const path = SEAMS[join(a.resolveDir, a.path).replace(/\.ts$/, "")];
      return path ? { path, sideEffects: path !== seam("models") } : undefined;
    });
    b.onResolve({ filter: /^node:/ }, () => ({ path: seam("node"), sideEffects: false }));
    b.onResolve({ filter: /^@takumi-rs\/core$/ }, () => ({ path: seam("takumi") }));
    b.onResolve({ filter: /^standardized-audio-context$/ }, () => ({
      path: join(sdk, "tone-host.ts"),
    }));
    b.onResolve({ filter: /^node-web-audio-api$/ }, () => ({ path: seam("webaudio") }));
  },
};

/** The engine for a browser, as files by name, with a list of the names a film's code takes it by. */
export async function engine() {
  const { outputFiles, metafile } = await build({
    entryPoints: [
      { in: join(here, "engine.ts"), out: "engine" },
      ...Object.keys(NAMES).map((n) => ({ in: `name:${n}`, out: n.replace("/", "-") })),
    ],
    outdir: "/",
    bundle: true,
    splitting: true,
    format: "esm",
    platform: "browser",
    target: "es2024",
    minify: true,
    metafile: true,
    write: false,
    logLevel: "error",
    define: { "process.env.NODE_ENV": '"production"' },
    inject: [seam("process")],
    nodePaths: packages,
    plugins: [
      {
        name: "names",
        setup(b) {
          b.onResolve({ filter: /^name:/ }, (a) => ({ path: a.path.slice(5), namespace: "name" }));
          b.onLoad({ filter: /.*/, namespace: "name" }, (a) => ({
            contents: NAMES[a.path],
            resolveDir: here,
          }));
        },
      },
      seams,
      threes,
      jsx(join(sdk, "scene.ts")),
    ],
  });
  const thread = await build({
    entryPoints: [join(here, "mixing.ts")],
    bundle: true,
    format: "iife",
    platform: "browser",
    target: "es2024",
    minify: true,
    write: false,
    logLevel: "error",
    plugins: [
      {
        name: "mixing",
        setup(b) {
          b.onResolve({ filter: /^\.\/(ffmpeg\.ts|music)$/ }, () => ({ path: seam("mixed") }));
        },
      },
    ],
  });
  const files = new Map<string, Uint8Array>([
    ...outputFiles.map((f) => [basename(f.path), f.contents] as const),
    ["mixing.js", thread.outputFiles[0].contents],
  ]);
  const wasm = packages
    .map((p) => join(p, "@takumi-rs/wasm/pkg/takumi_wasm_bg.wasm"))
    .find((p) => existsSync(p));
  if (!wasm) throw new Error("the player needs the package @takumi-rs/wasm");
  files.set("takumi.wasm", readFileSync(wasm));
  return { files, names: Object.keys(NAMES), metafile };
}

type Told = Omit<Loaded, "named" | "gone"> & {
  named: Record<string, ReturnType<Loaded["named"]>>;
  gone: Record<string, string>;
};
export type Bundle = {
  code: string;
  /** the files read before it starts, and those of them that are models; its sounds, for a game */
  whole: string[];
  models: string[];
  sounds: string[];
  /** its code keeps something from one frame to the next, so a frame is only right after those before it */
  keeps: boolean;
  project?: Told;
  told: { factors?: Record<string, string> };
  /** bytes of the graphics chip's memory for frames drawn ahead */
  memory?: number;
};
/** What in a scene's code remembers: with any of it, a seek runs the frames between. */
const KEEPS =
  /\b(createSignal|createStore|createEffect|createRenderEffect|createMemo|onFrame|onKey|useKey|usePointer|createOptimistic|Math\.random|Date\.now|performance\.now)\b|createElement\("model"/;

/** A film's code for the player, and the files it may read, each by a name that says nothing of this computer. */
export async function bundle(
  scene: string,
  {
    project,
    factors,
    env = {},
    memory,
  }: {
    project?: Loaded;
    factors?: Record<string, string>;
    env?: Record<string, string>;
    memory?: number;
  } = {},
): Promise<{ bundle: Bundle; files: Map<string, string> }> {
  const files = new Map<string, string>(),
    media: string[] = [];
  /** A changed file has another name, so nothing old is kept. */
  const name = (path: string) => {
    const { mtimeMs, size } = statSync(path),
      id = `${createHash("md5").update(`${path} ${mtimeMs} ${size}`).digest("hex").slice(0, 12)}/${basename(path)}`;
    files.set(id, path);
    return id;
  };
  const { outputFiles } = await build({
    entryPoints: [resolve(scene)],
    bundle: true,
    write: false,
    format: "esm",
    platform: "browser",
    target: "es2024",
    logLevel: "error",
    external: Object.keys(NAMES),
    nodePaths: [modules],
    define: { "process.env.NODE_ENV": '"production"' },
    banner: { js: `const process={env:${JSON.stringify(env)}};` },
    plugins: [
      {
        name: "film",
        setup(b) {
          b.onResolve({ filter: /^three$/ }, () => ({ path: "three/webgpu", external: true }));
          b.onResolve({ filter: /^three\/addons\// }, (a) => ({
            path: three(a.path.replace("three/addons", "../examples/jsm")),
          }));
          b.onResolve(
            {
              filter:
                /\.(mp4|mov|webm|wav|mp3|m4a|ogg|png|jpe?g|webp|svg|woff2?|ttf|otf|glb|cube)$/i,
            },
            (a) => {
              const path = resolve(a.resolveDir, a.path);
              return existsSync(path)
                ? { path, namespace: "media" }
                : { errors: [{ text: `there's no file ${a.path}` }] };
            },
          );
          b.onLoad({ filter: /.*/, namespace: "media" }, (a) => {
            media.push(name(a.path));
            return { contents: `export default ${JSON.stringify(media.at(-1))}` };
          });
        },
      },
      jsx("raea/scene"),
    ],
  });
  const code = outputFiles[0].text,
    of = (kind: RegExp) => media.filter((f) => kind.test(f));
  return {
    files,
    bundle: {
      code,
      whole: of(/\.(png|jpe?g|webp|svg|woff2?|ttf|otf|glb|cube)$/i),
      models: of(/\.glb$/i),
      sounds: of(/\.(wav|mp3|m4a|ogg)$/i),
      keeps: KEEPS.test(code),
      project: project && told(project, code, name),
      told: { factors },
      memory,
    },
  };
}
/** The cut as plain data. What a scene is tied to is asked here, for everything written in its code. */
function told(p: Loaded, code: string, name: (path: string) => string): Told {
  const named: Told["named"] = {},
    gone: Told["gone"] = {};
  for (const [, of] of code.matchAll(/["'`]((?:p|s\d+:)?[\d.,\s-]+)["'`]/g))
    try {
      named[of] = p.named(of);
      if (!named[of].spans.length && !named[of].pick) gone[of] = p.gone(of);
    } catch {} // not something of the cut's, or something the scene will be refused for
  const used = new Set([...p.cut.parts, ...p.cut.pictures].map((q) => q.source));
  return {
    ...p,
    named,
    gone,
    files: new Map(
      [...p.files]
        .filter(([id]) => used.has(id))
        .map(([id, f]) => [id, { ...f, path: name(f.path) }]),
    ),
  };
}
