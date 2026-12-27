// One step in Goodman's count. Each pair has exactly one red end in this list.
export function tally(lines) {
  const red = [], blue = [];
  lines.forEach((isRed, i) => (isRed ? red : blue).push('ABCDE'[i]));
  const pairs = red.flatMap(a => blue.map(b => a + '–' + b));
  return {red: red.length, blue: blue.length, pairs};
}

export function pairs() {
  const open = document.querySelector('[data-opens=try-triangles-pairs]');
  const box = document.querySelector('#try-triangles-pairs');
  if (!open || !box?.showModal) return;
  const buttons = box.querySelectorAll('.fan button'), paths = box.querySelectorAll('.fan path');
  let lines;
  function paint() {
    buttons.forEach((button, i) => {
      const colour = lines[i] ? 'red' : 'blue';
      button.setAttribute('aria-label', 'Line ' + button.textContent + ', ' + colour + ', switch colour');
      button.dataset.colour = colour;
      paths[i].setAttribute('class', 'spoke ' + colour);
    });
    const {red, blue, pairs} = tally(lines);
    box.querySelector('.pair-total b').textContent = red + ' red × ' + blue + ' blue = ' + pairs.length + ' pairs';
    box.querySelector('.pair-total p').textContent = pairs.join(', ') || 'Try both colours.';
  }
  function reset() {
    lines = [true, false, false, false, false];
    paint();
  }
  buttons.forEach((button, i) => button.addEventListener('click', () => {
    lines[i] = !lines[i];
    paint();
  }));
  box.querySelector('.again').addEventListener('click', reset);
  box.querySelector('.close').addEventListener('click', () => box.close());
  box.addEventListener('close', () => open.focus());
  open.addEventListener('click', () => box.showModal());
  reset();
  open.hidden = false;
}
