import test from 'node:test';
import assert from 'node:assert/strict';
import * as puzzle from './puzzle.js';

test('preview separates the four possible third corners without switching the base', () => {
  const {LINES, START, single, preview} = puzzle;
  assert.equal(typeof preview, 'function');
  for (const [i, [a, b]] of LINES.entries()) {
    for (const red of [START.slice(), Array(15).fill(true), Array(15).fill(false), START.map(v => !v)]) {
      const saved = red.slice();
      const changed = red.slice();
      changed[i] = !changed[i];
      const panes = preview(Object.freeze(red), i);
      const remaining = [0, 1, 2, 3, 4, 5].filter(c => c !== a && c !== b);
      assert.deepEqual(panes.map(p => p.dot), remaining);
      for (const {dot, left, right, before, after} of panes) {
        const colour = end => red[LINES.findIndex(pair => pair.includes(end) && pair.includes(dot))];
        assert.deepEqual([left, right], [colour(a), colour(b)]);
        const mono = values => single(values).some(t => [a, b, dot].every(x => t.includes(x)));
        assert.equal(before, mono(red));
        assert.equal(after, mono(changed));
      }
      assert.deepEqual(red, saved);
      assert.equal(single(changed).length - single(red).length,
        panes.reduce((sum, p) => sum + Number(p.after) - Number(p.before), 0));
    }
  }
});

test('paper drawing matches the six-dot start and exchanges just one triangle', async () => {
  const {readFile} = await import('node:fs/promises');
  const paper = (await readFile(new URL('../readings/triangles.html', import.meta.url),'utf8')).split('class="guarantee shared-line"')[1];
  const panes = puzzle.preview(puzzle.START,0);
  assert.deepEqual(puzzle.LINES[0],[0,1]);
  assert.equal(puzzle.START[0],false);
  assert.deepEqual(panes.map(p => [p.dot+1,p.left,p.right]),[
    [3,true,false],[4,true,true],[5,false,false],[6,false,true],
  ]);
  assert.deepEqual(panes.filter(p=>p.before).map(p=>p.dot+1),[5]);
  assert.deepEqual(panes.filter(p=>p.after).map(p=>p.dot+1),[4]);
  assert.match(paper,/1–2–5 loses its blue base. 1–2–4 gains a red one/);
  assert.match(paper,/stroke="var\(--blue\)" stroke-width="3" d="M20 80H108L64 24 M152 80H240 M20 180H108L64 124Z M152 180H240 M152 180L196 124"/);
  assert.match(paper,/stroke="var\(--red\)" stroke-width="6" d="M20 80L64 24 M152 80L196 24L240 80 M240 180L196 124"/);
});
