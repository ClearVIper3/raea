# tsl-trace

- **Question:** can one TSL material, compiled a second time, draw the same for a ray tracer as for the rasterizer?
- **Found:** yes on primary hits, in December: the same pixels covered, every value but roughness within a little over one
  8-bit step (docs/r3f.feature R3F28). Nothing in the engine uses it.
- **Owner:** shinyobjectz
- **Decide by:** 2027-03-31: the tracer binds it and it moves to `sdk/r3f`, or it goes.

`trace.ts` is the compiler and `trace.test.ts` its tests (`bun test` here, after `bun install` in `sdk/r3f`). `draw/` draws
the materials of `materials.ts` both ways and compares them: `bun fixtures.ts OUT`, then
`cargo run --release -p raea-experiments-tsl-trace-draw -- OUT blob tiled`.
