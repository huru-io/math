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

/** Read each triangle on a chosen base without changing any line. */
export function preview(red, base) {
  const [a, b] = LINES[base];
  const colour = (x, y) => red[side(Math.min(x, y), Math.max(x, y))];
  const panes = [];
  const size = red.length === LINES.length ? 6 : 5;
  for (let dot = 0; dot < size; dot++) {
    if (dot === a || dot === b) continue;
    const left = colour(a, dot), right = colour(b, dot);
    panes.push({dot, left, right,
      before: left === right && left === red[base],
      after: left === right && left !== red[base]});
  }
  return panes;
}

export function degrees(red, size) {
  const values = Array(size).fill(0);
  red.forEach((isRed, i) => {
    if (isRed) for (const dot of LINES[i]) values[dot]++;
  });
  return values;
}

export const atMinimum = values => values.every(d => d === 2 || (values.length === 6 && d === 3));

const UNCLEAR = -2;
const HINT = 'Tap nearer one end, away from the dot.';
/** Touch has no hover preview. Reject competing lines within four viewBox units of the best distance. */
export function nearest(x, y, size = DOTS.length, touch = false) {
  if (DOTS.slice(0, size).some(([u, v]) => Math.hypot(x - u, y - v) < RADIUS)) return -1;
  const far = LINES.filter(([, b]) => b < size).map(([a, b]) => {
    const [[u, v], [s, t]] = [DOTS[a], DOTS[b]], dx = s - u, dy = t - v;
    const along = Math.min(1, Math.max(0, ((x - u) * dx + (y - v) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - u - along * dx, y - v - along * dy);
  });
  const least = Math.min(...far);
  if (least >= 24) return -1;
  const pick = far.indexOf(least);
  if (touch && far.some((d, i) => i !== pick && d - least < 4)) return UNCLEAR;
  return pick;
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
  const name = dots => [...dots].sort((a,b) => a-b).map(i => i + 1).join('-'), colour = is => is ? 'red' : 'blue';
  svg.innerHTML = '<g></g>'
    + LINES.map(line => `<g role="button" tabindex="0"><path class="halo" d="${path(line)}"/><path d="${path(line)}"/></g>`).join('')
    + DOTS.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${RADIUS}"/><text x="${x}" y="${y}" dy=".35em">${i + 1}</text>`).join('');
  const last = [...svg.querySelectorAll('circle, text')].slice(-2);
  const panes = svg.firstChild, lines = [...svg.querySelectorAll('[role=button]')];
  room(box.querySelector('[role=status]'), [HINT, ...Object.values(ENDS).flatMap(Object.values)]);
  const list = box.querySelector('.found span');
  const listLabel = 'Single-colour triangles: ';
  room(list.parentNode, [listLabel + TRIANGLES.map(dots => `${name(dots)} blue`).join(', ')]); // the longest list there is
  const predict = box.querySelector('.predict'), panel = box.querySelector('.prediction');
  const yes = panel.querySelector('.yes'), no = panel.querySelector('.no');
  let red, size = DOTS.length, guessing = false, revealed = false;
  const explore = box.querySelector('.unfold'), fold = box.querySelector('.fold');
  const instruction = box.querySelector('.instruction'), normal = instruction.textContent;
  const guide = fold.querySelector('.guide'), leaves = fold.querySelector('.leaves');
  const spread = fold.querySelector('.spread'), change = fold.querySelector('.switch-base');
  let base = -1, apex = -1, allOpen = false, lastSwitch = null;

  function keepNames(text) {
    const words = document.createElement('span');
    for (const part of text.split(/(\d-\d(?:-\d)?)/)) {
      if (!/^\d-\d/.test(part)) { words.append(part); continue; }
      const label = document.createElement('span');
      label.className = 'dot-name';
      label.textContent = part;
      words.append(label);
    }
    return words;
  }

  function trace() {
    const active = !fold.hidden && base >= 0;
    svg.classList.toggle('tracing', active);
    lines.forEach((line, i) => {
      const onPane = active && LINES[i].every(x => LINES[base].includes(x) || x === apex);
      line.classList.toggle('dim', active && !onPane);
      if (!fold.hidden) line.setAttribute('aria-pressed', String(i === base));
      else line.removeAttribute('aria-pressed');
    });
    spread.hidden = change.hidden = !active;
    if (!active) {
      leaves.replaceChildren();
      guide.textContent = 'Each triangle has a different third corner.';
      return;
    }
    const [a,b] = LINES[base], pair = name([a,b]);
    change.textContent = 'Switch ' + pair + ' to ' + colour(!red[base]);
    spread.hidden = allOpen;
    const panes = lastSwitch ?? preview(red,base);
    const result = panes.map(({dot,before,after}) => {
      const triangle = name([a,b,dot]);
      if (after) return triangle + (lastSwitch ? ' became one colour' : ' will become one colour');
      if (before) return triangle + (lastSwitch ? ' now has two colours' : ' will have two colours');
      return '';
    }).filter(Boolean).join(', ');
    const when = lastSwitch ? 'You switched' : 'If you switch';
    const from = lastSwitch ? !red[base] : red[base];
    const action = `${when} ${pair} from ${colour(from)} to ${colour(!from)}`;
    const outcome = lastSwitch ? '. ' + (result || 'The same single-colour triangles remain')
      : ', ' + (result || 'the same single-colour triangles will remain');
    const current = single(red).length;
    const other = single(red.map((value,i) => i === base ? !value : value)).length;
    const total = lastSwitch ? `Total was ${other}, now ${current}.`
      : `Total now ${current}, after the switch ${other}.`;
    const line = document.createElement('span');
    line.className = 'switch-total';
    line.textContent = total;
    guide.replaceChildren(keepNames(action + outcome + '. ' + (apex < 0
      ? 'Choose a third corner to trace a triangle.' : 'Tracing ' + name([a,b,apex]) + '.') + ' '), line);
    const label = (x,y,i,r = 12) => `<circle cx="${x}" cy="${y}" r="${r}"/><text x="${x}" y="${y}" dy=".35em">${i+1}</text>`;
    const edge = (value,d) => `<g class="${colour(value)}"><path d="${d}"/></g>`;
    // Keep the original positions in view even when the board is above the dialog viewport.
    function traceMap(dot, left, right) {
      const corners = [a,b,dot];
      const points = DOTS.map(([x,y],i) => corners.includes(i)
        ? label(x,y,i,19) : `<circle class="other" cx="${x}" cy="${y}" r="10"/>`);
      return `<strong>Tracing ${name(corners)}</strong><svg class="trace-map" viewBox="0 0 282 265" aria-hidden="true">
        ${edge(left,path([a,dot]))}${edge(right,path([b,dot]))}${edge(red[base],path([a,b]))}
        ${points.join('')}</svg>`;
    }
    panes.forEach(({dot,left,right,before,after}, index) => {
      let button = leaves.children[index];
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        leaves.append(button);
      }
      const raised = allOpen || apex === dot;
      const verb = before === after ? (lastSwitch ? 'stayed' : 'stays') : (lastSwitch ? 'became' : 'becomes');
      const effect = verb + (after ? ' one colour' : ' two colours');
      button.dataset.dot = dot;
      button.classList.toggle('raised', raised);
      button.setAttribute('aria-pressed', String(dot === apex));
      const title = dot === apex ? 'Tracing ' + name([a,b,dot]) : 'Dot ' + (dot+1);
      button.setAttribute('aria-label', title + (raised
        ? `, ${a+1} to ${dot+1} ${colour(left)}, ${b+1} to ${dot+1} ${colour(right)}, base ${colour(red[base])}. ${when}: ${effect}` : ''));
      const drawing = dot === apex ? traceMap(dot,left,right) : `<svg viewBox="0 0 144 110" aria-hidden="true">
        <polygon points="16,92 72,16 128,92"/>
        ${edge(left,'M16 92L72 16')}${edge(right,'M128 92L72 16')}${edge(red[base],'M16 92H128')}
        ${label(16,92,a)}${label(72,16,dot)}${label(128,92,b)}</svg>`;
      button.innerHTML = raised ? `${drawing}${when}<br>${effect}` : title;
    });
  }
  function exploring(on) {
    fold.hidden = !on;
    instruction.textContent = on
      ? 'Select a line to preview four triangles, then use Switch to change its colour.'
      : normal;
    explore.setAttribute('aria-pressed', String(on));
    explore.textContent = on ? 'End exploration' : 'Explore one line';
    lastSwitch = null;
    apex = base = -1;
    allOpen = false;
    trace();
  }
  explore.addEventListener('click', () => exploring(fold.hidden));
  leaves.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    apex = Number(button.dataset.dot);
    trace();
    button.scrollIntoView({block: 'nearest', inline: 'nearest'});
  });
  spread.addEventListener('click', () => {
    allOpen = true;
    trace();
    leaves.firstChild.focus();
  });
  change.addEventListener('keydown', event => {
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
  });
  change.addEventListener('click', () => {
    lastSwitch = preview(red,base);
    flip(base);
    trace();
    guide.scrollIntoView({block: 'nearest'});
    change.scrollIntoView({block: 'nearest'});
  });
  box.addEventListener('cancel', event => {
    if (!fold.hidden) {
      event.preventDefault();
      exploring(false);
      explore.focus();
    }
  });
  function choose(i) {
    if (fold.hidden) return flip(i);
    if (end.textContent === HINT) end.textContent = ENDS[size][single(red).length] ?? '';
    lastSwitch = null;
    base = i;
    apex = -1;
    allOpen = false;
    trace();
    leaves.firstChild.focus();
  }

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
    list.replaceChildren(keepNames(listLabel + (found.map(dots => `${name(dots)} ${kind(dots)}`).join(', ') || 'none')));
  }
  function flip(i) {
    revealed = false;
    red[i] = !red[i];
    show(`Line ${name(LINES[i])} is now ${colour(red[i])}. `);
  }
  function restart(text) { exploring(false); explore.hidden = guessing || size !== 6; revealed = false; red = START.slice(0, size * (size - 1) / 2); show(text); }
  predict.addEventListener('click', () => {
    guessing = !guessing;
    exploring(false);
    explore.hidden = guessing || size !== 6;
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
  const under = (event, touch = false) => {
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return nearest(at.x, at.y, size, touch);
  };

  // Older Safari sends a MouseEvent for a tap, without pointerType.
  let lastPointer;
  svg.addEventListener('pointerdown', event => { lastPointer = event.pointerType; });
  svg.addEventListener('click', event => {
    const touch = (event.pointerType || lastPointer) === 'touch';
    lastPointer = undefined;
    // Assistive technology clicks a line itself, without a place.
    const i = event.detail ? under(event, touch) : lines.indexOf(event.target.closest('[role=button]'));
    if (i === UNCLEAR) {
      news.textContent = '';
      end.textContent = HINT;
      return;
    }
    if (i < 0) return;
    lines[i].focus({preventScroll: true});
    choose(i);
  });
  svg.addEventListener('keydown', event => {
    const i = lines.indexOf(event.target);
    if (i < 0 || event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    if (!event.repeat) choose(i);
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
  box.addEventListener('close', () => { exploring(false); open.focus(); });
  restart('');
  open.hidden = false;
}
