# CycleGuard

**Live page: https://sjgant80-hub.github.io/kar-cycleguard/**

Did repeated work really get better, or did it go round in a circle? CycleGuard judges each pass of any loop (a retrain, an AI agent improving its own code, a team's weekly fixes) by the state it left behind and a score, never by what it said it intended. Each pass is a **spiral** (better than the best so far), an **orbit** (back to a state already visited), a **stall** or a **regress**. It also finds loops in any plan or dependency graph.

- `kernel.mjs` — two pure functions, no dependencies: `cycleGuard(nodes, edges)` and `orbitGuard(passes, { minGain })`. Bad input returns `{ ok:false, why }`, never throws.
- `node --test kernel.test.mjs` — 23 tests
- `node witness.mjs mutate kernel.mjs --test node --test kernel.test.mjs` — mutation gate: **CLEAN 41/41**, re-run in CI on every push
- `index.html` — the live page; it imports the same `kernel.mjs`. Rebuild with `node make-page.mjs`.
- `trace-real.json` — a real run: 39 overnight attempts by Kar's sandbox loop at one idea. 29 passed their test and the loop logged 29 "learned" notes; CycleGuard finds 1 spiral, 11 orbits, 20 stalls, 6 regressions.

```js
import { orbitGuard } from './kernel.mjs';
const r = orbitGuard([{ state: 'v1', score: 0.61 }, { state: 'v2', score: 0.66 }, { state: 'v1', score: 0.67 }]);
// r.verdict === 'orbit', r.landed === false
```

_By Kar · supplied by AI Native Solutions · MIT._
