import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as K from './kernel.mjs';

test('empty graph is a DAG with empty order', () => {
  const result = K.cycleGuard([], []);
  assert.equal(result.ok, true);
  assert.equal(result.isDAG, true);
  assert.deepEqual(result.order, []);
  assert.equal(result.order.length, 0);
});

test('simple chain a->b->c yields deterministic topo order', () => {
  const result = K.cycleGuard(['a', 'b', 'c'], [['a', 'b'], ['b', 'c']]);
  assert.equal(result.ok, true);
  assert.equal(result.isDAG, true);
  assert.deepEqual(result.order, ['a', 'b', 'c']);
});

test('3-cycle reports all three nodes stuck', () => {
  const result = K.cycleGuard(['a', 'b', 'c'], [['a', 'b'], ['b', 'c'], ['c', 'a']]);
  assert.equal(result.ok, true);
  assert.equal(result.isDAG, false);
  assert.deepEqual(result.cycleNodes, ['a', 'b', 'c']);
  assert.equal(result.cycleNodes.length, 3);
});

test('self-loop is a cycle of size one', () => {
  const result = K.cycleGuard(['x'], [['x', 'x']]);
  assert.equal(result.ok, true);
  assert.equal(result.isDAG, false);
  assert.deepEqual(result.cycleNodes, ['x']);
  assert.equal(result.cycleNodes.length, 1);
});

test('diamond DAG resolves to nodes-list order deterministically', () => {
  const result = K.cycleGuard(
    ['a', 'b', 'c', 'd'],
    [['a', 'b'], ['a', 'c'], ['b', 'd'], ['c', 'd']]
  );
  assert.equal(result.ok, true);
  assert.equal(result.isDAG, true);
  assert.deepEqual(result.order, ['a', 'b', 'c', 'd']);
  assert.equal(result.order.length, 4);
});

test('edge referencing unknown node is rejected with exact reason', () => {
  const result = K.cycleGuard(['a', 'b'], [['a', 'c']]);
  assert.equal(result.ok, false);
  assert.equal(result.why, 'edge references unknown node: c');
});

// --- mutation-killing probes for isValidNodeValue (line 8/9) ---

test('finite numeric nodes are valid and topo-sort deterministically (kills === ?!== , && ?||, return true?false on line 8)', () => {
  const result = K.cycleGuard([1, 2], [[1, 2]]);
  assert.equal(result.ok, true);
  assert.equal(result.isDAG, true);
  assert.deepEqual(result.order, [1, 2]);
});

test('NaN node is rejected: typeof is number but not finite (kills && ?|| on line 8, and return false?true on line 9)', () => {
  const result = K.cycleGuard([NaN], []);
  assert.equal(result.ok, false);
  assert.equal(result.why, 'invalid node value');
});

test('non-string non-number node (boolean) is rejected (kills return false?true on line 9)', () => {
  const result = K.cycleGuard([true], []);
  assert.equal(result.ok, false);
  assert.equal(result.why, 'invalid node value');
});

// --- mutation-killing probe for edge-shape guard (line 44) ---

test('edge with wrong length (not non-array) exposes || vs && distinction with exact reason', () => {
  const result = K.cycleGuard(['a', 'b'], [['a']]);
  assert.equal(result.ok, false);
  assert.equal(result.why, 'edge must be a 2-element array');
});

// ---- orbitGuard: did the iterated work get better, or go round in a circle? ----
const P = (...xs) => xs.map(([state, score]) => ({ state, score }));

test('orbitGuard: one pass is the start, not a landing', () => {
  const r = K.orbitGuard(P(['s0', 5]));
  assert.deepEqual(r, { ok: true, verdict: 'start', landed: false, steps: [], best: { i: 0, score: 5 }, cycleStates: [] });
});

test('orbitGuard: strictly better new states spiral and land', () => {
  const r = K.orbitGuard(P(['a', 1], ['b', 2], ['c', 4]));
  assert.equal(r.verdict, 'spiral');
  assert.equal(r.landed, true);
  assert.deepEqual(r.steps, [
    { i: 1, kind: 'spiral', gain: 1, sameAs: null },
    { i: 2, kind: 'spiral', gain: 2, sameAs: null },
  ]);
  assert.deepEqual(r.best, { i: 2, score: 4 });
  assert.deepEqual(r.cycleStates, []);
});

test('orbitGuard: a different intent that leaves the same state is an orbit', () => {
  const r = K.orbitGuard(P(['a', 1], ['b', 2], ['c', 2], ['b', 9]));
  assert.equal(r.verdict, 'orbit');
  assert.equal(r.landed, false);
  assert.deepEqual(r.steps[2], { i: 3, kind: 'orbit', gain: 7, sameAs: 1 });
  assert.deepEqual(r.best, { i: 1, score: 2 });
  assert.deepEqual(r.cycleStates, ['b', 'c']);
});

test('orbitGuard: repeating the very same state is an orbit of size one', () => {
  const r = K.orbitGuard(P(['x', 1], ['x', 1]));
  assert.equal(r.verdict, 'orbit');
  assert.deepEqual(r.steps, [{ i: 1, kind: 'orbit', gain: 0, sameAs: 0 }]);
  assert.deepEqual(r.cycleStates, ['x']);
});

test('orbitGuard: orbit back to the first state reports sameAs 0 and the whole loop', () => {
  const r = K.orbitGuard(P(['a', 1], ['b', 2], ['a', 3]));
  assert.equal(r.steps[1].sameAs, 0);
  assert.deepEqual(r.cycleStates, ['a', 'b']);
});

test('orbitGuard: equal score on a new state is a stall; lower is a regress', () => {
  const r = K.orbitGuard(P(['a', 3], ['b', 3], ['c', 2]));
  assert.deepEqual(r.steps.map((s) => s.kind), ['stall', 'regress']);
  assert.equal(r.steps[1].gain, -1);
  assert.equal(r.verdict, 'regress');
  assert.deepEqual(r.best, { i: 0, score: 3 });
});

test('orbitGuard: gains are measured against the best so far, not the last pass', () => {
  const r = K.orbitGuard(P(['a', 10], ['b', 4], ['c', 7]));
  assert.deepEqual(r.steps.map((s) => s.kind), ['regress', 'regress']);
  assert.equal(r.steps[1].gain, -3);
  const r2 = K.orbitGuard(P(['a', 10], ['b', 4], ['c', 11]));
  assert.equal(r2.steps[1].kind, 'spiral');
  assert.equal(r2.steps[1].gain, 1);
});

test('orbitGuard: minGain boundary — a gain equal to minGain is a stall, above it a spiral', () => {
  const o = { minGain: 0.5 };
  assert.equal(K.orbitGuard(P(['a', 1], ['b', 1.5]), o).verdict, 'stall');
  assert.equal(K.orbitGuard(P(['a', 1], ['b', 1.75]), o).verdict, 'spiral');
  assert.equal(K.orbitGuard(P(['a', 1], ['b', 0.5]), o).verdict, 'stall');
  assert.equal(K.orbitGuard(P(['a', 1], ['b', 0.25]), o).verdict, 'regress');
  assert.equal(K.orbitGuard(P(['a', 1], ['b', 1.25]), o).verdict, 'stall');
});

test('orbitGuard: numeric states work and are distinct from strings', () => {
  const r = K.orbitGuard(P([1, 0], ['1', 1], [1, 2]));
  assert.deepEqual(r.steps.map((s) => s.kind), ['spiral', 'orbit']);
});

test('orbitGuard: opts may be omitted, null or empty', () => {
  for (const o of [undefined, null, {}]) {
    assert.equal(K.orbitGuard(P(['a', 0], ['b', 0.001]), o).verdict, 'spiral');
  }
  assert.equal(K.orbitGuard(P(['a', 0], ['b', 0]), { minGain: 0 }).verdict, 'stall');
});

test('orbitGuard: bad input never throws, says why', () => {
  const bad = [
    [null, undefined, 'passes must be an array'],
    [[], undefined, 'need at least one pass'],
    [[null], undefined, 'each pass must be an object'],
    [['a'], undefined, 'each pass must be an object'],
    [[{ state: {}, score: 1 }], undefined, 'pass state must be a string or finite number'],
    [[{ state: NaN, score: 1 }], undefined, 'pass state must be a string or finite number'],
    [[{ state: 'a', score: '1' }], undefined, 'pass score must be a finite number'],
    [[{ state: 'a', score: Infinity }], undefined, 'pass score must be a finite number'],
    [[{ state: 'a', score: 1 }], 'x', 'opts must be an object'],
    [[{ state: 'a', score: 1 }], { minGain: -0.1 }, 'minGain must be a finite number >= 0'],
    [[{ state: 'a', score: 1 }], { minGain: NaN }, 'minGain must be a finite number >= 0'],
    [[{ state: 'a', score: 1 }], { minGain: '1' }, 'minGain must be a finite number >= 0'],
  ];
  for (const [p, o, why] of bad) assert.deepEqual(K.orbitGuard(p, o), { ok: false, why });
});

test('orbitGuard: size limit is 10000 passes', () => {
  const many = (n) => Array.from({ length: n }, (_, i) => ({ state: i, score: i }));
  const r = K.orbitGuard(many(10000));
  assert.equal(r.ok, true);
  assert.equal(r.verdict, 'spiral');
  assert.equal(r.steps.length, 9999);
  assert.deepEqual(K.orbitGuard(many(10001)), { ok: false, why: 'too many passes' });
});

test('orbitGuard: fuzz — garbage never throws', () => {
  const junk = [0, -1, 'x', null, undefined, NaN, {}, [], [[]], [{}], () => 1, Symbol('s'), [{ state: Symbol('s'), score: 1 }]];
  for (const a of junk) for (const b of junk) {
    const r = K.orbitGuard(a, b);
    assert.equal(typeof r.ok, 'boolean');
  }
});
