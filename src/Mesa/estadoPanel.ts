/** Qué hoja del panel está abierta (null: ninguna). */
export type Vista = "identificar" | "mio" | "gestionar" | null;

/*
 * MesaPage desmonta el panel (PanelMesaCompartida) mientras hay una ficha
 * abierta. Para que al volver atrás siga abierta la misma hoja (y el carrusel
 * en la misma carta), se apunta en sessionStorage justo antes de abrir la
 * ficha.
 */
const CLAVE_PANEL = "mesaPanel-v1";
export interface EstadoPanel {
  mesaId: string;
  vista: Vista;
  carta: number | null;
}

const VISTAS: readonly Vista[] = ["identificar", "mio", "gestionar", null];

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
  const { mesaId: id, vista, carta } = crudo as Record<string, unknown>;
  if (id !== mesaId) return null;
  if (!VISTAS.includes(vista as Vista)) return null;
  if (carta !== null && !(Number.isSafeInteger(carta) && (carta as number) > 0)) return null;
  return { mesaId, vista: vista as Vista, carta: carta as number | null };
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
