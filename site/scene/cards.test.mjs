// Run with node --test site/scene/cards.test.mjs. Browser geometry is tested separately.
import test from 'node:test';
import assert from 'node:assert/strict';
import {cards} from './cards.js';

for (const top of [0, 17]) {
  test(`Next keeps both axes untouched during the slide (initial scrollTop ${top})`, t => {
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
    const back = element(), next = element(), bar = {
      querySelectorAll: selector => selector === '.step' ? [back, next] : [element(), element()],
    };
    const picker = Object.assign(element(), {querySelector: selector => selector === '.steps' ? bar : {}});
    const writes = [];
    let vertical = top, destination;
    const row = Object.assign(element(), {
      style: {}, scrollLeft: 0, clientWidth: 630, scrollIntoView() {},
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
    events.scrollend();
    assert.deepEqual(writes, top ? [0] : []);
    events.scrollend();
    assert.equal(writes.length, top ? 1 : 0);
  });
}

function gesture(t, pointerType = 'touch') {
  let now = 50;
  const events = {}, classes = new Set();
  const element = () => ({
    events: {}, addEventListener(name, fn) { this.events[name] = fn; },
    setAttribute() {}, removeAttribute() {}, closest() { return null; },
  });
  const row = Object.assign(element(), {
    style: {}, clientWidth: 320, scrollLeft: 0,
    children: [0, 320].map(offsetLeft => ({
      offsetLeft, dataset: {}, getBoundingClientRect: () => ({height: 360}),
    })),
    contains: target => target === row,
    classList: {
      add: name => classes.add(name), contains: name => classes.has(name),
      remove: name => classes.delete(name),
    },
    scrollTo({left}) { this.scrollLeft = left; },
  });
  const picker = Object.assign(element(), {
    querySelector: () => ({querySelectorAll: () => [element(), element()]}),
  });
  const hero = Object.assign(element(), {
    querySelector: selector => selector === '.cards' ? row : picker, querySelectorAll: () => [],
  });
  for (const [key, value] of Object.entries({
    performance: {now: () => now}, matchMedia: () => ({matches: true}), getSelection: () => null, innerWidth: 390,
    ResizeObserver: class { observe() {} }, addEventListener(name, fn) { events[name] = fn; },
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
    advance(ms) { now += ms; }};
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
