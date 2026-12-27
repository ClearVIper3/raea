// Long pauses, brought down to a breath.
import { automation, remove } from "raea/automation";
export default automation(({ gaps }, { longest = 0.5, leave = 0.25 }) =>
  gaps
    .filter((g) => g.to - g.from > longest)
    .map((g) => remove(g, { leave, why: `a pause of ${(g.to - g.from).toFixed(1)} s` })),
);
