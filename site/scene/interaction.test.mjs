import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {puzzle, LINES} from './puzzle.js';

function setup(t) {
  const element = () => ({
    events: {}, attrs: {}, dataset: {}, children: [], nodes: {},
    classList: {toggle() {}}, showModal() {}, focus() {},
    get firstChild() {return this.children[0];},
    replaceChildren() {this.children = [];},
    append(...items) {this.children.push(...items);},
    setAttribute(key,value) {this.attrs[key] = value;},
    removeAttribute(key) {delete this.attrs[key];},
    querySelector(key) {return this.nodes[key] ??= element();},
    addEventListener(key,fn) {this.events[key] = fn;},
    click() {this.events.click();},
  });
  const doc = element();
  doc.createElement = element;
  globalThis.document = doc;
  t.after(() => {delete globalThis.document;});
  const box = doc.querySelector('#try-triangles'), get = key => box.querySelector(key);
  const svg = get('svg'), lines = LINES.map(element);
  svg.append(element());
  svg.querySelectorAll = key => key === 'circle, text' ? [element(),element()] : lines;
  get('[role=status]').append(element(),element(),element());
  get('.found span').parentNode = element();
  const instruction = get('.instruction');
  const html = readFileSync(new URL('../cards/triangles.html', import.meta.url), 'utf8');
  instruction.textContent = html.match(/<span class="instruction" aria-live="polite">([^<]+)/)[1];
  puzzle();
  const explore = get('.unfold'), fold = get('.fold'), leaves = fold.querySelector('.leaves');
  const labels = () => lines.map(line => line.attrs['aria-label']);
  const select = i => svg.events.keydown({key:'Enter',target:lines[i],preventDefault() {}});
  return {box, get, explore, fold, leaves, labels, select, instruction};
}

test('the line instruction follows the mode and every exit from Explore', t => {
  const {box, get, explore, select, instruction} = setup(t);
  const normal = 'Select a line to switch its colour.';
  const preview = 'Select a line to see its four triangles. Only the Switch button changes its colour.';
  assert.equal(instruction.textContent,normal);
  for (const exit of [() => explore.click(), () => box.events.cancel({preventDefault() {}}),
    () => get('.again').click(), () => box.events.close(), () => get('.predict').click(), () => get('.fewer').click()]) {
    explore.click();
    assert.equal(instruction.textContent,preview);
    select(0);
    assert.equal(instruction.textContent,preview);
    exit();
    assert.equal(instruction.textContent,normal);
    if (get('.predict').attrs['aria-pressed'] === 'true') get('.predict').click();
    if (explore.hidden) get('.fewer').click();
  }
});

test('the guide and panels distinguish a preview from the switch just made', t => {
  const {explore, fold, leaves, select, get} = setup(t);
  const guide = fold.querySelector('.guide'), change = fold.querySelector('.switch-base');
  for (const [i, pair, from, to, future, past] of [
    [0, '1-2', 'blue', 'red', '1-2-4 will become one colour, 1-2-5 will lose its match.',
      '1-2-4 became one colour, 1-2-5 lost its match.'],
    [9, '4-5', 'red', 'blue', 'no triangle will gain or lose a match.',
      'No triangle gained or lost a match.'],
  ]) {
    explore.click();
    select(i);
    fold.querySelector('.spread').click();
    const tail = ' Choose a third corner to trace a triangle.';
    assert.equal(guide.textContent,`If you switch ${pair} from ${from} to ${to}, ${future}` + tail);
    for (const button of leaves.children) {
      assert.ok(button.innerHTML.includes('If you switch<br>'));
      assert.ok(button.attrs['aria-label'].includes('If you switch: '));
    }
    change.click();
    assert.equal(guide.textContent,`You switched ${pair} from ${from} to ${to}. ${past}` + tail);
    assert.equal(change.textContent,`Switch ${pair} to ${from}`);
    for (const button of leaves.children) {
      assert.ok(button.innerHTML.includes('You switched<br>'));
      assert.ok(button.attrs['aria-label'].includes('You switched: '));
    }
    get('.again').click();
  }
});

test('explore, trace, switch, cancel and clear on restart, prediction or resize', t => {
  const {box, get, explore, fold, leaves, labels, select} = setup(t);
  const start = labels();
  const choose = () => {
    explore.click();
    const hint = get('[role=status]').children[2];
    hint.textContent = 'Tap nearer one end, away from the dot.';
    select(0);
    assert.doesNotMatch(hint.textContent,/Tap nearer/);
    assert.equal(leaves.children.length,4);
    assert.deepEqual(labels(),start);
  };
  choose();
  fold.querySelector('.spread').click();
  for (const button of leaves.children) {
    leaves.events.click({target:{closest:() => button}});
    assert.equal(button.attrs['aria-pressed'],'true');
    assert.match(button.innerHTML,/<svg/);
    assert.deepEqual(labels(),start);
  }
  const change = fold.querySelector('.switch-base');
  function effects(made, broken, preview = false) {
    for (const button of leaves.children) {
      const dot = Number(button.dataset.dot) + 1;
      const expected = dot === made ? (preview ? '+1 match' : '+1 gained')
        : dot === broken ? (preview ? '−1 match' : '−1 lost') : '= no change';
      assert.ok(button.innerHTML.endsWith(expected), '1-2-' + dot + ' expected ' + expected);
      assert.ok(button.attrs['aria-label'].endsWith(expected));
    }
  }
  effects(4,5,true);
  change.click();
  effects(4,5);
  assert.notEqual(labels()[0],start[0]);
  assert.deepEqual(labels().slice(1),start.slice(1));
  change.click();
  effects(5,4);
  assert.deepEqual(labels(),start);
  for (const action of [() => box.events.cancel({preventDefault() {}}), () => get('.again').click(),
    () => box.events.close(), () => get('.predict').click(), () => get('.fewer').click()]) {
    action();
    assert.equal(fold.hidden,true);
    assert.equal(leaves.children.length,0);
    if (!get('.prediction').hidden && get('.predict').attrs['aria-pressed'] === 'true') get('.predict').click();
    if (explore.hidden) get('.fewer').click();
    choose();
  }
});
