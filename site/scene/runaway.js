import {attackers, field, place, safe} from './board.js';

// Start with one missing queen, then two.
export function rounds(boards) {
  const masks = [[0], [1, 3], [1], [0, 2], [2], [0, 1], [3], [2, 3], [0, 3], [1, 2]];
  return boards.flatMap((_, pass) => masks.map((hidden, i) => {
    const columns = boards[(pass + i) % boards.length];
    return columns.flatMap((c, r) => hidden.includes(r) ? [] : [4 * r + c - 1]);
  }));
}

export function trace(from, to) {
  const dx = Math.sign(to % 4 - from % 4);
  const dy = Math.sign(Math.floor(to / 4) - Math.floor(from / 4));
  const path = [];
  for (let i = from; i !== to; i += dx + 4 * dy) {
    if (path.length === 3) throw new RangeError("Squares are not aligned");
    path.push(i);
  }
  return path;
}

export function runaway(box, boards) {
  const find = selector => box.querySelector(selector);
  const board = find('.board'), goal = find('.goal'), status = find('[role=status]');
  const undo = find('.undo'), next = find('.another'), result = find('.result');
  const single = goal.textContent;
  const draw = field(board, 4, select), starts = rounds(boards);
  let turn = 0, queens;

  function show(message, by = [], trail = []) {
    const done = queens.length === 4;
    draw(queens, by);
    [...board.children].forEach((cell, i) => {
      cell.classList.toggle('trail', trail.includes(i));
      cell.classList.toggle('returned', queens.slice(starts[turn].length).includes(i));
    });
    undo.disabled = queens.length === starts[turn].length;
    result.hidden = next.hidden = !done;
    if (!done && starts[turn].length === 2) {
      const count = queens.length === 2 ? 'Two queens are missing.' : 'One queen is missing.';
      message = message ? message + ' ' + count : count;
    }
    status.textContent = message;
  }
  function select(i) {
    if (queens.length === 4) return next.focus();
    if (queens.includes(i)) return show('A queen is already in ' + place(i, 4) + '.');
    const by = attackers(queens, i, 4);
    if (by.length) return show('The queen in ' + place(by[0], 4) + ' attacks ' + place(i, 4) + '.', [by[0]], trace(i, by[0]));
    queens.push(i);
    if (queens.length === 4) {
      show('All four are safe!');
      next.focus();
    } else {
      show(safe(queens, 4).length ? '' : 'No safe square remains. Undo this move and try again.');
    }
  }
  function start() {
    queens = [...starts[turn]];
    goal.textContent = queens.length === 3
      ? single
      : 'Finish the board so no two queens share a row, column or diagonal.';
    show('');
  }
  undo.addEventListener('click', () => {
    if (queens.length === starts[turn].length) return;
    const i = queens.pop();
    show('Queen taken back from ' + place(i, 4) + '.');
    board.children[i].focus();
  });
  next.addEventListener('click', () => {
    turn = (turn + 1) % starts.length;
    start();
    board.firstElementChild.focus();
  });
  start();
  find('.paper').hidden = true;
  find('.play').hidden = false;
}
