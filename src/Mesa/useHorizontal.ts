import { useSyncExternalStore } from "react";

/** Misma consulta que usan las reglas `@media (orientation: landscape)` de Mesa.css. */
const CONSULTA_HORIZONTAL = "(orientation: landscape)";

function suscribirOrientacion(avisar: () => void): () => void {
  const consulta = window.matchMedia(CONSULTA_HORIZONTAL);
  consulta.addEventListener("change", avisar);
  return () => consulta.removeEventListener("change", avisar);
}

/** ¿Está el móvil en horizontal? Se actualiza al girarlo. */
export function useHorizontal(): boolean {
  return useSyncExternalStore(
    suscribirOrientacion,
    () => window.matchMedia(CONSULTA_HORIZONTAL).matches,
    () => false
  );
}
