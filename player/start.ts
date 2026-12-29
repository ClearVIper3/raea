// The first thing in the frame. What the engine needs may not be here (WebGPU, say), and the page should hear why.
import { tell } from "./seams/files";

import("./engine").catch((e) => tell("cannot", { why: `${e.message}` }));
