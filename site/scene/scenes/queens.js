// The living board: toroidal queens, cast one at a time.
import {
  BufferAttribute, DataTexture, DoubleSide, Euler, FloatType, InstancedBufferAttribute, InstancedBufferGeometry,
  LatheGeometry, Mesh, NearestFilter, PlaneGeometry, Points, Quaternion, RGBAFormat, ShaderMaterial, Vector2,
} from 'three';
import {clamp, ease, mix, ramp} from '../tools.js';
import placements from './queens.json';
import * as glsl from './queens.glsl.js';

const MAX = 32;                       // width of the line texture
const SIDE = 15;
const LAND = .5, FLIGHT = .75;        // seconds between landings, seconds of fall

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

export default function queens({coarse, shared}) {
  const lines = new Float32Array(MAX * 5 * 4);
  const texture = new DataTexture(lines, MAX, 5, RGBAFormat, FloatType);
  texture.minFilter = texture.magFilter = NearestFilter;
  const uniforms = {
    uCurl: {value: 1}, uRing: {value: 1}, uSide: {value: SIDE}, uTilt: {value: 0},
    uFlow: {value: new Vector2()}, uN: {value: 17}, uWrap: {value: 17}, uRule: {value: 1}, uClosed: {value: 1},
    uAlpha: {value: 1}, uPulse: {value: 0}, uFar: {value: 0}, uFresh: {value: 0}, uLines: {value: texture},
    ...shared,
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

  function update({time, lean, tall, middle}) {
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
    for (const mesh of parts) {
      mesh.quaternion.copy(lean).multiply(q);
      mesh.position.set(mix(middle * (closes ? .8 : .12), 0, turned) + swing * 2.6, -swing * 1.1 + mix((closes ? -2.1 : -1.55) + (tall ? .9 : 0), 0, turned), mix(closes ? -1.5 : -2.2, 0, turned));
    }
  }
  return {parts, first, total, acts, update, dispose() { lathe.dispose(); texture.dispose(); }};
}
