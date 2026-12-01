import type { DinastiaLE } from "./dinastias";

/**
 * Un asiento tal como lo pinta MesaPage. Lo construye `asientosParaPintar`
 * (estadoMesa.ts) a partir de la Mesa compartida.
 */
export interface AsientoMesa {
  jugadorId: string;
  /** La carta, si se puede ver; null si está pendiente, sin revelar o stealth. */
  excelIdPersonaje: number | null;
  estado: "pendiente" | "listo" | "stealth" | "carta";
  /** Dinastía elegida por un personaje LE, ya visible para todos. */
  dinastia: DinastiaLE | null;
  esRey: boolean;
  /** Posición en la mesa guardada (antes de rotar por el rey). */
  posicion: number;
}

export function posicionAsiento(
  indice: number,
  total: number,
  anchoAsiento = 16,
  indicePerspectiva: number | null = null
): { x: number; y: number } {
  const indiceRelativo =
    indicePerspectiva === null
      ? indice
      : (indice - indicePerspectiva + total) % total;
  const angulo =
    (indicePerspectiva === null ? -Math.PI / 2 : Math.PI / 2) -
    (2 * Math.PI * indiceRelativo) / total;
  const radioHorizontal = Math.min(42, 48 - anchoAsiento / 2);
  return {
    x: 50 + radioHorizontal * Math.cos(angulo),
    y: 50 + 40 * Math.sin(angulo),
  };
}

/** Añade `?ficha=<excelId>` (la ficha abierta) conservando el resto del search. */
export function crearSearchFicha(search: string, excelIdPersonaje: number): string {
  const parametros = new URLSearchParams(search);
  parametros.set("ficha", String(excelIdPersonaje));
  return `?${parametros.toString()}`;
}

export function leerExcelIdFicha(search: string): number | null {
  const valor = new URLSearchParams(search).get("ficha");
  if (valor === null || !/^\d+$/.test(valor)) return null;
  const fila = Number(valor);
  return Number.isSafeInteger(fila) && fila > 0 ? fila : null;
}

/**
 * Dada la mesa ya orientada (asientos en orden de juego) y la carta de la ficha
 * abierta, devuelve la `excelIdPersonaje` del siguiente asiento navegable en
 * orden circular, saltando los asientos sin carta visible
 * (`excelIdPersonaje === null`: pendientes, sin revelar y stealth).
 *
 * El punto de partida es el primer asiento cuyo `excelIdPersonaje` coincide con
 * `excelIdActual`. El siguiente asiento puede tener la misma carta (dos
 * jugadores con el mismo personaje): es un salto válido a otra posición de la
 * mesa. Sólo se devuelve `null` cuando no hay ningún OTRO asiento navegable al
 * que ir: la carta actual no está en la mesa, o es el único asiento con carta.
 */
export function siguienteExcelIdFicha(
  asientos: AsientoMesa[],
  excelIdActual: number
): number | null {
  const total = asientos.length;
  const indicePartida = asientos.findIndex(
    (asiento) => asiento.excelIdPersonaje === excelIdActual
  );
  if (indicePartida < 0) return null;

  for (let paso = 1; paso <= total; paso += 1) {
    const indice = (indicePartida + paso) % total;
    if (indice === indicePartida) break;
    const fila = asientos[indice].excelIdPersonaje;
    if (fila !== null) return fila;
  }
  return null;
}

export function quitarExcelIdFicha(search: string): string {
  const parametros = new URLSearchParams(search);
  parametros.delete("ficha");
  const resultado = parametros.toString();
  return resultado ? `?${resultado}` : "";
}
