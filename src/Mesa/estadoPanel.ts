/** Qué hoja del panel está abierta (null: ninguna). */
export type Vista = "identificar" | "mio" | "gestionar" | "fondo" | null;

/*
 * MesaPage desmonta el panel (PanelMesaCompartida) mientras hay una ficha
 * abierta. Para que al volver atrás siga abierta la misma hoja, con el
 * carrusel en la misma carta y las mismas cartas ocultas, se apunta en
 * sessionStorage justo antes de abrir la ficha.
 *
 * v2 (2026-12-07): añade `ocultas`. Lo de la v1 se ignora: sólo se pierde la
 * hoja abierta de una pestaña que ya estuviera abierta al publicar.
 */
const CLAVE_PANEL = "mesaPanel-v2";
export interface EstadoPanel {
  mesaId: string;
  vista: Vista;
  carta: number | null;
  /** Las cartas que he quitado del carrusel (sólo en este móvil). */
  ocultas: number[];
}

const VISTAS: readonly Vista[] = ["identificar", "mio", "gestionar", "fondo", null];

const esId = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0;

/**
 * El estado guardado de `mesaId`, o null si no hay o no tiene la forma
 * esperada. Defensivo a propósito: `vista` abre una hoja (una desconocida
 * salía como "Gestionar mesa" vacía) y `carta` acaba en un selector CSS del
 * carrusel, donde un texto con comillas lanza y tumba la pantalla.
 */
export function parsearEstadoPanel(texto: string | null, mesaId: string): EstadoPanel | null {
  if (!texto) return null;
  let crudo: unknown;
  try {
    crudo = JSON.parse(texto);
  } catch {
    return null;
  }
  if (typeof crudo !== "object" || crudo === null) return null;
  const { mesaId: id, vista, carta, ocultas } = crudo as Record<string, unknown>;
  if (id !== mesaId) return null;
  if (!VISTAS.includes(vista as Vista)) return null;
  if (carta !== null && !esId(carta)) return null;
  if (!Array.isArray(ocultas) || !ocultas.every(esId)) return null;
  return {
    mesaId,
    vista: vista as Vista,
    carta: carta as number | null,
    ocultas: Array.from(new Set(ocultas)),
  };
}

export function leerEstadoPanel(mesaId: string): EstadoPanel | null {
  try {
    return parsearEstadoPanel(window.sessionStorage.getItem(CLAVE_PANEL), mesaId);
  } catch {
    return null;
  }
}

export function guardarEstadoPanel(estado: EstadoPanel): void {
  try {
    window.sessionStorage.setItem(CLAVE_PANEL, JSON.stringify(estado));
  } catch {
    // Sin almacenamiento: al volver de la ficha la hoja sale cerrada.
  }
}

/**
 * Qué cartas de la mano enseña el carrusel (mesa automática). Ocultar es sólo
 * de este móvil, para descartar hasta quedarse con las finalistas; la mano de
 * la BD no cambia.
 *
 * - La carta elegida se ve siempre, aunque estuviera oculta (se pudo elegir
 *   desde otro navegador) y no se puede ocultar.
 * - Siempre queda al menos una a la vista: no se oculta la última, y si la
 *   mano cambia y todas las que quedan estaban ocultas, se ven todas.
 * - Una oculta que ya no está en la mano (el rey se quedó esa carta y me tocó
 *   otra) no cuenta en `numOcultas`.
 */
export function cartasDelCarrusel<T extends { personaje: { excelId: number } }>(
  cartas: readonly T[],
  ocultas: readonly number[],
  elegida: number | null
): { visibles: T[]; numOcultas: number; puedeOcultar: (excelId: number) => boolean } {
  const quitadas = new Set(ocultas);
  const filtradas = cartas.filter(
    (c) => c.personaje.excelId === elegida || !quitadas.has(c.personaje.excelId)
  );
  // Si la mano cambió y sólo quedan ocultas, se enseñan todas.
  const visibles = filtradas.length > 0 ? filtradas : [...cartas];
  return {
    visibles,
    numOcultas: cartas.length - visibles.length,
    puedeOcultar: (excelId) => excelId !== elegida && visibles.length > 1,
  };
}
