function prefiereMenosMovimiento(): boolean {
  return (
    typeof window.matchMedia !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Un temblor corto y único del formulario ante un error; solo `transform`, nunca con movimiento reducido. */
export function sacudirFormulario(elemento: Element | null) {
  if (!elemento || typeof elemento.animate !== 'function' || prefiereMenosMovimiento()) {
    return;
  }
  elemento.animate(
    [
      { transform: 'translateX(0)' },
      { transform: 'translateX(-6px)' },
      { transform: 'translateX(5px)' },
      { transform: 'translateX(-3px)' },
      { transform: 'translateX(2px)' },
      { transform: 'translateX(0)' },
    ],
    { duration: 360, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
  );
}
