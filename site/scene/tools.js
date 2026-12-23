export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ramp = (t, a, b) => clamp((t - a) / (b - a));
export const ease = x => x * x * x * (x * (6 * x - 15) + 10);
export const mix = (a, b, x) => a + (b - a) * x;
