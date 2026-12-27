// Squares are numbered from zero in row order. The table counts columns from one.
import {attacked, attackers, CROWN, field, place, safe} from './board.js';
import {room} from './tools.js';

export const SIDE = 4;
export const FIRST = Array.from({length: SIDE * SIDE}, (_, i) => i);
export const TEXTS = {
  won: 'You got there: all four queens stand.',
  stuck: 'No safe square is left. Take a queen back and try another way.',
  first: 'The first queen stays where it is.',
  guess: 'Can you finish from here? Choose Yes or No below the board.',
};

export function says(queens) {
  if (queens.length === SIDE) return TEXTS.won;
  return safe(queens, SIDE).length ? '' : TEXTS.stuck;
}

const contains = (columns, i) => columns[Math.floor(i / SIDE)] === i % SIDE + 1;
export const solutionsFor = (first, boards) => boards.filter(columns => contains(columns, first));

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
  room(status, [...Object.values(TEXTS), attacked([0], SIDE), attacked([0, 1], SIDE)]);
  let queens = [], prediction = null;

  function show(text, extra = says(queens), marked = []) {
    draw(queens, marked, queens[0]);
    news.textContent = text;
    count.textContent = `${queens.length} of ${SIDE} queens.`;
    end.textContent = extra;
  }
  function select(i) {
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
    why.hidden = false;
    show('', `You chose ${answer ? 'Yes' : 'No'}. Try adding queens or select Show why.`);
    board.children[queens[0]].focus();
  }
  yes.addEventListener('click', () => predict(true));
  no.addEventListener('click', () => predict(false));
  why.addEventListener('click', () => {
    const first = queens[0], fits = solutionsFor(first, boards).length > 0;
    const answer = fits ? 'One finished board has a queen' : 'Neither finished board has a queen';
    find('.verdict').textContent = `You chose ${prediction ? 'Yes' : 'No'}. ${fits === prediction ? 'You were right. ' : ''}${answer} in ${place(first, SIDE)}.`;
    find('.pair').innerHTML = boards.map((columns, i) => diagram(columns, first, i)).join('');
    explanation.hidden = false;
    explanation.focus();
    explanation.scrollIntoView({block: 'nearest'});
  });
  function reset() {
    queens = [];
    prediction = null;
    yes.hidden = no.hidden = why.hidden = explanation.hidden = true;
    find('details').open = false;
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
