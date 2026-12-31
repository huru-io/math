// The card selector. The cards are a scrolling list that works on its own; this adds
// arrows, dots, keys and dragging, and tells the background where the reader is.
import {clamp} from './tools.js';

export function cards(hero, moved) {
  const row = hero.querySelector('.cards'), list = row ? [...row.children] : [];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const step = () => list.length > 1 ? list[1].offsetLeft - list[0].offsetLeft : 1;
  const place = () => row ? clamp(row.scrollLeft / step(), 0, Math.max(list.length - 1, 0)) : 0;
  const ids = list.map(card => card.dataset.workshop);
  if (list.length < 2) return {ids, place};

  const box = hero.querySelector('.picker'), bar = box.querySelector('.steps'), said = box.querySelector('.said');
  const [back, next] = bar.querySelectorAll('.step'), dots = [...bar.querySelectorAll('.dot')];
  let current = -1, asked = -1e9, aimed = 0;
  // A resize may finish an uninterrupted choice. Its deadline is separate
  // from the starting point used by quick presses and drags.
  const pointers = new Set();
  let pendingUntil = 0;
  const interrupt = () => { pendingUntil = 0; };
  bar.hidden = false;

  // Measure the active card at its natural height, including any open reading.
  function fit() {
    const height = Math.ceil(list[current].getBoundingClientRect().height);
    if (height > 0) row.style.height = height + 'px';
  }
  function mark() {
    const now = Math.round(place());
    if (now === aimed) interrupt();
    if (now === current) return;
    const changing = current !== -1;
    current = now;
    fit();
    if (changing) {
      // A tall card can push the focused controls below the viewport.
      const active = document.activeElement;
      if (bar.contains(active)) active.scrollIntoView({block: 'nearest', inline: 'nearest', behavior: 'instant'});
      else row.scrollIntoView({block: 'start', inline: 'nearest', behavior: 'instant'});
    }
    dots.forEach((dot, i) => i === now ? dot.setAttribute('aria-current', 'true') : dot.removeAttribute('aria-current'));
    // Not disabled: a button that is disabled while focused drops the keyboard reader's place.
    back.setAttribute('aria-disabled', now === 0);
    next.setAttribute('aria-disabled', now === list.length - 1);
    for (const still of hero.querySelectorAll('.still')) still.classList.toggle('on', still.dataset.workshop === ids[now]);
  }
  function go(request, speak) {
    const to = clamp(request, 0, list.length - 1);
    asked = performance.now();
    if (!speak || calm.matches || grip || pointers.size || to === current) interrupt();
    // A further step past the edge cannot renew the previous choice.
    else if (to === request) pendingUntil = asked + 500;
    aimed = to;
    row.scrollTo({left: to * step(), behavior: calm.matches ? 'instant' : 'smooth'});
    if (speak) said.textContent = `Card ${to + 1} of ${list.length}: ${list[to].dataset.title}`;
  }
  // Two quick presses move two cards, although the first is still under way.
  const near = () => performance.now() - asked < 500 ? aimed : Math.round(place());
  back.addEventListener('click', () => go(near() - 1, true));
  next.addEventListener('click', () => go(near() + 1, true));
  dots.forEach((dot, i) => dot.addEventListener('click', () => go(i, true)));
  box.addEventListener('keydown', event => {
    if (event.target !== row && row.contains(event.target)) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const to = {ArrowLeft: near() - 1, ArrowRight: near() + 1, Home: 0, End: list.length - 1}[event.key];
    if (to === undefined) return;
    event.preventDefault();
    go(to, true);
  });
  // Writing either scroll axis can cancel a smooth scroll on the other one.
  // Clear vertical overflow only once the row has reached a snap point.
  function clearOverflow() {
    if (row.scrollTop !== 0 && Math.abs(place() - current) * step() <= 1) row.scrollTop = 0;
  }
  let idle, deferred = false;
  function checkIdle() {
    deferred = !!grip;
    if (deferred) return; // Recheck when this press ends, even without a drag.
    const remaining = pendingUntil - performance.now();
    if (remaining > 0) idle = setTimeout(checkIdle, Math.ceil(remaining));
    else clearOverflow();
  }
  function endGrip() {
    grip = null;
    if (deferred) {
      deferred = false;
      idle = setTimeout(checkIdle, 150);
    }
  }
  row.addEventListener('scroll', () => {
    mark();
    moved();
    if (!('onscrollend' in row)) {
      clearTimeout(idle);
      deferred = false;
      if (row.scrollTop !== 0) idle = setTimeout(checkIdle, 150);
    }
  }, {passive: true});
  row.addEventListener('scrollend', () => {
    // The previous scroll may end while the new slide is still at its start.
    // Leave both axes alone until arrival, interruption or the choice deadline.
    if (performance.now() < pendingUntil) return;
    interrupt();
    clearOverflow();
  });
  addEventListener('wheel', interrupt, {capture: true, passive: true});
  addEventListener('touchmove', interrupt, {capture: true, passive: true});
  let wide = row.clientWidth, grip = null, release = null;
  function dragLeft() {
    // Keep the press anchored to its card even if the width changed before capture.
    const width = row.clientWidth;
    const from = grip.width === width ? grip.from : grip.from * width / grip.width;
    return from - grip.moved * (grip.inside ? 1 : step() / Math.min(innerWidth * .6, 420));
  }
  new ResizeObserver(() => {
    if (row.clientWidth === wide) return;
    wide = row.clientWidth;
    const card = performance.now() < pendingUntil ? aimed : current;
    const left = grip && grip.moved !== null ? dragLeft() : Math.max(card, 0) * wide;
    row.scrollTo({left, behavior: 'instant'});
    moved();
  }).observe(row);

  // Fingers swipe the row natively. A mouse drags it, and a finger may also swipe over the background.
  const clearRelease = () => { release = null; };
  addEventListener('pointerdown', event => {
    pointers.add(event.pointerId);
    interrupt();
    clearRelease();
  }, true);
  addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        (event.target !== row && !bar.contains(event.target)) ||
        !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) interrupt();
    clearRelease();
  }, true);
  hero.addEventListener('pointerdown', event => {
    if (grip && event.pointerId !== grip.id) return;
    // The same pointer may have been released outside the window.
    if (grip) {
      endGrip();
      row.classList.remove('held');
    }
    const inside = row.contains(event.target), touch = event.pointerType === 'touch';
    if (event.button || touch === inside || event.target.closest('button')) return;
    grip = {id: event.pointerId, x: event.clientX, from: row.scrollLeft, width: row.clientWidth || 1, card: near(), inside, moved: null, when: event.timeStamp};
  });
  addEventListener('pointermove', event => {
    if (event.buttons === 0) pointers.delete(event.pointerId);
    if (!grip || event.pointerId !== grip.id) return;
    if (event.pointerType === 'mouse' && event.buttons === 0) return drop(event);
    const by = event.clientX - grip.x;
    if (grip.moved === null) {
      if (Math.abs(by) < 7) return;
      // Capture only after a drag begins. A normal press still clicks the link.
      // With capture, the release and its click target the row, even over a link.
      if (grip.inside && row.setPointerCapture) {
        try { row.setPointerCapture(grip.id); }
        catch (error) { if (error.name !== 'NotFoundError') throw error; }
      }
      row.classList.add('held');
      getSelection()?.removeAllRanges();
    }
    grip.moved = by;
    // Over the wide background a third of the way across is a whole card.
    row.scrollLeft = dragLeft();
  }, {passive: true});
  const drop = event => {
    if (!grip || event.pointerId !== grip.id) return;
    const {moved: by, card, when} = grip, flick = Math.abs(by) > 30 && event.timeStamp - when < 350;
    endGrip();
    if (by === null) return; // Zero means a drag came back to its starting point.
    if (event.type === 'pointerup') release = {id: event.pointerId, until: performance.now() + 100};
    const to = flick || Math.abs(place() - card) > .3 ? card - Math.sign(by) : card;
    go(to);
    // Snapping returns once the row has arrived, or it would jump there.
    const settle = () => row.classList.remove('held');
    if (calm.matches || Math.abs(place() - clamp(to, 0, list.length - 1)) < .01) settle();
    else { row.addEventListener('scrollend', settle, {once: true}); setTimeout(settle, 900); }
  };
  // A mouse can leave the window before the browser sends pointerup.
  row.addEventListener('lostpointercapture', event => {
    if (event.target === row && grip?.inside) drop(event);
  });
  addEventListener('blur', () => {
    pointers.clear();
    interrupt();
    if (grip?.inside) drop({pointerId: grip.id, type: 'blur', timeStamp: performance.now()});
  });
  const finish = event => {
    pointers.delete(event.pointerId);
    if (event.type === 'pointercancel') interrupt();
    drop(event);
  };
  addEventListener('pointerup', finish);
  addEventListener('pointercancel', finish);
  // Only the drag's own click. Keyboard and assistive clicks have zero detail.
  row.addEventListener('click', event => {
    if (!release || event.detail === 0 || performance.now() >= release.until) return;
    if (event.pointerId != null && event.pointerId !== release.id) return;
    clearRelease();
    event.preventDefault();
  }, true);
  row.addEventListener('dragstart', event => event.preventDefault());

  mark();
  const heights = new ResizeObserver(fit);
  for (const card of list) heights.observe(card, {box: 'border-box'});
  return {ids, place};
}
