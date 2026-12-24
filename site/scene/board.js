// A small chessboard to place queens on, shared by the two puzzles on the queens card. A square is its number, row by row.
// Everything above the function field() needs no page.
const at = (i, side) => [Math.floor(i / side), i % side];
export const place = (i, side) => at(i, side).map((n, k) => `${k ? 'column' : 'row'} ${n + 1}`).join(', ');

/** Whether queens on two different squares, given as [row, column], attack each other. */
export const attack = ([r, c], [s, d]) => r === s || c === d || Math.abs(r - s) === Math.abs(c - d);

/** The queens that attack a square: same row, column or diagonal. */
export const attackers = (queens, i, side) => queens.filter(queen => queen !== i && attack(at(queen, side), at(i, side)));

/** The empty squares that no queen attacks. */
export const safe = (queens, side) => Array.from({length: side * side}, (_, i) => i)
  .filter(i => !queens.includes(i) && !attackers(queens, i, side).length);

/** by: the queens that attack the square, one or more. */
export const attacked = (by, side) => `That square is under attack from ${by.length > 1 ? `${by.length} queens, one` : 'the queen'} in ${place(by[0], side)}.`;

export const CROWN = 'M3 7l4.5 5L12 4l4.5 8L21 7l-2 11H5zM5 19.5h14V22H5z'; // in a square of 24

/** Fills box with one button for each square and calls select with its number. Returns the function that shows queens:
    marked have a red frame, first is a queen that was given. */
export function field(box, side, select) {
  box.style.setProperty('--side', side);
  box.innerHTML = Array.from({length: side * side}, (_, i) => `<button type="button" class="${at(i, side)[0] + i % side & 1 ? 'b' : 'a'}">`
    + `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${CROWN}"/></svg></button>`).join('');
  const cells = [...box.children];
  box.addEventListener('click', event => {
    const cell = event.target.closest('button'), i = cells.indexOf(cell);
    if (i < 0) return;
    cell.focus({preventScroll: true}); // not every browser focuses a button that is clicked
    select(i);
  });
  // The arrow keys walk over the board. Tab, Enter and Space work as on any button.
  box.addEventListener('keydown', event => {
    const step = {ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0]}[event.key];
    const i = cells.indexOf(event.target);
    if (!step || i < 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const [r, c] = at(i, side).map((n, k) => n + step[k]);
    if (r >= 0 && r < side && c >= 0 && c < side) cells[r * side + c].focus();
  });
  return (queens, marked = [], first = -1) => cells.forEach((cell, i) => {
    const queen = queens.includes(i);
    cell.classList.toggle('first', i === first);
    cell.classList.toggle('queen', queen);
    cell.classList.toggle('marked', marked.includes(i));
    cell.setAttribute('aria-label', `${place(i, side)}, ${i === first ? 'first queen' : queen ? 'queen' : 'empty'}`);
  });
}
