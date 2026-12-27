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
