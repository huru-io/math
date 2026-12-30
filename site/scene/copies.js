// The second puzzle on the queens card: fill a 5 × 5 board, then copy it to four places of a 20 × 20 board.
// The part above the function copies() needs no page, so scripts/test_copies.py runs it as it is.
import {CROWN, attack, attacked, attackers, field, place, safe} from './board.js';
import {room} from './tools.js';

export const SIDE = 5;
export const PLACES = [1, 3, 0, 2]; // the four places: one in each row of blocks, by column from 0
export const SMALL = [1, 3, 0, 2]; // the full 4 × 4 board of the last step, written the same way
export const TEXTS = {
  stuck: 'No safe square is left. Take a queen back and try another way.',
  full: 'All five stand. Now copy your board to four places.',
  big: 'Computed: no two of the 20 queens attack each other. Your board now stands in four places.',
  fails: 'Computed: the same idea with a full 4 by 4 board fails, since four pairs of queens attack each other.',
};

/** What the page adds to the number of queens on the small board. */
export const says = queens => queens.length === SIDE ? TEXTS.full : safe(queens, SIDE).length ? '' : TEXTS.stuck;

/** The column of the queen in each row of a full board. */
export const columns = queens => [...queens].sort((a, b) => a - b).map(i => i % SIDE);

/** The queens, as [row, column], of a board copied to the four places. */
export const build = tile => PLACES.flatMap((block, i) => tile.map((c, r) => [i * tile.length + r, block * tile.length + c]));

/** The pairs of queens that attack each other, counted from their squares alone. */
export const pairs = cells => cells.flatMap((a, i) => cells.slice(i + 1).filter(b => attack(a, b)).map(b => [a, b]));

/** Describe the same copies and attacks as the drawing, counting rows and columns from one. */
export function describe(tile, bad) {
  const side = tile.length * PLACES.length;
  const list = values => values.map(value => value + 1).join(', ');
  const square = ([r, c]) => place(r * side + c, side);
  const attacks = bad.map(([a, b]) => `The queen at ${square(a)} attacks the queen at ${square(b)}.`);
  return `A board with ${side} rows and ${side} columns in ${PLACES.length ** 2} blocks of ${tile.length} by ${tile.length}. Count from 1. `
    + `Block columns by block row are ${list(PLACES)}. Queen columns by row within each copy are ${list(tile)}. `
    + (attacks.join(' ') || 'No queens attack each other.');
}

/** What the page adds under a big board. It says that something works or fails only if its own count agrees. */
export const judge = (tile, bad) => tile.length === SIDE ? bad ? '' : TEXTS.big : bad === 4 ? TEXTS.fails : '';

/** The drawing of a big board: 16 blocks, the copies on a tint, and a red line between two queens that attack each other. */
function picture(tile, cells, bad) {
  const n = tile.length, size = 24 * n * PLACES.length, spot = ([r, c]) => `${24 * c + 12} ${24 * r + 12}`;
  const lines = step => Array.from({length: size / step + 1}, (_, i) => `M0 ${i * step}H${size}M${i * step} 0V${size}`).join('');
  return PLACES.map((block, i) => `<rect x="${block * n * 24}" y="${i * n * 24}" width="${n * 24}" height="${n * 24}"/>`).join('')
    + `<path class="thin" d="${lines(24)}"/><path class="thick" d="${lines(24 * n)}"/>`
    + `<path class="bad" d="${bad.map(([a, b]) => `M${spot(a)}L${spot(b)}`).join('')}"/>`
    + cells.map(cell => `<path class="${bad.flat().includes(cell) ? 'hit' : 'crown'}" transform="translate(${24 * cell[1]} ${24 * cell[0]})" d="${CROWN}"/>`).join('');
}

export function copies() {
  const open = document.querySelector('[data-opens=try-queens-copies]'), box = document.querySelector('#try-queens-copies');
  if (!open || !box || !box.showModal) return;
  const board = box.querySelector('.board'), big = box.querySelector('.big'), again = box.querySelector('.again'), next = box.querySelector('.next');
  const status = box.querySelector('[role=status]'), [news, count, end] = status.children, how = box.querySelector('.how span');
  const draw = field(board, SIDE, select), HOW = [how.textContent,
    'The big board has 16 blocks. Four of them hold a copy of your board.',
    'The big board has 16 blocks. Four of them hold a copy of the small board.'];
  room(how.parentNode, HOW);
  room(status, [...Object.values(TEXTS), attacked([0], SIDE), attacked([0, 1], SIDE)]);
  let queens = [], step = 0;

  /** text is only heard, extra is also seen. marked are the queens that attack the square just tried. */
  function show(text, extra = says(queens), marked = []) {
    draw(queens, marked);
    news.textContent = text;
    count.textContent = `${queens.length} of ${SIDE} queens.`;
    end.textContent = extra;
    next.textContent = 'Copy it four times';
    next.classList.toggle('away', queens.length < SIDE);
  }
  function select(i) {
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
  /** Step 0 is the small board, step 1 the visitor's board copied, step 2 the 4 × 4 board copied. */
  function go(to) {
    step = to;
    how.textContent = HOW[step];
    board.hidden = step > 0;
    big.toggleAttribute('hidden', !step);
    if (!step) return;
    const tile = step === 1 ? columns(queens) : SMALL, cells = build(tile), bad = pairs(cells), side = tile.length * PLACES.length;
    big.setAttribute('viewBox', `0 0 ${24 * side} ${24 * side}`);
    big.setAttribute('aria-label', describe(tile, bad));
    big.innerHTML = picture(tile, cells, bad);
    news.textContent = '';
    count.textContent = `${cells.length} queens, ${bad.length} attacking pairs.`;
    end.textContent = judge(tile, bad.length);
    next.textContent = 'Try it with a 4 by 4 board';
    if (step === 2) { again.focus({preventScroll: true}); next.classList.add('away'); }
  }

  open.addEventListener('click', () => box.showModal());
  box.querySelector('.close').addEventListener('click', () => box.close());
  again.addEventListener('click', () => { queens = []; go(0); show('The board is empty. '); });
  next.addEventListener('click', () => go(step + 1));
  box.addEventListener('close', () => open.focus());
  go(0);
  show('');
  open.hidden = false;
}
