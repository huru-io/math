// The puzzle on the triangles card: fifteen lines to colour, and a live count of single-colour triangles.
// The part above the function puzzle() needs no page, so scripts/test_puzzle.py runs it as it is.
const DOTS = [[75, 16], [229, 36], [266, 126], [172, 249], [75, 236], [16, 93]]; // a turned hexagon: no three lines cross in one point
const RADIUS = 13;
export const LINES = DOTS.flatMap((_, b) => DOTS.slice(0, b).map((_, a) => [a, b]));
const side = (a, b) => LINES.findIndex(([c, d]) => c === a && d === b);
const TRIANGLES = LINES.flatMap(([a, b]) => DOTS.slice(b + 1).map((_, i) => [a, b, b + 1 + i]));
export const START = [...'brbrrrbbbrbrbrb'].map(letter => letter === 'r'); // six to begin with

/** The triangles whose three sides share a colour. red holds one boolean for each line. */
export const single = red => TRIANGLES.filter(([a, b, c]) =>
  red[side(a, b)] === red[side(b, c)] && red[side(b, c)] === red[side(a, c)]);

/** The line closest to a point, or -1 on a dot, where five lines meet, and far from every line. */
export function nearest(x, y) {
  if (DOTS.some(([u, v]) => Math.hypot(x - u, y - v) < RADIUS)) return -1;
  const far = LINES.map(([a, b]) => {
    const [[u, v], [s, t]] = [DOTS[a], DOTS[b]], dx = s - u, dy = t - v;
    const along = Math.min(1, Math.max(0, ((x - u) * dx + (y - v) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - u - along * dx, y - v - along * dy);
  });
  const least = Math.min(...far);
  return least < 24 ? far.indexOf(least) : -1;
}

export function puzzle() {
  const open = document.querySelector('.try'), box = document.querySelector('.puzzle');
  if (!open || !box || !box.showModal) return;
  const svg = box.querySelector('svg'), [news, count, end] = box.querySelector('[role=status]').children;
  const path = dots => 'M' + dots.map(i => DOTS[i].join(' ')).join('L');
  const name = dots => dots.map(i => i + 1).join('-'), colour = is => is ? 'red' : 'blue';
  svg.innerHTML = '<g></g>'
    + LINES.map(line => `<g role="button" tabindex="0"><path class="halo" d="${path(line)}"/><path d="${path(line)}"/></g>`).join('')
    + DOTS.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${RADIUS}"/><text x="${x}" y="${y}" dy=".35em">${i + 1}</text>`).join('');
  const panes = svg.firstChild, lines = [...svg.querySelectorAll('[role=button]')];
  let red;

  function show(text) {
    const found = single(red), kind = ([a, b]) => colour(red[side(a, b)]);
    lines.forEach((line, i) => {
      line.setAttribute('class', colour(red[i]));
      line.setAttribute('aria-label', `line ${name(LINES[i])}, ${colour(red[i])}`);
    });
    // The more there are, the fainter each one, so the lines keep a contrast of 3 to 1 on any pile of them.
    panes.setAttribute('fill-opacity', Math.min(.14, .42 / found.length));
    panes.innerHTML = found.map(dots => `<path class="${kind(dots)}" d="${path(dots)}Z"/>`).join('');
    news.textContent = text;
    count.textContent = `${found.length} single-colour triangles.`;
    end.textContent = found.length === 2 ? 'Two is the least possible, so nobody gets below it. Lean checked the proof.' : '';
    box.querySelector('.found').textContent = found.map(dots => `${name(dots)} ${kind(dots)}`).join(', ');
  }
  function flip(i) {
    red[i] = !red[i];
    show(`Line ${name(LINES[i])} is now ${colour(red[i])}. `);
  }
  function restart(text) { red = [...START]; show(text); }
  const under = event => {
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return nearest(at.x, at.y);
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
  box.addEventListener('close', () => open.focus());
  restart('');
  open.hidden = false;
}
