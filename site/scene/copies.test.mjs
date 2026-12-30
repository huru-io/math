import test from 'node:test';
import assert from 'node:assert/strict';
import * as copies from './copies.js';

const list = values => values.map(value => value + 1).join(', ');
const square = ([r, c]) => `row ${r + 1}, column ${c + 1}`;

for (const tile of [[0, 2, 4, 1, 3], [1, 4, 2, 0, 3], copies.SMALL, [2, 0, 3, 1]]) {
  test(`big board description for columns ${list(tile)}`, () => {
    const cells = copies.build(tile), bad = copies.pairs(cells);
    assert.equal(typeof copies.describe, "function");
    const label = copies.describe(tile, bad);
    assert.ok(label.includes(`in 16 blocks of ${tile.length} by ${tile.length}. Count from 1.`));
    assert.ok(label.includes(`Block columns by block row are ${list(copies.PLACES)}.`));
    assert.ok(label.includes(`Queen columns by row within each copy are ${list(tile)}.`));
    assert.equal(bad.length, tile.length === 5 ? 0 : 4);
    const attacks = bad.map(([a, b]) => `The queen at ${square(a)} attacks the queen at ${square(b)}.`);
    assert.equal(label.split(`copy are ${list(tile)}. `)[1],
      attacks.join(' ') || 'No queens attack each other.');
  });
}
