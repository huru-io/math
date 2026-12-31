// Run with node --test site/scene/cards.test.mjs. Browser geometry is tested separately.
import test from 'node:test';
import assert from 'node:assert/strict';
import {cards} from './cards.js';

for (const mode of ['native', 'focused']) {
  const top = mode === 'focused' ? 0 : 17;
  test(`Next keeps both axes untouched during the slide (${mode})`, t => {
    const listeners = new Map();
    const element = () => {
      const events = {};
      const el = {
        addEventListener(name, fn) { events[name] = fn; },
        setAttribute() {}, removeAttribute() {},
      };
      listeners.set(el, events);
      return el;
    };
    const views = [];
    const back = element(), next = element(), bar = {
      contains: el => el === next,
      querySelectorAll: selector => selector === '.step' ? [back, next] : [element(), element()],
    };
    next.scrollIntoView = options => views.push(['next', options.block]);
    const picker = Object.assign(element(), {querySelector: selector => selector === '.steps' ? bar : {}});
    const writes = [];
    let vertical = top, destination;
    const row = Object.assign(element(), {
      style: {}, scrollLeft: 0, clientWidth: 630, scrollIntoView(options) { views.push(['row', options.block]); },
      children: [1800, 310].map((height, i) => ({
        dataset: {workshop: String(i)}, offsetLeft: i * 630,
        getBoundingClientRect: () => ({height}),
      })),
      scrollTo({left, behavior}) { assert.equal(behavior, 'smooth'); destination = left; },
    });
    Object.defineProperty(row, 'scrollTop', {
      get: () => vertical,
      set(value) { writes.push(value); vertical = value; },
    });
    const hero = Object.assign(element(), {
      querySelector: selector => selector === '.cards' ? row : picker, querySelectorAll: () => [],
    });
    for (const [key, value] of Object.entries({
      document: {activeElement: mode === 'focused' ? next : null},
      matchMedia: () => ({matches: false}), addEventListener() {},
      ResizeObserver: class { observe() {} },
    })) {
      const previous = Object.getOwnPropertyDescriptor(globalThis, key);
      t.after(() => {
        if (previous) Object.defineProperty(globalThis, key, previous);
        else delete globalThis[key];
      });
      globalThis[key] = value;
    }
    cards(hero, () => {});
    listeners.get(next).click();
    assert.equal(destination, 630);
    const events = listeners.get(row);
    for (const x of [315, 470, destination]) {
      row.scrollLeft = x;
      events.scroll();
      assert.deepEqual(writes, []);
    }
    assert.deepEqual(views, mode === 'focused' ? [['next', 'nearest']] : [['row', 'start']]);
    events.scrollend();
    assert.deepEqual(writes, top ? [0] : []);
    events.scrollend();
    assert.equal(writes.length, top ? 1 : 0);
  });
}

function gesture(t, pointerType = 'touch', count = 2, smooth = false) {
  let resize;
  let now = 50;
  const events = {}, classes = new Set();
  const element = () => ({
    events: {}, addEventListener(name, fn) { this.events[name] = fn; },
    setAttribute() {}, removeAttribute() {}, closest() { return null; },
  });
  const next = element(), dots = Array.from({length: count}, element);
  const row = Object.assign(element(), {
    scrollIntoView() {}, scrollTop: 0, style: {}, clientWidth: 320, scrollLeft: 0,
    children: Array.from({length: count}, (_, i) => ({
      get offsetLeft() { return i * row.clientWidth; }, dataset: {}, getBoundingClientRect: () => ({height: 360}),
    })),
    contains: target => target === row,
    classList: {
      add: name => classes.add(name), contains: name => classes.has(name),
      remove: name => classes.delete(name),
    },
    scrollTo({left, behavior}) { if (behavior === 'instant') this.scrollLeft = left; },
  });
  const picker = Object.assign(element(), {
    querySelector: () => ({contains: () => false, querySelectorAll: key =>
      key === '.dot' ? dots : [element(), next]}),
  });
  const hero = Object.assign(element(), {
    querySelector: selector => selector === '.cards' ? row : picker, querySelectorAll: () => [],
  });
  for (const [key, value] of Object.entries({
    document: {}, performance: {now: () => now}, matchMedia: () => ({matches: !smooth}), getSelection: () => null, innerWidth: 390,
    ResizeObserver: class {
      constructor(fn) { this.fn = fn; }
      observe(target) { if (target === row) resize = this.fn; }
    }, addEventListener(name, fn) { events[name] = fn; },
  })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old);
      else delete globalThis[key];
    });
    globalThis[key] = value;
  }
  cards(hero, () => {});
  const at = clientX => ({
    clientX, pointerId: 1, timeStamp: 50, button: 0, pointerType,
    target: pointerType === 'touch' ? hero : row,
  });
  const link = element();
  row.contains = target => target === row || target === link;
  const down = (point = at(120)) => {
    events.pointerdown?.(point);
    hero.events.pointerdown(point);
  };
  const enter = () => {
    const key = {target: link, key: 'Enter'};
    events.keydown?.(key);
    row.events.keydown?.(key);
  };
  const start = () => {
    down();
    events.pointermove(at(85));
    assert.ok(classes.has('held'));
  };
  const finish = (type = 'pointerup', target = link, offset = 0) => {
    events.pointermove(at(120 - offset));
    events[type]({...at(120 - offset), type, target});
  };
  const blocked = (detail = 1, pointerId = 1) => {
    let prevented = false;
    row.events.click({target: link, detail, ...(pointerId === null ? {} : {pointerId}), preventDefault() { prevented = true; }});
    return prevented;
  };
  const settled = () => {
    assert.ok(!classes.has('held'));
    assert.equal(row.scrollLeft, 0);
  };
  return {events, hero, row, picker, link, at, down, enter, start, finish, blocked, settled,
    advance(ms) { now += ms; },
    dot(i) { dots[i].events.click(); },
    next() { next.events.click(); },
    resize(width) { row.clientWidth = width; resize(); },
    position(card) { row.scrollLeft = card * row.clientWidth; row.events.scroll(); },
    key(key) {
      const event = {key, target: row, preventDefault() {}};
      events.keydown(event);
      picker.events.keydown(event);
    }};
}

test('a late scrollend cannot cancel the second dot at a vertical offset', t => {
  const g = gesture(t, 'mouse', 2, true);
  const row = g.row;
  row.onscrollend = null;
  // A taller neighbouring card can overflow the fitted row. Focusing a
  // link or scrolling a match into view can shift that row vertically.
  let top = 0, destination;
  Object.defineProperty(row, 'scrollTop', {
    get: () => top,
    set(value) { top = value; destination = undefined; }, // A write cancels smooth scrolling.
  });
  row.scrollTo = ({left, behavior}) => {
    assert.equal(behavior, 'smooth');
    destination = left;
  };
  row.scrollTop = 20;
  g.dot(1);
  assert.equal(destination, 320);
  g.advance(2);
  row.events.scrollend();
  if (destination !== undefined) g.position(destination / row.clientWidth);
  assert.deepEqual([row.scrollLeft, row.scrollTop], [320, 20]);
  row.events.scrollend();
  assert.equal(row.scrollTop, 0);
});

for (const choice of ['dot', 'Next', 'ArrowRight']) {
  test(`a late scrollend leaves the slide and resize target intact after ${choice}`, t => {
    const g = gesture(t, 'mouse', 2, true);
    g.row.onscrollend = null;
    g.row.scrollTop = 20;
    if (choice === 'dot') g.dot(1);
    else if (choice === 'Next') g.next();
    else g.key(choice);
    const offsets = [];
    for (const delay of [2, 16]) {
      g.advance(delay);
      g.position(0);
      g.row.events.scrollend();
      offsets.push(g.row.scrollTop);
    }
    g.resize(303);
    assert.deepEqual([offsets, g.row.scrollLeft], [[20, 20], 303]);
    g.row.events.scroll();
    g.row.events.scrollend();
    assert.equal(g.row.scrollTop, 0);
  });
}

test('a wheel interrupts the choice before scrollend', t => {
  const g = gesture(t, 'mouse', 2, true);
  g.row.onscrollend = null;
  g.row.scrollTop = 28;
  g.dot(1);
  g.events.wheel();
  g.row.events.scrollend();
  g.resize(303);
  assert.deepEqual([g.row.scrollTop, g.row.scrollLeft], [0, 0]);
});

const slides = [
  ...[101, 499, 100].map(delay => [`Next again at the edge, resize after ${400 + delay} ms`, 2, 0, g => {
    g.next(); g.advance(400); g.next(); g.advance(delay);
  }]),
  ['End reached then left', 3, 1, g => { g.key('End'); g.position(1.5); g.position(1.49); }],
  ['Home reached then left', 3, 1, g => { g.position(2); g.key('Home'); g.position(.49); g.position(.51); }],
  ['cancel without movement', 3, 0, g => { g.next(); g.events.pointercancel({pointerId: 1, type: 'pointercancel'}); }],
  ['End crossing the middle', 3, 2, g => { g.key('End'); g.position(1); }],
  ['second choice renews the deadline', 3, 2, g => { g.next(); g.advance(400); g.next(); g.advance(499); }],
  ['Next still pending at 499 ms', 2, 1, g => { g.next(); g.advance(499); }],
];
for (const [name, count, expected, choose] of slides) {
  test(`resize during a slide: ${name}`, t => {
    const g = gesture(t, 'mouse', count, true);
    choose(g);
    g.resize(303);
    const positions = [g.row.scrollLeft];
    g.row.events.scroll();
    positions.push(g.row.scrollLeft);
    g.row.events.scrollend();
    positions.push(g.row.scrollLeft);
    assert.deepEqual(positions, Array(3).fill(expected * 303));
  });
}

for (const pointerType of ['mouse', 'touch']) {
  for (const stop of ['pointerup', 'pointercancel']) {
    for (const offset of [0, 1]) {
      test(`${pointerType} ${stop} within ${offset}px handles the release and next press`, t => {
        const g = gesture(t, pointerType);
        g.start();
        g.finish(stop, g.link, offset);
        assert.equal(g.blocked(), stop === 'pointerup');
        g.settled();
        const tap = {...g.at(110), target: g.link};
        g.down(tap);
        g.events.pointerup({...tap, type: 'pointerup'});
        assert.equal(g.blocked(), false);
        g.enter();
        assert.equal(g.blocked(0), false);
        let handled = false;
        g.picker.events.keydown({key: 'ArrowRight', preventDefault() { handled = true; }});
        assert.ok(handled);
        assert.equal(g.row.scrollLeft, 320);
      });
    }
  }
}

for (const stop of ['pointerup', 'pointercancel']) {
  test(`${stop} outside without a click allows direct activation`, t => {
    const g = gesture(t);
    g.start();
    g.finish(stop, g.hero);
    g.settled();
    assert.equal(g.blocked(0), false);
  });
}

test('one release click is stopped, then direct and pointer clicks work', t => {
  const g = gesture(t, 'mouse');
  g.start();
  g.finish();
  assert.equal(g.blocked(), true);
  assert.equal(g.blocked(0), false);
  assert.equal(g.blocked(), false);
  g.start();
  g.finish();
  assert.equal(g.blocked(), true);
  assert.equal(g.blocked(), false);
});

for (const background of [false, true]) {
  test(`second touch on ${background ? 'background' : 'row'} leaves the first drag intact`, t => {
    const g = gesture(t);
    g.start();
    const second = {...g.at(90), pointerId: 2, target: background ? g.hero : g.link};
    g.down(second);
    g.finish();
    g.settled();
    g.events.pointerup({...second, type: 'pointerup'});
    assert.equal(g.blocked(1, 2), false);
    assert.equal(g.blocked(), true);
  });
}

test('a click without pointerId is blocked at 99 ms but not at 100 ms', t => {
  const g = gesture(t, 'mouse');
  for (const delay of [99, 100]) {
    g.start();
    g.finish();
    g.advance(delay);
    assert.equal(g.blocked(1, null), delay < 100);
  }
});

test('key or new press clears a release that sent no click', t => {
  const g = gesture(t);
  g.start();
  g.finish();
  g.enter();
  assert.equal(g.blocked(), false);
  g.start();
  g.finish();
  g.down({...g.at(110), target: g.link});
  assert.equal(g.blocked(), false);
});

test('same mouse can press again after a lost release', t => {
  const g = gesture(t, 'mouse');
  g.start();
  g.events.pointermove(g.at(120));
  g.down();
  g.events.pointerup({...g.at(120), type: 'pointerup'});
  g.settled();
  assert.equal(g.blocked(), false);
});

test('a mouse drag captures the row only after crossing the threshold', t => {
  const g = gesture(t, 'mouse'), captures = [];
  g.row.setPointerCapture = id => captures.push(id);
  g.down();
  g.events.pointermove(g.at(116));
  assert.deepEqual(captures, []);
  g.events.pointermove(g.at(100));
  g.finish();
  assert.deepEqual(captures, [1]);
});

test('the grip releases when the mouse returns with no button down', t => {
  const g = gesture(t, 'mouse'), captures = [];
  g.row.setPointerCapture = id => captures.push(id);
  g.down();
  g.events.pointermove({...g.at(116), buttons: 1});
  // Released outside the window, with no pointerup, blur or cancel.
  g.events.pointermove({...g.at(60), buttons: 0});
  g.settled();
  assert.deepEqual(captures, []);
  const touch = {...g.at(120), pointerType: 'touch', pointerId: 2, target: g.hero};
  g.down(touch);
  g.events.pointermove({...touch, clientX: 60, buttons: 1});
  g.events.pointerup({...touch, clientX: 60, type: 'pointerup', timeStamp: 80});
  assert.equal(g.row.scrollLeft, 320);
});

test('lost mouse capture frees the background for a touch drag', t => {
  const g = gesture(t, 'mouse');
  g.start();
  g.row.events.lostpointercapture?.({pointerId: 1, target: g.row, timeStamp: 500});
  const touch = {...g.at(120), pointerType: 'touch', pointerId: 2, target: g.hero};
  g.down(touch);
  g.events.pointermove({...touch, clientX: 60});
  g.events.pointerup({...touch, clientX: 60, type: 'pointerup', timeStamp: 80});
  assert.equal(g.row.scrollLeft, 320);
});

for (const buttons of [0, 1]) {
  test(`Home and resize after lost mouse capture with buttons=${buttons}`, t => {
    const g = gesture(t, 'mouse', 2, true);
    g.start();
    g.row.events.lostpointercapture({pointerId: 1, target: g.row, timeStamp: 500});
    // No pointerup for the mouse. A different pointer completes a swipe.
    g.advance(500);
    const touch = {...g.at(120), pointerType: 'touch', pointerId: 2, target: g.hero, timeStamp: 550};
    g.down(touch);
    g.events.pointermove({...touch, clientX: 60, buttons: 1});
    g.events.pointerup({...touch, clientX: 60, type: 'pointerup', timeStamp: 580, buttons: 0});
    g.position(1);
    g.row.events.scrollend();
    g.events.pointermove({...g.at(85), buttons, timeStamp: 900});
    g.key('Home');
    g.resize(303);
    assert.equal(g.row.scrollLeft, buttons === 0 ? 0 : 303);
  });
}

test('card navigation leaves keys on links and summaries alone', t => {
  const g = gesture(t);
  const summary = {tagName: 'SUMMARY'};
  const contains = g.row.contains;
  g.row.contains = target => target === summary || contains(target);
  for (const target of [g.link, summary]) {
    for (const key of ['Home', 'End', 'ArrowRight', 'ArrowLeft']) {
      g.picker.events.keydown({target, key, preventDefault() { assert.fail(key); }});
      assert.equal(g.row.scrollLeft, 0);
    }
  }
  let handled = false;
  g.picker.events.keydown({target: g.row, key: 'End', preventDefault() { handled = true; }});
  assert.ok(handled);
  assert.equal(g.row.scrollLeft, 320);
});

test('touch near a crossing asks for a clearer tap and leaves the puzzle unchanged', async t => {
  const {puzzle} = await import('./puzzle.js');
  function node() {
    const parts = new Map();
    return {
      classList: {toggle() {}}, replaceChildren() {}, events: {}, append() {}, focus() {}, removeAttribute() {},
      setAttribute(key, value) { this[key] = value; },
      addEventListener(key, fn) { this.events[key] = fn; },
      querySelector(key) {
        if (!parts.has(key)) parts.set(key, node());
        return parts.get(key);
      },
    };
  }
  const doc = node(), box = doc.querySelector('#try-triangles'), svg = box.querySelector('svg');
  const lines = Array.from({length: 15}, node);
  svg.querySelectorAll = key => key === '[role=button]' ? lines : [];
  svg.firstChild = node();
  svg.getScreenCTM = () => ({inverse() {}});
  doc.createElement = node;
  box.showModal = () => {};
  box.querySelector('.found span').parentNode = node();
  const status = box.querySelector('[role=status]');
  status.children = [node(), node(), node()];
  globalThis.document = doc;
  globalThis.DOMPoint = class {
    constructor(x, y) { Object.assign(this, {x, y}); }
    matrixTransform() { return this; }
  };
  t.after(() => { delete globalThis.document; delete globalThis.DOMPoint; });
  puzzle();
  const labels = () => lines.map(line => line['aria-label']);
  const tap = (x, y, legacy) => {
    svg.events.pointerdown?.({pointerType: 'touch'});
    svg.events.click({detail: 1, clientX: x, clientY: y, pointerType: legacy ? undefined : 'touch'});
  };
  for (const legacy of [false, true]) {
    const before = labels();
    tap(213, 96, legacy); // Lines 1–3 and 2–4 nearly coincide here.
    assert.deepEqual(labels(), before);
    assert.match(status.children[2].textContent, /Tap nearer one end, away from the dot/);
    tap(152, 26, legacy);
    assert.notEqual(labels()[0], before[0]);
    assert.doesNotMatch(status.children[2].textContent, /Tap nearer/);
    box.querySelector('.fewer').events.click();
  }
});

test('a slow drag keeps its distance through a width change and release', t => {
  const g = gesture(t, 'mouse');
  g.down(g.at(240));
  g.events.pointermove(g.at(130));
  g.row.events.scroll();
  g.resize(303);
  assert.equal(g.row.scrollLeft, 110);
  g.events.pointerup({...g.at(130), type: 'pointerup', timeStamp: 500});
  assert.equal(g.row.scrollLeft, 303);
  assert.ok(g.blocked());
});

test('a width change before capture keeps the press on the same card', t => {
  const g = gesture(t, 'mouse', 3);
  g.position(1);
  g.down();
  g.events.pointermove(g.at(114));
  g.resize(480);
  g.events.pointermove(g.at(110));
  assert.equal(g.row.scrollLeft, 490);
  g.events.pointerup({...g.at(110), type: 'pointerup', timeStamp: 500});
  assert.equal(g.row.scrollLeft, 480);
});

test('without scrollend a settled row clears vertical overflow after scrolling stops', t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  const g = gesture(t, 'mouse', 3, true);
  g.key('End');
  g.row.scrollTop = 28;
  g.position(1);
  t.mock.timers.tick(50);
  assert.equal(g.row.scrollTop, 28);
  g.position(1.4);
  t.mock.timers.tick(500);
  assert.equal(g.row.scrollTop, 28);
  g.position(2);
  t.mock.timers.tick(500);
  assert.equal(g.row.scrollTop, 0);
});

test('a move can see the new width before the resize callback', t => {
  const g = gesture(t, 'mouse', 3);
  g.position(1);
  g.down();
  g.row.clientWidth = 480;
  g.events.pointermove(g.at(110));
  assert.equal(g.row.scrollLeft, 490);
  g.resize(480);
  assert.equal(g.row.scrollLeft, 490);
});

function shifted(t) {
  t.mock.timers.enable({apis: ['setTimeout']});
  const g = gesture(t, 'mouse', 2, true);
  g.row.scrollTop = 28;
  g.position(0);
  g.wait = ms => { g.advance(ms); t.mock.timers.tick(ms); };
  return g;
}

for (const end of ['pointerup', 'pointercancel']) {
  test(`without scrollend a held press without a drag clears overflow after ${end}`, t => {
    const g = shifted(t);
    g.down();
    g.wait(200);
    assert.equal(g.row.scrollTop, 28);
    g.events[end]({...g.at(120), type: end});
    g.wait(160);
    assert.equal(g.row.scrollTop, 0);
    assert.ok(!g.blocked());
  });
}

test('without scrollend a pending choice expires without another scroll', t => {
  const g = shifted(t);
  g.next();
  g.wait(150);
  g.wait(349);
  assert.equal(g.row.scrollTop, 28);
  g.wait(2);
  assert.equal(g.row.scrollTop, 0);
});

test('without scrollend a second press before the timer delays the check until release', t => {
  const g = shifted(t);
  g.down();
  g.wait(40);
  g.events.pointerup({...g.at(120), type: 'pointerup'});
  g.wait(60);
  g.down();
  g.wait(200);
  assert.equal(g.row.scrollTop, 28);
  g.events.pointerup({...g.at(120), type: 'pointerup'});
  g.wait(160);
  assert.equal(g.row.scrollTop, 0);
});

test('without scrollend a drag ending exactly at a snap needs no further scroll', t => {
  const g = shifted(t);
  g.down();
  g.events.pointermove(g.at(-200));
  g.row.events.scroll();
  g.wait(400);
  assert.equal(g.row.scrollTop, 28);
  g.events.pointerup({...g.at(-200), type: 'pointerup', timeStamp: 450});
  g.wait(160);
  assert.equal(g.row.scrollLeft, 320);
  assert.equal(g.row.scrollTop, 0);
});
