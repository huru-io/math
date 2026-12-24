export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ramp = (t, a, b) => clamp((t - a) / (b - a));
export const ease = x => x * x * x * (x * (6 * x - 15) + 10);
export const mix = (a, b, x) => a + (b - a) * x;

/** Keeps room for the longest of these texts in a line of the page, at any width and font size: copies that are neither seen nor heard. */
export function room(line, texts) {
  line.append(...texts.map(text => {
    const copy = document.createElement('span');
    copy.className = 'room';
    copy.setAttribute('aria-hidden', 'true');
    copy.textContent = text;
    return copy;
  }));
}
