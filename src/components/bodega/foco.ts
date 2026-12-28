/** Lleva el foco a un elemento que recién va a aparecer (tras guardar o abrir algo): espera hasta un segundo a que exista. */
export function enfoca(busca: () => HTMLElement | null | undefined, x?: FocusOptions, intentos = 60): void {
  requestAnimationFrame(() => {
    const n = busca();
    if (n?.checkVisibility()) n.focus(x);
    // Con una ventana todavía abierta el foco no entra: se vuelve a intentar.
    if (n && document.activeElement === n) return;
    if (intentos > 0) enfoca(busca, x, intentos - 1);
  });
}
