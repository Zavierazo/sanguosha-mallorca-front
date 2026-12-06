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

export function leerEstadoPanel(mesaId: string): EstadoPanel | null {
  try {
    const e = JSON.parse(window.sessionStorage.getItem(CLAVE_PANEL) ?? "null") as EstadoPanel | null;
    return e && e.mesaId === mesaId ? e : null;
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
