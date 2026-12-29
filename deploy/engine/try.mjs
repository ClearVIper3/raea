// What pack.mjs packed that no film asks for: raea serve's page, and running a model.
//   BUN deploy/engine/try.mjs FOLDER     raea as it's packed, by its own Bun
import { join } from "node:path";

const from = process.argv[2],
  { page } = await import(join(from, "ui/page.ts"));
if (!(await (await page("app.js")).text())) throw new Error("the page is empty");
const { default: ort } = await import(Bun.resolveSync("onnxruntime-web", from)),
  // the smallest there is: what goes in as x comes out as y
  model =
    "CAg6PQoQCgF4EgF5IghJZGVudGl0eRIBZ1oSCgF4Eg0KCwgBEgcKBQoBbhABYhIKAXkSDQoLCAESBwoFCgFuEAFCBAoAEA0=",
  same = await ort.InferenceSession.create(Buffer.from(model, "base64")),
  { y } = await same.run({ x: new ort.Tensor("float32", [3], [1]) });
if (y.data[0] !== 3) throw new Error("a model doesn't run");
process.exit(0);
