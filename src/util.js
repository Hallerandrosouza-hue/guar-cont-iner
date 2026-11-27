// Utilidades pequenas: curvas e uma animação por tempo (substitui uma biblioteca de animação inteira).
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;

export const ease = {
  linear: (k) => k,
  outQuart: (k) => 1 - Math.pow(1 - k, 4),
  inQuart: (k) => k * k * k * k,
  inOutQuart: (k) => (k < 0.5 ? 8 * k * k * k * k : 1 - Math.pow(-2 * k + 2, 4) / 2),
  inOutCubic: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
  outBack: (k) => {
    const c1 = 1.2;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
  },
};

// animar(duração ms, curva, (k) => ...) → Promise
export function animar(dur, curva, fn) {
  return new Promise((res) => {
    const t0 = performance.now();
    const passo = (agora) => {
      const k = Math.min(1, (agora - t0) / dur);
      fn(curva(k));
      if (k < 1) requestAnimationFrame(passo);
      else res();
    };
    requestAnimationFrame(passo);
  });
}

export const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
