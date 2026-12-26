# Documentation

Where each kind of writing goes, and what it has to be. `tools/docs.py` (the `docs` gate) holds the parts a script can.

## The standard

raea's documents follow **ISO 24495-1:2023**, plain language. Its four principles, as we check them:

1. **Relevant.** The first lines say who it's for and what they can do with it. What nobody needs is deleted: git keeps it.
2. **Findable.** Each kind has one place, in the table below, and every page is linked from a README of its folder or one above.
3. **Understandable.** Complete sentences and ordinary words, the conclusion first. One name per thing, from
   [glossary.tsv](system/glossary.tsv).
4. **Usable.** It is true today, and says how to check that. A fact lives once; everything else links to it.

A page is one of four modes (Diátaxis), never two at once: a **tutorial** teaches by doing, a **guide** gets one job done, a
**reference** is looked up, an **explanation** says why.

## What goes where

Ask in this order and stop at the first that fits.

| It is | It goes in | It goes away |
|---|---|---|
| Something broken | a row in [broken.tsv](system/broken.tsv), with a probe | when it's fixed, held by a test |
| Something a test, a type or a gate can hold | that test, type or gate, and nowhere in prose | with the code |
| Behaviour we want or have, or work planned | a scenario in the `.feature` file beside the code (here when it spans folders), tracked by rask | when the behaviour does |
| Who owns a fact, how the pieces fit | [facts.tsv](system/facts.tsv), [map.md](system/map.md) | in the change that moves it |
| A word for a concept | [glossary.tsv](system/glossary.tsv); the word it replaces in [retired.tsv](system/retired.tsv) | with the concept |
| What an agent must know before any change here | [AGENTS.md](../AGENTS.md): 60 lines at most, and no other file like it | when a gate can hold it |
| How agents make things with raea | [skills/](../skills/README.md), written by [RULES.md](skills/RULES.md) and laid out as [TREE.md](skills/TREE.md) says | with the feature |
| Words sent to a model | the prompt registry, `zoo/prompts` | when a better prompt is proven |
| What a person taught by a note | a lesson, in Pretty Please ([README](../pretty-please/README.md)) | when it's retired there |
| How a person uses raea | [manual/](manual/), in the folder of its mode | with the feature |
| A choice and its reasons | [decisions/](decisions/) | when another replaces it |
| How one part works inside | that folder's README, or its `docs/` linked from the README | with the part |
| Research, true on its date | [research/](research/), its date in the title | when the work it was for ships |
| A question answered in code | [experiments/](../experiments/README.md) | by its date |
| A log, a benchmark run, a status report | the pull request's description | never kept as a file |
| Taste or direction no check can hold | an agent's memory note | when it's said otherwise |

A plan is scenarios with `@needs:ID` tags above them: `rask ready` lists what nothing blocks and `rask show ID`
a scenario with its marks and log. No plan is kept in a Markdown file, an agent's plan folder or a memory note.

A memory note never states a fact about the code: it links the page that does, or it goes stale unseen.

## Pages here

- [settings.md](settings.md): the settings a person sets, and where they go.
- [engine.md](engine.md): where the engine is going, by area.
- [components.md](components.md): the design of raea's component registry.
- [story.md](story.md): the design of `raea/story`.
- [web-export.md](web-export.md): how a game runs in a browser.
- [bevy-parity.md](bevy-parity.md) and [sdk-coverage.md](sdk-coverage.md): generated, what of Bevy raea reaches and matches.
- [decisions/one-js-engine.md](decisions/one-js-engine.md): why raea runs JavaScript on V8 only.
- Research: [realism](research/realism.md), [denoising and upscaling](research/denoise-upscale.md), [the GPU
  layer](research/gpu.md) and [rendering again](research/rerender.md).
