// Squares are numbered from zero in row order. The table counts columns from one.
import {attacked, attackers, CROWN, field, place, safe} from './board.js';
import {room} from './tools.js';

export const SIDE = 4;
export const FIRST = Array.from({length: SIDE * SIDE}, (_, i) => i);
export const TEXTS = {
  won: 'You got there: all four queens stand.',
  mirrored: 'Flip a solution left to right and it still works. This is the other of the two solutions.',
  stuck: 'No safe square is left. Take a queen back or select Show why.',
  first: 'The first queen stays where it is.',
  guess: 'Can you finish from here? Choose Yes or No below the board.',
};

export function says(queens) {
  if (queens.length === SIDE) return TEXTS.won;
  return safe(queens, SIDE).length ? '' : TEXTS.stuck;
}

const contains = (columns, i) => columns[Math.floor(i / SIDE)] === i % SIDE + 1;
export const solutionsFor = (first, boards) => boards.filter(columns => contains(columns, first));
export const mirror = queens => queens.map(i => i + SIDE - 1 - 2 * (i % SIDE));

// A number links a starting square to one of the two disjoint solutions.
export function startDiagram(boards, first) {
  const labels = Array.from({length: SIDE}, () => []);
  const cells = FIRST.map(i => {
    const row = Math.floor(i / SIDE), column = i % SIDE;
    const number = boards.findIndex(columns => contains(columns, i)) + 1;
    if (number) labels[row].push(`column ${column + 1} on Board ${number}`);
    const shade = (row + column) % 2 ? 'b' : 'a';
    return `<span class="${shade}${i === first ? ' chosen' : ''}">${number || ''}</span>`;
  });
  const rows = labels.map((line, r) => `Row ${r + 1}: ${line.join(', ')}.`);
  return `<div class="mini" aria-hidden="true">${cells.join('')}</div><p class="hush">${rows.join(' ')}</p>`;
}

function diagram(columns, first, index) {
  const squares = FIRST.map(i => {
    const shade = (Math.floor(i / SIDE) + i) % 2 ? 'b' : 'a';
    const queen = contains(columns, i) ? `<svg viewBox="0 0 24 24"><path d="${CROWN}"/></svg>` : '';
    return `<span class="${shade}${i === first ? ' chosen' : ''}">${queen}</span>`;
  });
  return `<figure class="solution"><div class="mini" aria-hidden="true">${squares.join('')}</div>
    <figcaption>Board ${index + 1} · ${contains(columns, first) ? 'Queen here' : 'Empty here'}
    <span class="hush">The columns from top to bottom are ${columns.join(', ')}.</span></figcaption></figure>`;
}

export function squares() {
  const open = document.querySelector('[data-opens=try-queens]'), box = document.querySelector('#try-queens');
  if (!open || !box || !box.showModal) return;
  const find = selector => box.querySelector(selector);
  const boards = JSON.parse(find('template.data').content.textContent).finished_boards_as_columns_by_row;
  const status = find('[role=status]'), [news, count, end] = status.children;
  const yes = find('.yes'), no = find('.no'), why = find('.why'), explanation = find('.explanation');
  const board = find('.board'), draw = field(board, SIDE, select);
  const flip = find('.flip');
  room(flip, ['Flip left to right', 'Flip back']);
  room(status, [...Object.values(TEXTS), attacked([0], SIDE), attacked([0, 1], SIDE)]);
  let queens = [], prediction = null, mirrored = false;

  function show(text, extra = says(queens), marked = []) {
    flip.hidden = queens.length !== SIDE;
    flip.firstElementChild.textContent = mirrored ? 'Flip back' : 'Flip left to right';
    why.hidden = mirrored || prediction === null;
    draw(mirrored ? mirror(queens) : queens, marked, mirrored ? -1 : queens[0]);
    news.textContent = text;
    count.textContent = `${queens.length} of ${SIDE} queens.`;
    end.textContent = extra;
  }
  function select(i) {
    if (mirrored) {
      show('', 'Flip back to change your board.');
      flip.focus();
      return;
    }
    if (!queens.length) {
      queens = [i];
      yes.hidden = no.hidden = false;
      show(`First queen in ${place(i, SIDE)}. `, TEXTS.guess);
      yes.focus();
      return;
    }
    if (prediction === null) return show('', TEXTS.guess);
    if (i === queens[0]) return show('', TEXTS.first);
    if (queens.includes(i)) {
      queens = queens.filter(queen => queen !== i);
      return show(`Queen taken back from ${place(i, SIDE)}. `);
    }
    const by = attackers(queens, i, SIDE);
    if (by.length) {
      const text = attacked(by, SIDE);
      return says(queens) ? show(text + ' ', says(queens), by) : show('', text, by);
    }
    queens.push(i);
    show(`Queen placed in ${place(i, SIDE)}. `);
  }
  function predict(answer) {
    prediction = answer;
    yes.hidden = no.hidden = true;
    show('', `You chose ${answer ? 'Yes' : 'No'}. Try adding queens or select Show why.`);
    board.children[queens[0]].focus();
  }
  yes.addEventListener('click', () => predict(true));
  no.addEventListener('click', () => predict(false));
  flip.addEventListener('click', () => {
    mirrored = !mirrored;
    explanation.hidden = true;
    const view = mirrored ? mirror(queens) : queens;
    const columns = [...view].sort((a, b) => a - b).map(i => i % SIDE + 1);
    show(`Columns from top to bottom: ${columns.join(', ')}. `, mirrored ? TEXTS.mirrored : TEXTS.won);
  });
  why.addEventListener('click', () => {
    const first = queens[0], fits = solutionsFor(first, boards).length > 0;
    const answer = fits ? 'One finished board has a queen' : 'Neither finished board has a queen';
    find('.verdict').textContent = `You chose ${prediction ? 'Yes' : 'No'}. ${fits === prediction ? 'You were right. ' : ''}${answer} in ${place(first, SIDE)}.`;
    find('.pair').innerHTML = boards.map((columns, i) => diagram(columns, first, i)).join('');
    find('.starts .map').innerHTML = startDiagram(boards, first);
    explanation.hidden = false;
    explanation.focus();
    explanation.scrollIntoView({block: 'nearest'});
  });
  function reset() {
    mirrored = false;
    queens = [];
    prediction = null;
    yes.hidden = no.hidden = why.hidden = explanation.hidden = true;
    for (const panel of box.querySelectorAll('details')) panel.open = false;
    show('', 'Choose a starting square.');
    if (box.open) board.firstElementChild.focus();
  }
  open.addEventListener('click', () => box.showModal());
  find('.close').addEventListener('click', () => box.close());
  find('.again').addEventListener('click', reset);
  box.addEventListener('close', () => open.focus());
  reset();
  open.hidden = false;
}
