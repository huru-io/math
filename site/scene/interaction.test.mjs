import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {puzzle, LINES} from './puzzle.js';

function setup(t) {
  const element = () => ({
    events: {}, attrs: {}, dataset: {}, children: [], nodes: {},
    classList: {toggle() {}}, showModal() {}, focus() {}, scrollIntoView() {},
    get firstChild() {return this.children[0];},
    replaceChildren(...items) {this.children = []; this.append(...items);},
    append(...items) {
      this.children.push(...items);
      this.textContent = this.children.map(item => item.textContent ?? item).join('');
    },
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
  const preview = 'Select a line to preview four triangles, then use Switch to change its colour.';
  assert.equal(instruction.textContent,normal);
  const status = get('[role=status]'), svg = get('svg');
  const html = readFileSync(new URL('../cards/triangles.html', import.meta.url), 'utf8');
  assert.match(html, /<p class="count" role="status">/);
  // A status has implicit aria-live="polite" unless overridden.
  const live = () => status.attrs['aria-live'] ?? 'polite';
  svg.getScreenCTM = () => ({inverse() {}});
  globalThis.DOMPoint = class {
    constructor(x,y) { this.x = x; this.y = y; }
    matrixTransform() { return this; }
  };
  t.after(() => { delete globalThis.DOMPoint; });
  explore.click();
  svg.events.click({detail: 1, pointerType: 'touch', clientX: 213, clientY: 96});
  assert.equal(status.children[2].textContent, 'Tap nearer one end, away from the dot.');
  assert.equal(live(), 'polite');
  for (const pair of ['1-4','1-5','3-4','3-5']) {
    select(LINES.findIndex(([a,b]) => (a+1) + '-' + (b+1) === pair));
    get('.fold').querySelector('.switch-base').click();
  }
  assert.match(status.children[2].textContent, /^Two is the least possible, so nobody gets below it/);
  assert.equal(live(), 'polite');
  get('.again').click();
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
    [0, '1-2', 'blue', 'red', '1-2-4 will become one colour, 1-2-5 will have two colours.',
      '1-2-4 became one colour, 1-2-5 now has two colours.'],
    [9, '4-5', 'red', 'blue', 'the same single-colour triangles will remain.',
      'The same single-colour triangles remain.'],
  ]) {
    explore.click();
    select(i);
    fold.querySelector('.spread').click();
    const tail = ' Choose a third corner to trace a triangle. ';
    assert.equal(guide.textContent,`If you switch ${pair} from ${from} to ${to}, ${future}` + tail + 'Total now 6, after the switch 6.');
    for (const button of leaves.children) {
      assert.ok(button.innerHTML.includes('If you switch<br>'));
      assert.ok(button.attrs['aria-label'].includes('If you switch: '));
    }
    change.click();
    assert.equal(guide.textContent,`You switched ${pair} from ${from} to ${to}. ${past}` + tail + 'Total was 6, now 6.');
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
  function effects(made, broken, past = true) {
    for (const button of leaves.children) {
      const dot = Number(button.dataset.dot) + 1;
      const expected = dot === made ? (past ? 'became one colour' : 'becomes one colour')
        : dot === broken ? (past ? 'became two colours' : 'becomes two colours')
        : (past ? 'stayed two colours' : 'stays two colours');
      assert.ok(button.innerHTML.endsWith(expected), '1-2-' + dot + ' expected ' + expected);
      assert.ok(button.attrs['aria-label'].endsWith(expected));
    }
  }
  effects(4,5,false);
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

test('the list names what it counts and stays hidden during prediction', t => {
  const {get} = setup(t);
  const list = get('.found span');
  checkNames(list.children[0]);
  assert.match(list.textContent, /^Single-colour triangles: \d-\d-\d/);
  get('.predict').click();
  assert.equal(list.textContent, '');
});

test('tracing shows the original six-dot layout inside the chosen panel', t => {
  const {explore, fold, leaves, select, labels} = setup(t);
  const start = labels();
  explore.click();
  select(0);
  fold.querySelector('.spread').click();
  for (const [i, button] of leaves.children.entries()) {
    let scrolled;
    button.scrollIntoView = options => { scrolled = options; };
    leaves.events.click({target: {closest: () => button}});
    assert.match(button.innerHTML, /viewBox="0 0 282 265"/);
    assert.equal(button.innerHTML.match(/<circle /g)?.length, 6);
    assert.ok(button.innerHTML.includes('Tracing 1-2-' + (i+3)));
    assert.ok(button.attrs['aria-label'].includes('Tracing 1-2-' + (i+3)));
    assert.equal(scrolled?.block, 'nearest');
    assert.deepEqual(leaves.children.filter(b => b.attrs['aria-pressed'] === 'true'), [button]);
    assert.deepEqual(labels(), start);
  }
});

test('all 60 traces connect the selected ends and corner in their original positions', t => {
  const {explore, fold, leaves, select} = setup(t);
  const dots = ['75 16','229 36','266 126','172 249','75 236','16 93'];
  explore.click();
  for (const [i,[a,b]] of LINES.entries()) {
    select(i);
    fold.querySelector('.spread').click();
    const others = dots.map((_,j) => j).filter(j => j !== a && j !== b);
    assert.equal(leaves.children.length,4);
    for (const [index, button] of leaves.children.entries()) {
      const c = others[index];
      leaves.events.click({target: {closest: () => button}});
      const paths = [...button.innerHTML.matchAll(/<path d="([^"]+)"/g)].map(m => m[1]);
      assert.deepEqual(paths, [[a,c],[b,c],[a,b]].map(([x,y]) => 'M' + dots[x] + 'L' + dots[y]));
      assert.ok(button.attrs['aria-label'].startsWith('Tracing ' + [a+1,b+1,c+1].sort().join('-') + ','));
    }
  }
});

test('all 15 lines in both directions separate each triangle from the board total', t => {
  const {explore, fold, leaves, select, labels, get} = setup(t);
  const guide = fold.querySelector('.guide'), change = fold.querySelector('.switch-base');
  const counter = get('[role=status]');
  // Derive the answer directly from the colours on the board, independently of preview().
  const colours = () => labels().map(label => label.split(', ')[1]);
  function mono(board, a, b, c) {
    const edge = (x,y) => board[LINES.findIndex(pair => pair.includes(x) && pair.includes(y))];
    return edge(a,b) === edge(a,c) && edge(a,b) === edge(b,c);
  }
  function total(board) {
    let count = 0;
    for (const [a,b] of LINES) for (let c = b+1; c < 6; c++) {
      if (mono(board,a,b,c)) count++;
    }
    return count;
  }
  let wrongTotals = 0, wrongPanels = 0, cases = 0;
  const visible = [];
  guide.scrollIntoView = () => visible.push('guide');
  change.scrollIntoView = () => visible.push('switch');
  explore.click();
  for (const [i,[a,b]] of LINES.entries()) {
    for (let turn = 0; turn < 2; turn++) {
      const before = colours(), after = before.slice();
      after[i] = before[i] === 'red' ? 'blue' : 'red';
      const from = total(before), to = total(after);
      select(i);
      fold.querySelector('.spread').click();
      assert.equal(leaves.children.length,4);
      const corner = leaves.children.find(button => Number(button.dataset.dot) === 3);
      if (corner) leaves.events.click({target: {closest: () => corner}});
      for (const switched of [false,true]) {
        if (switched) {
          change.click();
          assert.deepEqual(visible.splice(0), ['guide','switch']);
        }
        assert.deepEqual(colours(), switched ? after : before);
        assert.equal(parseInt(counter.children[1].textContent), switched ? to : from);
        const sentence = switched ? `Total was ${from}, now ${to}.` : `Total now ${from}, after the switch ${to}.`;
        const [words,line] = guide.children;
        checkNames(words);
        assert.equal(line.className, 'switch-total');
        assert.equal(line.textContent, sentence);
        if (!guide.textContent.endsWith(' ' + sentence)) wrongTotals++;
        for (const button of leaves.children) {
          const c = Number(button.dataset.dot);
          const was = mono(before,a,b,c), now = mono(after,a,b,c);
          const words = switched
            ? (was === now ? 'stayed' : 'became')
            : (was === now ? 'stays' : 'becomes');
          const effect = words + (now ? ' one colour' : ' two colours');
          if (!button.innerHTML.endsWith(effect) || !button.attrs['aria-label'].endsWith(effect)) wrongPanels++;
          cases++;
        }
      }
    }
  }
  assert.deepEqual({cases, wrongTotals, wrongPanels}, {cases: 240, wrongTotals: 0, wrongPanels: 0});
});

test('the total sits next to the panels and wraps only between words', () => {
  const page = readFileSync(new URL('../page.html', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../cards/triangles.html', import.meta.url), 'utf8');
  assert.match(html, /<div class="leaves"><\/div>\s*<p class="guide" aria-live="polite">/);
  assert.match(page, /\.fold \.guide\{[^}]*display:flex;flex-direction:column/);
  const style = page.match(/\.guide \.switch-total\{([^}]+)\}/)?.[1];
  assert.match(style, /order:-1/);
  assert.match(style, /font-size:1\.125rem/);
  assert.match(style, /overflow-wrap:normal/);
});

function checkNames(words) {
  const names = words.children.filter(item => item.className === 'dot-name');
  assert.deepEqual(names.map(item => item.textContent), words.textContent.match(/\d-\d(?:-\d)?/g));
}

test('line and triangle names stay together', () => {
  const page = readFileSync(new URL('../page.html', import.meta.url), 'utf8');
  assert.match(page, /\.dot-name\{white-space:nowrap\}/);
});
