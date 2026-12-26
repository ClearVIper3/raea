# Experiments

Code that asks a question, kept apart from what raea ships until the answer is in.

- **One folder each**, `experiments/NAME/`, whose README says the question, what was found, the owner and the day it's
  decided by. `tools/docs.py` holds it to that. After that day the nightly run fails until someone decides.
- **It may use raea; nothing in raea may use it.** No code outside this folder names a file in it.
- **It holds nobody up.** Its tests are run by hand, and no gate runs them. The census doesn't count it until it moves into
  the folder that owns it.
- **It ends one of two ways.** It moves whole into the folder that will own it (`docs/system/map.md`), with its tests in a gate,
  or it is deleted and git keeps it. It is never half in: a feature someone can use is product code, behind a setting if
  it isn't for everyone yet.

A switch in product code follows the same rule: it says what decides it and when, or it isn't there.

| Experiment | Question |
|---|---|
| [tsl-trace](tsl-trace/README.md) | can one TSL material draw the same for a ray tracer as for the rasterizer? |
