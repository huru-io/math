import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rounds, runaway, trace} from './runaway.js';
import {safe} from './board.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const boards = JSON.parse(read('../cards/queens.html').match(/<template class="data">(.*?)<\/template>/)[1]).finished_boards_as_columns_by_row;
const starts = rounds(boards);

test('each of the 20 starts has exactly one finish', () => {
  assert.deepEqual(boards, [[2,4,1,3],[3,1,4,2]]);
  assert.equal(new Set(starts.map(String)).size, 20);
  assert.equal(starts.filter(v => v.length === 3).length, 8);
  assert.equal(starts.filter(v => v.length === 2).length, 12);
  for (const start of starts) {
    assert.equal(new Set(start).size, start.length);
    assert.equal(boards.filter(b => start.every(i => b[Math.floor(i/4)] === i%4+1)).length, 1);
  }
});

test('the paper picture matches the first playable round', () => {
  const paper = read('../readings/queens.html').split('class="paper starts"')[1].split('</div>')[0];
  const cells = [...paper.matchAll(/<span[^>]*>(.*?)<\/span>/g)];
  assert.equal(cells.length, 16);
  assert.deepEqual(cells.flatMap((m,i) => m[1] === '♛' ? [i] : []), starts[0]);
  assert.deepEqual(starts[0], [7,8,14]);
  assert.deepEqual(starts[1], [2,11]);
});

test('a trail follows only the straight line to the attacking queen', () => {
  for (let i=0;i<16;i++) for (let j=0;j<16;j++) {
    const x=j%4-i%4, y=Math.floor(j/4)-Math.floor(i/4);
    if (x && y && Math.abs(x)!==Math.abs(y)) continue;
    const n=Math.max(Math.abs(x),Math.abs(y));
    assert.deepEqual(trace(i,j),Array.from({length:n},(_,k)=>i+k*(j-i)/n));
  }
});

test('the empty board has exactly two safe placements among 1,820', () => {
  const result = read('../readings/queens.html').split('class="guarantee runaway"')[1]
    .match(/<p class="result" hidden>(.*?)<\/p>/)[1];
  assert.equal(result, 'There are exactly two ways to place four nonattacking queens on an empty 4 by 4 board. You found one.');
  // Choose four distinct squares in increasing order, without using the game rules code.
  let checked = 0;
  const solutions = [];
  for (let a = 0; a < 13; a++) for (let b = a + 1; b < 14; b++)
    for (let c = b + 1; c < 15; c++) for (let d = c + 1; d < 16; d++) {
      checked++;
      const squares = [a, b, c, d];
      const rows = squares.map(i => Math.floor(i / 4));
      const cols = squares.map(i => i % 4);
      const distinct = values => new Set(values).size === 4;
      if (distinct(rows) && distinct(cols) && distinct(rows.map((r, i) => r + cols[i]))
          && distinct(rows.map((r, i) => r - cols[i]))) solutions.push(cols.map(c => c + 1));
    }
  assert.equal(checked, 1820);
  assert.equal(solutions.length, 2);
  assert.deepEqual(solutions, boards);
});

test('eight safe first moves leave no room for the last queen', () => {
  const remaining = starts.filter(start => start.length === 2).flatMap(start =>
    safe(start, 4).map(i => safe([...start, i], 4).length));
  assert.equal(remaining.length, 32);
  assert.equal(remaining.filter(n => n === 0).length, 8);
  assert.equal(remaining.filter(n => n === 1).length, 24);
});

test('a player can move, see an attack, undo, finish and play again', () => {
  let focus;
  const element = () => ({
    events: {}, classes: new Set(), attrs: {},
    addEventListener(name, fn) { this.events[name] = fn; },
    focus() { focus = this; },
    closest() { return this; },
    setAttribute(key, value) { this.attrs[key] = value; },
    get classList() { return {toggle: (name, on) => on ? this.classes.add(name) : this.classes.delete(name)}; },
  });
  const nodes = new Map();
  const get = key => {
    if (!nodes.has(key)) nodes.set(key, element());
    return nodes.get(key);
  };
  const cells = Array.from({length: 16}, element);
  const board = Object.assign(get('.board'), {
    children: cells, firstElementChild: cells[0], style: {setProperty() {}},
  });
  const choose = i => board.events.click({target: cells[i]});
  const pieces = () => cells.flatMap((cell, i) => cell.classes.has('queen') ? [i] : []);
  const undo = get('.undo'), next = get('.another');
  get('.goal').textContent = 'One queen';
  runaway({querySelector: get}, boards);
  assert.deepEqual(pieces(), starts[0]);
  assert.ok(undo.disabled && next.hidden && get('.paper').hidden && !get('.play').hidden);
  board.events.keydown({key: 'ArrowRight', target: cells[0], preventDefault() {}});
  assert.equal(focus, cells[1]);
  assert.equal(focus.attrs['aria-label'], 'row 1, column 2, empty');
  choose(1);
  assert.equal(focus, next);
  assert.equal(cells[1].attrs['aria-label'], 'row 1, column 2, queen');
  assert.ok(!next.hidden && !get('.result').hidden);
  next.events.click();
  assert.equal(focus, cells[0]);
  assert.deepEqual(pieces(), starts[1]);
  const feedback = () => get('[role=status]').textContent;
  assert.equal(feedback(), 'Two queens are missing.');
  choose(0);
  assert.deepEqual(pieces(), starts[1]);
  assert.ok(cells[0].classes.has('trail') && cells[2].classes.has('marked'));
  assert.equal(feedback(), 'The queen in row 1, column 3 attacks row 1, column 1. Two queens are missing.');
  choose(4);
  assert.equal(feedback(), 'One queen is missing.');
  choose(4);
  assert.match(feedback(), /One queen is missing\.$/);
  assert.ok(!undo.disabled && !cells[0].classes.has('trail'));
  undo.events.click();
  assert.match(feedback(), /Two queens are missing\.$/);
  assert.equal(focus, cells[4]);
  assert.deepEqual(pieces(), starts[1]);
  choose(12);
  assert.equal(feedback(), 'No safe square remains. Undo this move and try again. One queen is missing.');
  undo.events.click();
  assert.deepEqual(pieces(), starts[1]);
  choose(13);
  choose(4);
  assert.deepEqual(pieces(), [2, 4, 11, 13]);
  assert.equal(feedback(), 'All four are safe!');
  assert.equal(focus, next);
  next.events.click();
  assert.equal(get('.goal').textContent, 'One queen');
  assert.equal(feedback(), '');
});
