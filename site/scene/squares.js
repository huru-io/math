// The puzzle on the queens card: four queens on a 4 × 4 board, the first one given.
// The part above the function squares() needs no page, so scripts/test_squares.py runs it as it is.
import {room} from './tools.js';

const SIDE = 4;
export const SQUARES = Array.from({length: SIDE * SIDE}, (_, i) => [Math.floor(i / SIDE), i % SIDE]); // row, column
export const FIRST = [0, 1]; // the corner, and one square to its right

/** The queens that attack a square: same row, column or diagonal. */
export const attackers = (queens, at) => queens.filter(queen => {
  const [r, c] = SQUARES[queen], [s, d] = SQUARES[at];
  return queen !== at && (r === s || c === d || Math.abs(r - s) === Math.abs(c - d));
});

/** The empty squares that no queen attacks. */
export const safe = queens => SQUARES.map((_, i) => i).filter(i => !queens.includes(i) && !attackers(queens, i).length);

const place = i => `row ${SQUARES[i][0] + 1}, column ${SQUARES[i][1] + 1}`;
export const TEXTS = {
  won: 'You got there: all four queens stand. One square made the difference.',
  corner: 'No safe square is left. A computer tried every way: from this corner, four never fit.',
  stuck: 'No safe square is left. Take a queen back and try another way.',
  first: 'The first queen stays where it is.',
};
/** by: the queens that attack the square, one or more. */
export const attacked = by => `That square is under attack from ${by.length > 1 ? `${by.length} queens, one` : 'the queen'} in ${place(by[0])}.`;

/** What the page adds to the number of queens. The first queen comes first. That the corner fails was computed, so the page says so. */
export function says(queens) {
  if (queens.length === SIDE) return TEXTS.won;
  return safe(queens).length ? '' : queens[0] === FIRST[0] ? TEXTS.corner : TEXTS.stuck;
}

export function squares() {
  const open = document.querySelector('#workshop-queens .try'), box = document.querySelector('#try-queens');
  if (!open || !box || !box.showModal) return;
  const board = box.querySelector('.board'), how = box.querySelector('.where'), move = box.querySelector('.move');
  const [news, count, end] = box.querySelector('[role=status]').children;
  board.innerHTML = SQUARES.map(([r, c]) => `<button type="button" class="${(r + c) % 2 ? 'b' : 'a'}">`
    + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7l4.5 5L12 4l4.5 8L21 7l-2 11H5zM5 19.5h14V22H5z"/></svg></button>').join('');
  room(box.querySelector('[role=status]'), [...Object.values(TEXTS), attacked([0]), attacked([0, 1])]);
  const cells = [...board.children];
  let queens = [FIRST[0]];

  /** text is only heard, extra is also seen. marked are the queens that attack the square just tried. */
  function show(text, extra = says(queens), marked = []) {
    cells.forEach((cell, i) => {
      const first = i === queens[0], queen = queens.includes(i);
      cell.classList.toggle('first', first);
      cell.classList.toggle('queen', queen);
      cell.classList.toggle('marked', marked.includes(i));
      cell.setAttribute('aria-label', `${place(i)}, ${first ? 'first queen' : queen ? 'queen' : 'empty'}`);
    });
    news.textContent = text;
    count.textContent = `${queens.length} of ${SIDE} queens.`;
    end.textContent = extra;
  }
  function select(i) {
    if (i === queens[0]) return show('', TEXTS.first);
    if (queens.includes(i)) {
      queens = queens.filter(queen => queen !== i);
      return show(`Queen taken back from ${place(i)}. `);
    }
    const by = attackers(queens, i);
    if (by.length) {
      const text = attacked(by);
      return says(queens) ? show(text + ' ', says(queens), by) : show('', text, by);
    }
    queens = [...queens, i];
    show(`Queen placed in ${place(i)}. `);
  }
  function start(first, text) {
    const corner = first === FIRST[0];
    queens = [first];
    how.textContent = corner ? 'The first queen stays in the corner.' : 'The first queen stays beside the corner.';
    move.textContent = corner ? 'Move the first queen one square' : 'Back to the corner';
    show(text);
  }

  board.addEventListener('click', event => {
    const cell = event.target.closest('button'), i = cells.indexOf(cell);
    if (i < 0) return;
    cell.focus({preventScroll: true}); // not every browser focuses a button that is clicked
    select(i);
  });
  // The arrow keys walk over the board. Tab, Enter and Space work as on any button.
  board.addEventListener('keydown', event => {
    const step = {ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0]}[event.key];
    const i = cells.indexOf(event.target);
    if (!step || i < 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const r = SQUARES[i][0] + step[0], c = SQUARES[i][1] + step[1];
    if (r >= 0 && r < SIDE && c >= 0 && c < SIDE) cells[r * SIDE + c].focus();
  });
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
