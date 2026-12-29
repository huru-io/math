// Six dots, fifteen rods, two red triangles.
//
// The colouring is drawn on a table first. Then it is lifted into space, where the two red
// triangles pass through one another like links of a chain. Every spatial embedding of the
// complete graph on six vertices contains two disjoint cycles with odd linking number
// (Conway and Gordon, Sachs). Here the two red triangles illustrate a link.
import {
  BufferAttribute, DoubleSide, Euler, InstancedBufferAttribute, InstancedBufferGeometry, LatheGeometry, Mesh,
  PlaneGeometry, Points, Quaternion, ShaderMaterial, Vector2, Vector3, Vector4,
} from 'three';
import {clamp, ease, mix, ramp} from '../tools.js';
import colourings from './triangles.json';
import * as glsl from './triangles.glsl.js';
import {sparkFragment} from './queens.glsl.js';

const TURN = Math.PI * 2;
const ROUND = 3, TILE = 1;            // the circle of six dots, on corners of the tiles
const BALL = .25;
const RING = 2.45, APART = .95, BEND = .25;   // linked triangles whose rods never touch while they turn
const FLIGHT = .75, PACE = .42, DRAWN = .75;

const poses = {
  table: new Quaternion().setFromEuler(new Euler(-1.02, 0, .30, 'XYZ')),
  links: new Quaternion().setFromEuler(new Euler(.80, -.28, .62, 'XYZ')),
};

const cast = 3.1, set = cast + 15 * PACE + DRAWN;
const rise = set + 5.2, linked = rise + 4.5, fold = linked + 24, flat = fold + 4.5, melt = flat + 1.2, end = melt + 2.6;
const acts = colourings.map(({edges}) => {
  const colour = new Map(edges.map(([a, b, c]) => [a * 6 + b, c]).concat(edges.map(([a, b, c]) => [b * 6 + a, c])));
  const groups = [];
  for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) for (let c = b + 1; c < 6; c++)
    if (colour.get(a * 6 + b) === colour.get(b * 6 + c) && colour.get(b * 6 + c) === colour.get(a * 6 + c)) groups.push([a, b, c]);
  return {edges, groups, end};
});
const first = linked + 5.2;           // the first triangle alight; the still drawing shows this moment
const total = acts.length * end;

export default function triangles({coarse, shared}) {
  const nodes = [...Array(6)].map(() => new Vector3());
  const uniforms = {
    uNode: {value: nodes}, uBend: {value: BEND}, uTime: {value: 0}, uAlpha: {value: 1}, uHalo: {value: 0},
    uSpread: {value: 0}, uTile: {value: TILE}, uRound: {value: ROUND},
    uRod: {value: [...Array(15)].map(() => new Vector4())}, uGlow: {value: [...Array(15)].map(() => new Vector4())},
    uBall: {value: [...Array(6)].map(() => new Vector4())}, ...shared,
  };
  const live = (count, size) => new InstancedBufferAttribute(new Float32Array(count * size), size);
  const ends = live(15, 4), look = live(15, 4), seat = live(6, 4), axis = live(6, 3), glow = live(6, 3);
  const corner = live(2, 3), pane = live(2, 2);

  // A strip of `across` by `along`, in the plain coordinates the shaders expect.
  function strip(across, along, place) {
    const at = [], index = [];
    for (let i = 0; i <= along; i++) for (let j = 0; j <= across; j++) at.push(i / along, place(j / across), 0);
    for (let i = 0; i < along; i++) for (let j = 0; j < across; j++) {
      const a = i * (across + 1) + j, b = a + across + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const shape = new InstancedBufferGeometry();
    shape.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
    shape.setIndex(index);
    shape.setAttribute('aEnds', ends); shape.setAttribute('aLook', look);
    shape.instanceCount = 15;
    return shape;
  }
  const along = coarse ? 36 : 56;
  const rods = new Mesh(strip(coarse ? 10 : 16, along, x => x * TURN), new ShaderMaterial({
    uniforms, vertexShader: glsl.rodVertex, fragmentShader: glsl.rodFragment, side: DoubleSide,
  }));
  const see = {transparent: true, premultipliedAlpha: true, depthWrite: false, side: DoubleSide};
  const halo = new Mesh(strip(1, along, x => x * 2 - 1), new ShaderMaterial({
    uniforms: {...uniforms, uHalo: {value: 7}}, vertexShader: glsl.rodVertex, fragmentShader: glsl.haloFragment, ...see,
  }));

  const outline = [];
  for (let i = 0; i <= 30; i++) {     // a ball with a groove around its equator
    const a = (i / 30 - .5) * Math.PI, groove = Math.abs(Math.sin(a)) < .12 ? .93 : 1;
    outline.push(new Vector2(Math.cos(a) * groove, Math.sin(a)));
  }
  const lathe = new LatheGeometry(outline, coarse ? 24 : 36), balls = new InstancedBufferGeometry();
  balls.index = lathe.index;
  balls.setAttribute('position', lathe.attributes.position);
  balls.setAttribute('normal', lathe.attributes.normal);
  for (const [name, data] of [['aSeat', seat], ['aAxis', axis], ['aGlow', glow]]) balls.setAttribute(name, data);
  balls.instanceCount = 6;
  const dots = new Mesh(balls, new ShaderMaterial({uniforms, vertexShader: glsl.dotVertex, fragmentShader: glsl.dotFragment}));

  const fine = 24, bary = [], faces = [], row = i => i * (2 * fine + 3 - i) / 2;
  for (let i = 0; i <= fine; i++) for (let j = 0; j <= fine - i; j++) {
    bary.push(i / fine, j / fine, (fine - i - j) / fine);
    if (i + j < fine) faces.push(row(i) + j, row(i + 1) + j, row(i) + j + 1);
    if (i + j < fine - 1) faces.push(row(i + 1) + j, row(i + 1) + j + 1, row(i) + j + 1);
  }
  const sheet = new InstancedBufferGeometry();
  sheet.setAttribute('position', new BufferAttribute(new Float32Array(bary), 3));
  sheet.setIndex(faces);
  sheet.setAttribute('aCorner', corner); sheet.setAttribute('aPane', pane);
  sheet.instanceCount = 2;
  const panes = new Mesh(sheet, new ShaderMaterial({uniforms, vertexShader: glsl.paneVertex, fragmentShader: glsl.paneFragment, ...see}));

  const table = new Mesh(new PlaneGeometry(18, 18), new ShaderMaterial({
    uniforms, vertexShader: glsl.floorVertex, fragmentShader: glsl.floorFragment,
  }));

  const flung = new InstancedBufferGeometry(), seeds = [];
  for (let i = 0; i < 26; i++) seeds.push(i * 2.399963, .5 + (i * .618 % 1) * 1.5, i * .7549 % 1);
  flung.setAttribute('position', new BufferAttribute(new Float32Array(seeds), 3));
  flung.setAttribute('aSeat', seat); flung.setAttribute('aGlow', glow);
  flung.instanceCount = 6;
  const sparks = new Points(flung, new ShaderMaterial({
    uniforms, vertexShader: glsl.sparkVertex, fragmentShader: sparkFragment,
    transparent: true, premultipliedAlpha: true, depthWrite: false,
  }));

  const parts = [table, rods, dots, panes, halo, sparks];
  parts.forEach((part, i) => { part.renderOrder = i; });
  const spot = new Vector3(), up = new Vector3();

  function update({time, lean, tall, middle}) {
    const t = ((time % total) + total) % total, act = acts[Math.floor(t / end)], s = t % end;
    const {edges, groups} = act, u = uniforms;
    const lifted = ease(ramp(s, rise, linked)) - ease(ramp(s, fold, flat));
    const home = i => groups[0].includes(i) ? 0 : 1;
    const gone = ramp(s, melt + .9, end - .3);
    u.uTime.value = time;
    u.uBend.value = mix(.13, BEND, lifted);
    u.uAlpha.value = 1;
    u.uSpread.value = 8.4 * ease(ramp(s, 0, 2)) * (1 - ease(ramp(s, rise - .6, rise + 2.4)))
      + 8.4 * ease(ramp(s, fold + 1.6, flat)) * (1 - ease(ramp(s, melt + .8, end)));

    // The two triangles light up in turn: once when both are drawn, then all the while they are linked.
    const swell = age => age < 0 ? 0 : ease(ramp(age, 0, 1.5)) * (1 - ease(ramp(age, 2.6, 4.6)));
    const beat = (s - linked + 1.2) % 8;
    const lit = [0, 1].map(k => Math.max(
      swell(s - set - .1 - k * 1.5) * .9,
      s > linked - 1.2 && s < fold - 1.5 ? swell(beat - k * 4 > -.001 ? beat - k * 4 : beat - k * 4 + 8) : 0));
    const spin = TURN * ease(ramp(s, linked - 1.5, fold + 1.5));

    for (let i = 0; i < 6; i++) {
      const lands = .9 + i * .24 + FLIGHT, age = s - lands, fall = clamp(-age / FLIGHT), here = age > -FLIGHT ? 1 : 0;
      const a = TURN * (i + .5) / 6 + Math.PI / 2 - TURN / 12, k = home(i), at = groups[k].indexOf(i);
      const angle = spin + TURN * at / 3;
      const flatly = [Math.cos(a) * ROUND, Math.sin(a) * ROUND, BALL + fall * fall * 3.4];
      const x = RING * Math.cos(angle), y = RING * Math.sin(angle);
      const free = k ? [APART + x, 0, y] : [-APART + x, y, 0];
      nodes[i].fromArray(flatly).lerp(spot.fromArray(free), lifted);
      nodes[i].z += Math.sin(Math.PI * lifted) * 1.1;
      const melted = ease(ramp(s, melt + i * .1, melt + 1.1 + i * .1));
      const heat = here * Math.max(age < 0 ? 1 : Math.exp(-age * .75), melted * (1 - ramp(s, melt + 1.3, melt + 2.1)));
      const pop = 1 - .1 * Math.exp(-Math.max(age, 0) * 9) * (age > 0 ? 1 : 0);
      seat.setXYZW(i, nodes[i].x, nodes[i].y, nodes[i].z - melted * .3, BALL * here * ease(ramp(1 - fall, 0, .5)) * (1 - melted) * pop);
      up.set(0, k ? lifted : 0, k ? 1 - lifted : 1).normalize();
      axis.setXYZ(i, up.x, up.y, up.z);
      glow.setXYZ(i, heat, lit[k], age);
      u.uBall.value[i].set(nodes[i].x, nodes[i].y, nodes[i].z - BALL + (here ? 0 : 9), heat * (1 - lifted));
    }
    edges.forEach(([a, b, colour], i) => {
      const from = cast + i * PACE, drawn = ease(ramp(s, from, from + DRAWN)), age = s - from - DRAWN * .7;
      const red = colour === 'red' ? 1 : 0, wide = Math.min(Math.abs(a - b), 6 - Math.abs(a - b));
      const melted = ease(ramp(s, melt - .3 + i * .05, melt + .7 + i * .05));
      const heat = age < 0 ? .9 : Math.max(.9 * Math.exp(-age * .9), melted);
      const light = red ? .16 + .84 * lit[home(a)] : .10 + .25 * lifted * (1 - Math.max(...lit));
      // On the table the rods pass over one another at different heights.
      const over = red ? 0 : [0, .22, (Math.abs(a - b) === 2 ? Math.min(a, b) : Math.max(a, b)) % 2 ? .72 : .3, 1.15 + .3 * Math.min(a, b)][wide];
      ends.setXYZW(i, a, b, red, over * (1 - lifted));
      look.setXYZW(i, drawn, heat, light, 1 - melted);
      u.uRod.value[i].set(nodes[a].x, nodes[a].y, nodes[b].x, nodes[b].y);
      u.uGlow.value[i].set(drawn * (1 - melted) * (1 - ramp(lifted, 0, .35)), heat, light, red);
    });
    groups.forEach((group, k) => {
      corner.setXYZ(k, ...group);
      const whole = ramp(s, set, set + .8) * (1 - ramp(s, melt - .6, melt));
      pane.setXY(k, lit[k], whole * mix(lit[k], 1, lifted));
    });
    for (const data of [ends, look, seat, axis, glow, corner, pane]) data.needsUpdate = true;
    table.visible = u.uSpread.value > .01;

    const q = poses.table.clone().slerp(poses.links, lifted), slow = Math.sin((s - linked) * .13) * lifted;
    q.multiply(new Quaternion().setFromEuler(new Euler(slow * .22, slow * -.30, 0)));
    const x = mix(middle * .12, tall ? 0 : .12, lifted), y = mix(tall ? -.35 : -.9, 0, lifted), z = mix(-1.6, tall ? -1.5 : -2.4, lifted);
    for (const part of parts) {
      part.quaternion.copy(lean).multiply(part === table ? poses.table : q);
      part.position.set(x, y, z);
      if (part === table) part.position.y -= lifted * 2.5;
    }
  }
  return {parts, first, total, acts, update, dispose() { lathe.dispose(); }};
}
