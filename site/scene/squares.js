// The puzzle on the queens card: four queens on a 4 × 4 board, the first one given.
// The part above the function squares() needs no page, so scripts/test_squares.py runs it as it is.
import {attacked, attackers, field, place, safe} from './board.js';
import {room} from './tools.js';

export const SIDE = 4;
export const FIRST = [0, 1]; // the corner, and one square to its right
export const TEXTS = {
  won: 'You got there: all four queens stand.',
  corner: 'No safe square is left. Computed by trying every way: from this corner, four never fit.',
  stuck: 'No safe square is left. Take a queen back and try another way.',
  first: 'The first queen stays where it is.',
};

/** What the page adds to the number of queens. The first queen comes first. That the corner fails was computed, so the page says so. */
export function says(queens) {
  if (queens.length === SIDE) return TEXTS.won;
  return safe(queens, SIDE).length ? '' : queens[0] === FIRST[0] ? TEXTS.corner : TEXTS.stuck;
}

export function squares() {
  const open = document.querySelector('[data-opens=try-queens]'), box = document.querySelector('#try-queens');
  if (!open || !box || !box.showModal) return;
  const how = box.querySelector('.where'), move = box.querySelector('.move'), status = box.querySelector('[role=status]');
  const [news, count, end] = status.children, draw = field(box.querySelector('.board'), SIDE, select);
  room(status, [...Object.values(TEXTS), attacked([0], SIDE), attacked([0, 1], SIDE)]);
  let queens = [FIRST[0]];

  /** text is only heard, extra is also seen. marked are the queens that attack the square just tried. */
  function show(text, extra = says(queens), marked = []) {
    draw(queens, marked, queens[0]);
    news.textContent = text;
    count.textContent = `${queens.length} of ${SIDE} queens.`;
    end.textContent = extra;
  }
  function select(i) {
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
    queens = [...queens, i];
    show(`Queen placed in ${place(i, SIDE)}. `);
  }
  function start(first, text) {
    const corner = first === FIRST[0];
    queens = [first];
    how.textContent = corner ? 'The first queen stays in the corner.' : 'The first queen stays beside the corner.';
    move.textContent = corner ? 'Move the first queen one square' : 'Back to the corner';
    show(text);
  }

  open.addEventListener('click', () => box.showModal());
  box.querySelector('.close').addEventListener('click', () => box.close());
  box.querySelector('.again').addEventListener('click', () => start(queens[0], 'Back to the first queen. '));
  move.addEventListener('click', () => queens[0] === FIRST[0]
    ? start(FIRST[1], 'The first queen moved one square to the right. The other queens are gone. ')
    : start(FIRST[0], 'The first queen is back in the corner. The other queens are gone. '));
  box.addEventListener('close', () => open.focus());
  start(FIRST[0], '');
  open.hidden = false;
}
