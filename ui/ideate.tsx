// Talking a project through with raea, until there's a brief.
import type { Space } from "./api.ts";
import { go } from "./main.tsx";
import { Top } from "./parts.tsx";

export const Ideate = (p: { space: Space }) => (
  <div class="scroll">
    <Top title="Ideate" onBack={() => go(p.space.name, "~new")} />
  </div>
);
