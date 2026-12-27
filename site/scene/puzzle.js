// The puzzle on the triangles card: lines to colour between six dots or five, and a live count of single-colour triangles.
// The part above the function puzzle() needs no page, so scripts/test_puzzle.py runs it as it is.
import {room} from './tools.js';

const DOTS = [[75, 16], [229, 36], [266, 126], [172, 249], [75, 236], [16, 93]]; // a turned hexagon: no three lines cross in one point
const RADIUS = 13;
/** Sorted by the higher dot, so the first ten lines join the first five dots. */
export const LINES = DOTS.flatMap((_, b) => DOTS.slice(0, b).map((_, a) => [a, b]));
const side = (a, b) => LINES.findIndex(([c, d]) => c === a && d === b);
const TRIANGLES = LINES.flatMap(([a, b]) => DOTS.slice(b + 1).map((_, i) => [a, b, b + 1 + i]));
export const START = [...'brbrrrbbbrbrbrb'].map(letter => letter === 'r'); // six triangles to begin with, three on the first five dots

/** The triangles whose three sides share a colour. red holds one boolean for each line: fifteen, or ten for five dots,
    where a triangle at dot 6 has two sides without a colour and one with, so it never counts. */
export const single = red => TRIANGLES.filter(([a, b, c]) =>
  red[side(a, b)] === red[side(b, c)] && red[side(b, c)] === red[side(a, c)]);

export function degrees(red, size) {
  const values = Array(size).fill(0);
  red.forEach((isRed, i) => {
    if (isRed) for (const dot of LINES[i]) values[dot]++;
  });
  return values;
}

export const atMinimum = values => values.every(d => d === 2 || (values.length === 6 && d === 3));

/** The line closest to a point, or -1 on a dot, where the lines meet, and far from every line. */
export function nearest(x, y, size = DOTS.length) {
  if (DOTS.slice(0, size).some(([u, v]) => Math.hypot(x - u, y - v) < RADIUS)) return -1;
  const far = LINES.filter(([, b]) => b < size).map(([a, b]) => {
    const [[u, v], [s, t]] = [DOTS[a], DOTS[b]], dx = s - u, dy = t - v;
    const along = Math.min(1, Math.max(0, ((x - u) * dx + (y - v) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - u - along * dx, y - v - along * dy);
  });
  const least = Math.min(...far);
  return least < 24 ? far.indexOf(least) : -1;
}

/** What the page adds at a count, by number of dots. Lean proved the bound of two for six dots, and that five can reach zero. */
const LEAN = 'Lean, a program that checks proofs, confirmed it.';
export const ENDS = {
  5: {0: `You got there. With six dots nobody can do this. ${LEAN}`, 1: 'You may need a switch that does not lower the number.'},
  6: {2: `Two is the least possible, so nobody gets below it. ${LEAN}`},
};

export function puzzle() {
  const open = document.querySelector('[data-opens=try-triangles]'), box = document.querySelector('#try-triangles');
  if (!open || !box || !box.showModal) return;
  const svg = box.querySelector('svg'), title = box.querySelector('h2'), fewer = box.querySelector('.fewer');
  const [news, count, end] = box.querySelector('[role=status]').children;
  const path = dots => 'M' + dots.map(i => DOTS[i].join(' ')).join('L');
  const name = dots => dots.map(i => i + 1).join('-'), colour = is => is ? 'red' : 'blue';
  svg.innerHTML = '<g></g>'
    + LINES.map(line => `<g role="button" tabindex="0"><path class="halo" d="${path(line)}"/><path d="${path(line)}"/></g>`).join('')
    + DOTS.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${RADIUS}"/><text x="${x}" y="${y}" dy=".35em">${i + 1}</text>`).join('');
  const last = [...svg.querySelectorAll('circle, text')].slice(-2);
  const panes = svg.firstChild, lines = [...svg.querySelectorAll('[role=button]')];
  room(box.querySelector('[role=status]'), Object.values(ENDS).flatMap(Object.values));
  const list = box.querySelector('.found span');
  room(list.parentNode, [TRIANGLES.map(dots => `${name(dots)} blue`).join(', ')]); // the longest list there is
  const predict = box.querySelector('.predict'), panel = box.querySelector('.prediction');
  const yes = panel.querySelector('.yes'), no = panel.querySelector('.no');
  let red, size = DOTS.length, guessing = false, revealed = false;

  function show(text, verdict = '') {
    const found = single(red), kind = ([a, b]) => colour(red[side(a, b)]);
    const masked = guessing && !revealed;
    if (guessing) {
      panel.querySelector('.target').textContent = size === 5
        ? 'For zero single-colour triangles, aim for two red lines at every dot.'
        : 'For two single-colour triangles, aim for two or three red lines at each dot.';
      panel.querySelector('.degrees').innerHTML = degrees(red, size)
        .map((d, i) => `<span>Dot ${i+1} <b>${d} red</b></span>`).join('');
      for (const button of [yes, no]) button.setAttribute('aria-disabled', String(revealed));
    }
    red.forEach((_, i) => {
      const line = lines[i];
      line.setAttribute('class', colour(red[i]));
      line.setAttribute('aria-label', `line ${name(LINES[i])}, ${colour(red[i])}`);
    });
    // The more there are, the fainter each one, so the lines keep a contrast of 3 to 1 on any pile of them.
    panes.setAttribute('fill-opacity', Math.min(.14, .42 / found.length));
    panes.innerHTML = masked ? '' : found.map(dots => `<path class="${kind(dots)}" d="${path(dots)}Z"/>`).join('');
    news.textContent = text;
    if (masked) {
      count.textContent = 'Counter hidden';
      end.textContent = list.textContent = '';
      return;
    }
    count.textContent = `${verdict}${found.length} single-colour triangle${found.length === 1 ? '' : 's'}.`;
    end.textContent = ENDS[size][found.length] ?? '';
    list.textContent = found.map(dots => `${name(dots)} ${kind(dots)}`).join(', ');
  }
  function flip(i) {
    revealed = false;
    red[i] = !red[i];
    show(`Line ${name(LINES[i])} is now ${colour(red[i])}. `);
  }
  function restart(text) { revealed = false; red = START.slice(0, size * (size - 1) / 2); show(text); }
  predict.addEventListener('click', () => {
    guessing = !guessing;
    revealed = false;
    panel.hidden = !guessing;
    predict.setAttribute('aria-pressed', String(guessing));
    show(guessing ? 'Prediction mode. ' : 'Counter restored. ');
  });
  function answer(guess) {
    if (!guessing || revealed) return;
    revealed = true;
    const win = atMinimum(degrees(red, size));
    show('', guess === win ? 'Correct. ' : 'Not quite. ');
  }
  yes.addEventListener('click', () => answer(true));
  no.addEventListener('click', () => answer(false));
  function resize(to, text) {
    size = to;
    const all = size === DOTS.length;
    [...lines.slice(10), ...last].forEach(part => all ? part.removeAttribute('display') : part.setAttribute('display', 'none'));
    svg.setAttribute('aria-label', all ? 'Six dots and the 15 lines between them' : 'Five dots and the 10 lines between them');
    title.textContent = all ? 'Can you get below two?' : 'Can you get to zero?';
    fewer.textContent = all ? 'Take one dot away' : 'Back to six dots';
    restart(text);
  }
  const under = event => {
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return nearest(at.x, at.y, size);
  };

  svg.addEventListener('click', event => {
    // Assistive technology clicks a line itself, without a place.
    const i = event.detail ? under(event) : lines.indexOf(event.target.closest('[role=button]'));
    if (i < 0) return;
    lines[i].focus({preventScroll: true});
    flip(i);
  });
  svg.addEventListener('keydown', event => {
    const i = lines.indexOf(event.target);
    if (i < 0 || event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    if (!event.repeat) flip(i);
  });
  // A mouse sees which line it would change.
  const aim = i => lines.forEach((line, j) => line.classList.toggle('near', i === j));
  svg.addEventListener('pointermove', event => { if (event.pointerType === 'mouse') aim(under(event)); });
  svg.addEventListener('pointerleave', () => aim(-1));
  open.addEventListener('click', () => box.showModal());
  box.querySelector('.close').addEventListener('click', () => box.close());
  box.querySelector('.again').addEventListener('click', () => restart('Back to the start. '));
  fewer.addEventListener('click', () => size === DOTS.length
    ? resize(5, 'Dot 6 and its five lines are gone. Five dots, ten lines. ')
    : resize(6, 'Dot 6 is back. Six dots, fifteen lines. '));
  box.addEventListener('close', () => open.focus());
  restart('');
  open.hidden = false;
}
