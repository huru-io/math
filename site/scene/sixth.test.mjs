import test from 'node:test';
import assert from 'node:assert/strict';
import {matches, sixth} from './sixth.js';

test('rim, star and mixed sides', () => {
  assert.deepEqual(matches(Array(5).fill(true)), [[0,1],[0,4],[1,2],[2,3],[3,4]]);
  assert.deepEqual(matches(Array(5).fill(false)), [[0,2],[0,3],[1,3],[1,4],[2,4]]);
  assert.deepEqual(matches([true,true,false,false,false]), [[0,1],[2,4]]);
});

test('switch, trace, clear and reset', t => {
  const element = () => ({
    children: [], dataset: {}, attrs: {},
    append(child) { this.children.push(child); },
    replaceChildren() { this.children = []; },
    remove() { this.removed = true; },
    focus() { this.focused = true; },
    setAttribute(k, v) { this.attrs[k] = v; },
    getAttribute(k) { return this.attrs[k]; },
    removeAttribute(k) { delete this.attrs[k]; },
  });
  const nodes = {};
  const one = key => nodes[key] ??= element();
  one('.sixth').querySelector = one;
  one('.spokes').children = Array.from({length:5}, (_, i) =>
    ({...element(), attrs: {x2:i, y2:32}}));
  globalThis.document = {querySelector:one, createElement:element};
  t.after(() => { delete globalThis.document; });
  sixth();
  const dots = one('.fan').children, traces = one('.traces');
  assert.equal(dots.length, 5);
  assert.equal(traces.children.length, 5);
  for (const i of [2,3,4]) dots[i].onclick();
  assert.equal(one('.won').hidden, false);
  assert.deepEqual(traces.children.map(b => b.textContent), ['1–2–6 red','3–5–6 blue']);
  const [a,b] = traces.children;
  a.onclick();
  b.onclick();
  assert.equal(a.attrs['aria-pressed'], 'false');
  assert.equal(one('.outline').attrs.d, 'M160 160L2 32L4 32Z');
  b.onclick();
  assert.equal(one('.outline').attrs.d, '');
  a.onclick();
  one('.reset').onclick();
  assert.equal(one('.outline').attrs.d, undefined);
  assert.ok(dots[0].focused && dots.every(b => b.dataset.colour === 'red'));
  assert.equal(one('.won').hidden, true);
});
