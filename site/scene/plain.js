// For a workshop without a scene of its own: a slow lattice of steel beads on a torus.
import {
  Euler, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Quaternion, ShaderMaterial, SphereGeometry,
} from 'three';
import {light} from './light.js';

const RINGS = 20, BEADS = 20, TURN = Math.PI * 2;
const vertex = /* glsl */`
uniform float uTime;
attribute vec2 aPlace;
varying vec3 vN, vP;
varying float vWarm;
void main() {
  // Turning both angles of a flat torus together moves every bead along a circle.
  vec2 a = aPlace + uTime * .035;
  float r = 1.41421356 - cos(a.y);
  vec3 p = vec3(cos(a.x), sin(a.x), 0.) / r + vec3(0., 0., sin(a.y) / r);
  vWarm = pow(.5 + .5 * sin(aPlace.x * 3. - aPlace.y * 2. + uTime * .5), 12.);
  vN = mat3(modelViewMatrix) * normal;
  vec4 view = modelViewMatrix * vec4(p * 1.05 + position * (.045 + .025 / r) * (1. + .25 * vWarm), 1.);
  vP = view.xyz;
  gl_Position = projectionMatrix * view;
}`;
const fragment = /* glsl */`
${light}
uniform vec3 uSignal;
varying vec3 vN, vP;
varying float vWarm;
void main() {
  vec3 n = normalize(vN), eye = normalize(-vP), env = studio(reflect(-eye, n));
  float facing = abs(dot(n, eye)), fres = pow(1. - facing, 3.);
  vec3 steel = vec3(.045, .05, .05) + env * (.85 + fres), iron = vec3(.02, .024, .023) + max(env - .42, 0.) * .75;
  vec3 col = mix(iron, steel, uDark) + uSignal * fres * .3;
  col = mix(col, uSignal * (.4 + facing) + env * .1, vWarm * .85);
  gl_FragColor = vec4(encode(col), 1.);
}`;

export default function plain({coarse, shared}) {
  const uniforms = {uTime: {value: 0}, ...shared}, ball = new SphereGeometry(1, coarse ? 12 : 18, coarse ? 8 : 12);
  const shape = new InstancedBufferGeometry(), places = [];
  shape.index = ball.index;
  shape.setAttribute('position', ball.attributes.position);
  shape.setAttribute('normal', ball.attributes.normal);
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < BEADS; j++) places.push(i / RINGS * TURN, j / BEADS * TURN);
  shape.setAttribute('aPlace', new InstancedBufferAttribute(new Float32Array(places), 2));
  shape.instanceCount = RINGS * BEADS;
  const beads = new Mesh(shape, new ShaderMaterial({uniforms, vertexShader: vertex, fragmentShader: fragment}));
  const pose = new Quaternion().setFromEuler(new Euler(-.85, .3, 0));
  return {
    parts: [beads], first: 0,
    update({time, lean}) { uniforms.uTime.value = time; beads.quaternion.copy(lean).multiply(pose); },
    dispose() { ball.dispose(); },
  };
}
