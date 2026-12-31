// The stage behind the introduction: one scene per workshop, chosen by the card on screen.
import {
  BufferAttribute, BufferGeometry, Camera, Color, CustomBlending, AlwaysDepth, DstAlphaFactor, Euler, Mesh,
  OneMinusSrcAlphaFactor, Quaternion, Scene, ShaderMaterial, Vector2, WebGLRenderer,
} from 'three';
import scenes from 'scenes';
import {cards} from './cards.js';
import {copies} from './copies.js';
import plain from './plain.js';
import {puzzle} from './puzzle.js';
import {pairs} from './pairs.js';
import {sixth} from './sixth.js';
import {runaway} from './runaway.js';
import {squares} from './squares.js';
import {clamp, ease} from './tools.js';
import * as front from './front.js';

const FOCAL = 11 / 3.5, DISTANCE = 11; // shared with scripts/still.py

function start(canvas, box, button, picker) {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  const coarse = matchMedia('(pointer: coarse)').matches;
  const context = canvas.getContext('webgl2', {alpha: true, antialias: true, depth: true, powerPreference: 'low-power'});
  if (!context) return; // the drawing stays
  const renderer = new WebGLRenderer({canvas, context});
  renderer.autoClear = false;
  const camera = new Camera();
  camera.position.z = DISTANCE;
  camera.updateMatrixWorld();

  // What every scene shares. A scene spreads these into its own uniforms.
  const shared = {uDark: {value: 1}, uScale: {value: 40}, uSignal: {value: new Color()}};
  const ids = picker.ids.length ? picker.ids : [''];
  const shows = [];
  function show(i) {
    if (shows[i]) return shows[i];
    const make = Object.hasOwn(scenes, ids[i]) ? scenes[ids[i]] : plain;
    const made = make({coarse, shared}), stage = new Scene();
    for (const part of made.parts) { part.frustumCulled = false; stage.add(part); }
    return shows[i] = {...made, stage, clock: made.first};
  }

  // Between two cards a molten front crosses the stage and recasts one scene as the other.
  // The mask closes the depth buffer where the other scene belongs, so scenes know nothing of it.
  const cover = new BufferGeometry();
  cover.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const sweep = {uEdge: {value: 0}, uSide: {value: 1}, uAspect: {value: 1}, uTime: {value: 0}, uDark: shared.uDark};
  const mask = new Mesh(cover, new ShaderMaterial({
    uniforms: sweep, vertexShader: front.vertex, fragmentShader: front.mask, colorWrite: false, depthFunc: AlwaysDepth,
  }));
  const seam = new Mesh(cover, new ShaderMaterial({
    uniforms: sweep, vertexShader: front.vertex, fragmentShader: front.seam, depthTest: false, depthWrite: false, transparent: true,
    blending: CustomBlending, blendSrc: DstAlphaFactor, blendDst: OneMinusSrcAlphaFactor, premultipliedAlpha: true,
  }));
  const veil = new Scene(), trim = new Scene();
  mask.frustumCulled = seam.frustumCulled = false;
  veil.add(mask); trim.add(seam);

  let at = picker.place(), width = 0, height = 0, raf = 0, last = 0, onscreen = true, paused = false, lost = false;
  let ratio = Math.min(devicePixelRatio || 1, 2), slow = [];
  const pointer = new Vector2(), aim = new Vector2(), lean = new Quaternion();
  let scroll = 0, sway = 0, middle = 0, centre = .5, tall = false;

  function paint() {
    shared.uDark.value = scheme.matches ? 1 : 0;
    if (scheme.matches) shared.uSignal.value.setRGB(.19, .76, .55);
    else shared.uSignal.value.setRGB(0, .147, .093);
  }

  function layout(shift) {
    const area = canvas.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (!area.width || !area.height) return;
    if (area.width !== width || area.height !== height) {
      ({width, height} = area);
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
    }
    // A square camera looks at the box; the canvas shows what lies around it.
    const x = (b.left - area.left + b.width / 2) / width * 2 - 1;
    const y = 1 - (b.top - area.top + b.height / 2) / height * 2;
    centre = x / 2 + .5;
    tall = width < 740;
    middle = -x * width / b.width / FOCAL * DISTANCE;
    shared.uScale.value = height * ratio * .75;
    sweep.uAspect.value = width / height;
    const near = 1, far = 60;
    camera.projectionMatrix.set(
      FOCAL * b.width / width, 0, -x - shift * b.width / width, 0,
      0, FOCAL * b.height / height, -y, 0,
      0, 0, (far + near) / (near - far), 2 * far * near / (near - far),
      0, 0, -1, 0);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  function render(item, shift) {
    layout(shift);
    item.update({time: item.clock, lean, tall, middle});
    renderer.render(item.stage, camera);
  }

  function draw() {
    if (lost) return;
    layout(0);
    lean.setFromEuler(new Euler(
      pointer.y * .10 + scroll * .55 + Math.sin(sway * .23) * .035,
      pointer.x * .16 + Math.sin(sway * .17) * .06, 0));
    renderer.clear();
    const i = Math.floor(at), part = at - i;
    if (!part) return render(show(i), 0);
    const leaving = show(i), coming = show(i + 1), slid = ease(part);
    // The seam enters from the right, crosses the middle of the drawing halfway and leaves on the left.
    const from = width / height + .5, half = centre * width / height, to = -.5;
    sweep.uEdge.value = from * (1 - part) * (1 - 2 * part) + half * 4 * part * (1 - part) + to * part * (2 * part - 1);
    sweep.uTime.value = sway;
    sweep.uSide.value = 1;
    renderer.render(veil, camera);
    render(leaving, -slid * .34);
    renderer.clearDepth();
    sweep.uSide.value = -1;
    renderer.render(veil, camera);
    render(coming, (1 - slid) * .34);
    renderer.render(trim, camera);
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = last ? now - last : 16;
    last = now;
    const step = Math.min(dt, 50) / 1000, goal = picker.place(), k = 1 - Math.exp(-step * 3.5);
    sway += step;
    // The scene follows the card a little behind, never faster than the eye can follow.
    at += clamp((goal - at) * (1 - Math.exp(-step * 3.2)), -step * .95, step * .95);
    if (Math.abs(goal - at) < .003) at = goal;
    for (const i of new Set([Math.floor(at), Math.ceil(at)])) show(i).clock += step;
    pointer.lerp(aim, k);
    scroll += (clamp(scrollY / innerHeight) - scroll) * k * 2;
    draw();
    // Give up resolution before giving up smoothness.
    if (at % 1) slow = []; else slow.push(dt);
    if (slow.length === 90) {
      const typical = slow.sort((a, b) => a - b)[60];
      slow = [];
      if (typical > 21 && ratio > .8) { ratio = Math.max(.75, ratio * .8); width = 0; }
    }
  }

  function sync() {
    const run = !still.matches && !paused && onscreen && !document.hidden && !lost;
    if (run && !raf) { last = 0; slow = []; raf = requestAnimationFrame(frame); }
    if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
    button.hidden = still.matches || lost;
    button.dataset.paused = paused;
    button.lastElementChild.textContent = paused ? 'Play motion' : 'Pause motion';
    if (still.matches) {
      for (const item of shows) if (item) item.clock = item.first;
      sway = 0; scroll = 0; pointer.set(0, 0);
    }
    if (!run) { at = Math.round(picker.place()); draw(); } // without motion the scenes simply change places
  }
  function moved() { if (!raf && Math.round(picker.place()) !== at) sync(); }

  const stop = new AbortController(), on = {signal: stop.signal, passive: true};
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'touch') aim.set(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1);
  }, on);
  document.addEventListener('visibilitychange', sync, on);
  still.addEventListener('change', sync, on);
  scheme.addEventListener('change', () => { paint(); if (!raf) draw(); }, on);
  button.addEventListener('click', () => { paused = !paused; sync(); }, on);
  const seen = new IntersectionObserver(([entry]) => { onscreen = entry.isIntersecting; sync(); });
  const sized = new ResizeObserver(() => { if (!raf) draw(); });
  seen.observe(canvas); sized.observe(canvas);

  function dispose() {
    lost = true;
    sync(); stop.abort(); seen.disconnect(); sized.disconnect();
    document.documentElement.classList.remove('live');
    for (const item of shows) if (item) {
      for (const mesh of item.parts) { mesh.geometry.dispose(); mesh.material.dispose(); }
      item.dispose?.();
    }
    cover.dispose(); mask.material.dispose(); seam.material.dispose(); renderer.dispose();
  }
  canvas.addEventListener('webglcontextlost', dispose, {once: true});

  paint(); sync();
  document.documentElement.classList.add('live');
  // The first scene is up. Prepare the one beside it in a quiet moment, so the first swipe does not stutter.
  if (ids.length > 1) quiet(() => {
    if (lost) return;
    const beside = show(at < 1 ? 1 : 0);
    for (const stage of [beside.stage, veil, trim]) renderer.compileAsync(stage, camera).catch(() => {});
  }, {timeout: 4000});
  if (DEBUG) window.__scene = {
    seek(t, i = Math.round(at)) { paused = true; sync(); at = i; for (const k of [Math.floor(i), Math.ceil(i)]) show(k).clock = t ?? show(k).first; draw(); },
    acts: i => show(i ?? Math.round(at)).acts, total: i => show(i ?? Math.round(at)).total,
    renderer, play() { paused = false; sync(); }, clock: () => show(Math.round(at)).clock, ratio: () => ratio, at: () => at,
  };
  return moved;
}

const quiet = (run, options) => window.requestIdleCallback ? requestIdleCallback(run, options) : setTimeout(run, 60);
puzzle();
pairs();
sixth();
squares();
copies();
const missing = document.querySelector('.runaway');
if (missing) {
  const data = document.querySelector('#try-queens template.data');
  if (data) runaway(missing, JSON.parse(data.content.textContent).finished_boards_as_columns_by_row);
}
const hero = document.querySelector('.hero');
if (hero) {
  let follow = () => {};
  const picker = cards(hero, () => follow());
  // The words come first: wait for the page to load and paint, then for a quiet moment.
  const begin = () => {
    try {
      follow = start(hero.querySelector('.scene'), hero.querySelector('.still'), hero.querySelector('.motion'), picker) || follow;
    } catch { /* The drawing stays. */ }
  };
  const painted = () => requestAnimationFrame(() => requestAnimationFrame(() => quiet(begin, {timeout: 1200})));
  if (document.readyState === 'complete') painted(); else addEventListener('load', painted, {once: true});
}
