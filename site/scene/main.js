// The living board: toroidal queens, cast one at a time.
import {
  BufferAttribute, Camera, DataTexture, DoubleSide, FloatType, InstancedBufferAttribute,
  InstancedBufferGeometry, LatheGeometry, Mesh, NearestFilter, PlaneGeometry, Points, Quaternion,
  RGBAFormat, Scene, ShaderMaterial, Vector2, WebGLRenderer, Euler, Color,
} from 'three';
import placements from './placements.json';
import * as glsl from './shaders.js';

const MAX = 32;                       // width of the line texture
const FOCAL = 11 / 3.5, DISTANCE = 11; // shared with scripts/still.py
const SIDE = 15;
const LAND = .5, FLIGHT = .75;        // seconds between landings, seconds of fall

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ramp = (t, a, b) => clamp((t - a) / (b - a));
const ease = x => x * x * x * (x * (6 * x - 15) + 10);
const mix = (a, b, x) => a + (b - a) * x;

const poses = {
  small: new Quaternion().setFromEuler(new Euler(-1.06, 0, .36, 'XYZ')),
  torus: new Quaternion().setFromEuler(new Euler(.88, 0, -.30, 'ZXY')),
  board: new Quaternion().setFromEuler(new Euler(-1.20, 0, .42, 'XYZ')),
};

// One act: rule the board with a few queens given, cast the rest into place,
// close the board into a torus if the placement allows it, open it, melt.
function plan({rows, given, torus: closes}) {
  const n = rows.length, pace = closes ? LAND : LAND * 1.7;
  const cast = 1.6, set = cast + (n - given) * pace + FLIGHT;
  if (!closes) return {n, pace, cast, set, flat: set + 3.4, end: set + 6.2};
  const close = set + 1.6, torus = close + 6, open = torus + 17, flat = open + 5.5;
  return {n, pace, cast, set, close, torus, open, flat, end: flat + 3};
}
const acts = placements.map(act => ({...act, closes: act.torus, ...plan(act)}));
// Open on the closed torus, just before it unrolls. The still drawing shows this moment.
const first = acts[0].open - 1.3;
const total = acts.reduce((sum, act) => sum + act.end, 0);

function start(canvas, box, button) {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  const coarse = matchMedia('(pointer: coarse)').matches;
  const context = canvas.getContext('webgl2', {alpha: true, antialias: true, depth: true, powerPreference: 'low-power'});
  if (!context) return; // the drawn torus stays
  const renderer = new WebGLRenderer({canvas, context});
  const scene = new Scene(), camera = new Camera();
  camera.position.z = DISTANCE;
  camera.updateMatrixWorld();

  const lines = new Float32Array(MAX * 5 * 4);
  const texture = new DataTexture(lines, MAX, 5, RGBAFormat, FloatType);
  texture.minFilter = texture.magFilter = NearestFilter;
  const uniforms = {
    uCurl: {value: 1}, uRing: {value: 1}, uSide: {value: SIDE}, uTilt: {value: 0},
    uFlow: {value: new Vector2()}, uN: {value: 17}, uWrap: {value: 17}, uRule: {value: 1}, uClosed: {value: 1},
    uAlpha: {value: 1}, uPulse: {value: 0}, uDark: {value: 1}, uFar: {value: 0}, uFresh: {value: 0}, uScale: {value: 40}, uLines: {value: texture},
    uSignal: {value: new Color()},
  };
  const grid = coarse ? 120 : 180;
  const board = new Mesh(new PlaneGeometry(1, 1, grid, grid), new ShaderMaterial({
    uniforms, vertexShader: glsl.boardVertex, fragmentShader: glsl.boardFragment, side: DoubleSide,
  }));
  const profile = [[0, 0], [.33, 0], [.34, .05], [.29, .10], [.27, .15], [.19, .22], [.135, .36], [.115, .52],
    [.13, .60], [.20, .63], [.20, .67], [.14, .70], [.17, .80], [.235, .93], [.21, .95], [.13, .90],
    [.06, .93], [.075, .98], [.06, 1.03], [0, 1.055]].map(([x, y]) => new Vector2(x, y));
  const lathe = new LatheGeometry(profile, coarse ? 21 : 28);
  const cast = new InstancedBufferGeometry();
  cast.index = lathe.index;
  cast.setAttribute('position', lathe.attributes.position);
  cast.setAttribute('normal', lathe.attributes.normal);
  const seat = new InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  const grow = new InstancedBufferAttribute(new Float32Array(MAX * 2), 2);
  cast.setAttribute('aSeat', seat);
  cast.setAttribute('aGrow', grow);
  const queens = new Mesh(cast, new ShaderMaterial({
    uniforms, vertexShader: glsl.queenVertex, fragmentShader: glsl.queenFragment,
  }));
  const flung = new InstancedBufferGeometry(), seeds = [];
  for (let i = 0; i < 26; i++) seeds.push(i * 2.399963, .5 + (i * .618 % 1) * 1.5, i * .7549 % 1);
  flung.setAttribute('position', new BufferAttribute(new Float32Array(seeds), 3));
  flung.setAttribute('aSeat', seat);
  flung.setAttribute('aGrow', grow);
  const sparks = new Points(flung, new ShaderMaterial({
    uniforms, vertexShader: glsl.sparkVertex, fragmentShader: glsl.sparkFragment,
    transparent: true, premultipliedAlpha: true, depthWrite: false,
  }));
  const parts = [board, queens, sparks];
  for (const mesh of parts) { mesh.frustumCulled = false; scene.add(mesh); }

  let clock = first, width = 0, height = 0, raf = 0, last = 0, onscreen = true, paused = false, lost = false;
  let ratio = Math.min(devicePixelRatio || 1, 2), slow = [];
  const pointer = new Vector2(), aim = new Vector2();
  let scroll = 0, sway = 0, middle = 0, tall = false;

  function paint() {
    uniforms.uDark.value = scheme.matches ? 1 : 0;
    if (scheme.matches) uniforms.uSignal.value.setRGB(.19, .76, .55);
    else uniforms.uSignal.value.setRGB(0, .147, .093);
  }

  function layout() {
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
    tall = width < 740;
    middle = -x * width / b.width / FOCAL * DISTANCE;
    uniforms.uScale.value = height * ratio * .75;
    const near = 1, far = 60;
    camera.projectionMatrix.set(
      FOCAL * b.width / width, 0, -x, 0,
      0, FOCAL * b.height / height, -y, 0,
      0, 0, (far + near) / (near - far), 2 * far * near / (near - far),
      0, 0, -1, 0);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  function pose(time) {
    let t = ((time % total) + total) % total, k = 0;
    while (t >= acts[k].end) t -= acts[k++].end;
    const act = acts[k], {n, rows, given, closes} = act;
    const shut = !closes ? 0 : ramp(t, act.close, act.torus) - ramp(t, act.open, act.flat);
    const curl = ease(ramp(shut, 0, .72)), ring = ease(ramp(shut, .22, 1)), turned = ease(shut);
    const spin = closes ? ramp(t, act.torus, act.open) : 0, wave = Math.sin(Math.PI * spin) ** 2;
    const u = uniforms;
    u.uCurl.value = curl; u.uRing.value = ring; u.uN.value = n;
    u.uWrap.value = closes ? n : MAX; // the plain board's diagonals do not wrap
    u.uSide.value = closes ? SIDE : 8.4;
    // Both angles advance together: a rotation of the 3-sphere along its great circles.
    u.uFlow.value.setScalar(ease(spin) % 1);
    u.uTilt.value = .20 * wave * Math.sin(spin * Math.PI * 2);
    u.uClosed.value = ease(ramp(shut, .8, 1));
    u.uRule.value = ease(ramp(t, 0, 1)) * (1 - ease(ramp(t, act.end - .8, act.end)));
    u.uAlpha.value = ease(ramp(t, 0, .9)) * (1 - ease(ramp(t, act.end - .8, act.end)));
    const chord = t - act.set;
    u.uPulse.value = chord > 0 ? .9 * Math.exp(-chord * 1.1) * ramp(chord, 0, .25) : 0;
    lines.fill(0);
    for (let i = 0; i < n; i++) {
      const c = (i * 5 + 2) % n, r = rows[c];
      const lands = i < given ? -30 : act.cast + (i - given) * act.pace + FLIGHT, age = t - lands;
      const there = i < given ? ease(ramp(t, .1, 1.1)) : 1;
      const melt = ease(ramp(t, act.flat + .1 + i / n * .9, act.flat + 1.2 + i / n * .9));
      const fall = clamp(-age / FLIGHT), here = age > -FLIGHT ? 1 : 0;
      const heat = here * Math.max(age < 0 ? 1 : Math.exp(-age * .75), melt * (1 - ramp(t, act.flat + 1.3 + i / n * .9, act.flat + 2.2 + i / n * .5)));
      seat.setXYZW(i, c, r, fall * fall * 3 - melt * .25, heat);
      grow.setXY(i, here * there * ease(ramp(1 - fall, 0, .5)) * (1 - melt) * (1 + .1 * Math.exp(-Math.max(age, 0) * 9) * (age > 0 ? -1 : 0)), age);
      const front = age > 0 ? age * (closes ? 13 : 8) : 0;
      const gone = there * (1 - ramp(t, act.flat - .8, act.flat + .4));
      const rest = closes ? mix(.03, 0, curl) : .13, glow = 1.25 * Math.exp(-Math.max(age, 0) * 1.05);
      const straight = (glow + rest) * gone;
      // On the torus one queen after another shows its two circles.
      const beat = ((t - act.torus) / 2.4 - (i * 7 % n) + n * 40) % n;
      const solo = turned * Math.exp(-((beat - 1) ** 2) * 1.6) * ramp(shut, .9, 1);
      const slant = (glow + mix(closes ? .04 : .16, .11, turned) + solo * 1.05) * gone;
      const put = (row, line, w) => {
        const m = row < 2 || closes ? n : MAX;
        lines.set([c, r, front, w], (row * MAX + ((line % m) + m) % m) * 4);
      };
      if (age > 0) {
        put(0, c, straight); put(1, r, straight);
        put(2, c - r, slant); put(3, c + r + 1, slant);
      } else { put(0, c, 0); put(1, r, 0); }
      lines.set([heat * (age > 0 ? 1 : 0), age > 0 ? 1 - melt : 0, 0, 0], (4 * MAX + c) * 4);
    }
    u.uFar.value = !closes ? 0 : 1 - ease(ramp(shut, 0, .5));
    u.uFresh.value = 1 - turned;
    cast.instanceCount = flung.instanceCount = n;
    texture.needsUpdate = seat.needsUpdate = grow.needsUpdate = true;

    const swing = tall ? 0 : Math.sin(Math.PI * turned); // pass beside the words, not behind them
    const q = (closes ? poses.board : poses.small).clone().slerp(poses.torus, turned);
    const lean = new Quaternion().setFromEuler(new Euler(
      pointer.y * .10 + scroll * .55 + Math.sin(sway * .23) * .035,
      pointer.x * .16 + Math.sin(sway * .17) * .06, 0));
    for (const mesh of parts) {
      mesh.quaternion.copy(lean).multiply(q);
      mesh.position.set(mix(middle * (closes ? .8 : .12), 0, turned) + swing * 2.6, -swing * 1.1 + mix((closes ? -2.1 : -1.55) + (tall ? .9 : 0), 0, turned), mix(closes ? -1.5 : -2.2, 0, turned));
    }
  }

  function draw() {
    if (lost) return;
    layout(); pose(clock);
    renderer.render(scene, camera);
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = last ? now - last : 16;
    last = now;
    const step = Math.min(dt, 50) / 1000;
    clock += step; sway += step;
    const k = 1 - Math.exp(-step * 3.5);
    pointer.lerp(aim, k);
    scroll += (clamp(scrollY / innerHeight) - scroll) * k * 2;
    draw();
    // Give up resolution before giving up smoothness.
    slow.push(dt);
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
    if (still.matches) { clock = first; sway = 0; scroll = 0; pointer.set(0, 0); }
    if (!run) draw();
  }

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
    for (const mesh of parts) { mesh.geometry.dispose(); mesh.material.dispose(); }
    lathe.dispose(); texture.dispose(); renderer.dispose();
  }
  canvas.addEventListener('webglcontextlost', dispose, {once: true});

  paint(); sync();
  document.documentElement.classList.add('live');
  if (DEBUG) window.__scene = {
    seek(t) { paused = true; clock = t; sync(); }, acts, renderer, play() { paused = false; sync(); },
    clock: () => clock, ratio: () => ratio,
  };
}

// The words come first: wait for the page to load and paint, then for a quiet moment.
function begin() {
  const canvas = document.querySelector('.scene');
  const box = document.querySelector('.still'), button = document.querySelector('.motion');
  if (!canvas || !box || !button) return;
  try { start(canvas, box, button); } catch { /* The drawn torus stays. */ }
}
const quiet = window.requestIdleCallback || (run => setTimeout(run, 60));
const painted = () => requestAnimationFrame(() => requestAnimationFrame(() => quiet(begin, {timeout: 1200})));
if (document.readyState === 'complete') painted(); else addEventListener('load', painted, {once: true});
