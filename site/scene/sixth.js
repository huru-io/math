// The outer dots have no single-colour triangle. Check pairs of lines to 6.
export function matches(red) {
  const found = [];
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) {
    const neighbours = j - i === 1 || j - i === 4;
    if (red[i] === neighbours && red[j] === neighbours) found.push([i, j]);
  }
  return found;
}

export function sixth() {
  const box = document.querySelector('.sixth');
  if (!box) return;
  const one = selector => box.querySelector(selector);
  const lines = [...one('.spokes').children];
  const outline = one('.outline'), list = one('.traces');
  const point = i => lines[i].getAttribute('x2') + ' ' + lines[i].getAttribute('y2');
  const red = lines.map(() => true);
  const buttons = lines.map((_, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = i + 1;
    button.onclick = () => { red[i] = !red[i]; draw(); };
    one('.fan').append(button);
    return button;
  });

  function draw() {
    outline.removeAttribute('d');
    buttons.forEach((button, i) => {
      const colour = red[i] ? 'red' : 'blue';
      lines[i].setAttribute('class', colour);
      button.dataset.colour = colour;
      button.setAttribute('aria-label', (i + 1) + ' to 6, ' + colour + '. Switch colour');
    });
    const found = matches(red);
    one('[role=status]').textContent = found.length + ' single-colour triangles' +
      (found.length === 2 ? ' · Minimum reached!' : '');
    one('.won').hidden = found.length !== 2;
    list.replaceChildren();
    for (const [i, j] of found) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'pill';
      button.textContent = [i + 1, j + 1, 6].join('–') + (red[i] ? ' red' : ' blue');
      button.setAttribute('aria-pressed', 'false');
      button.onclick = () => {
        const active = button.getAttribute('aria-pressed') === 'true';
        for (const other of list.children) other.setAttribute('aria-pressed', 'false');
        button.setAttribute('aria-pressed', String(!active));
        outline.setAttribute('d', active ? '' : 'M160 160L' + point(i) + 'L' + point(j) + 'Z');
      };
      list.append(button);
    }
  }

  one('.reset').onclick = () => { red.fill(true); draw(); buttons[0].focus(); };
  one('.labels').remove();
  one('.paper').hidden = true;
  one('.hint').hidden = one('.play').hidden = false;
  draw();
}
