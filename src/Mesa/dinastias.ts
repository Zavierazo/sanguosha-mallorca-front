/**
 * Las dinastías que puede elegir un personaje de dinastía `LE` en la Mesa.
 *
 * Regla del club: en partidas de nivel 9 o más se puede elegir JIN; en nivel 8
 * o menos (incluido el 6.5), no. La misma regla vive en
 * `public.elegir_dinastia()` (BD/migration/pg/27_mesas.sql): si cambia aquí,
 * cambiarla allí.
 */
export type DinastiaLE = "QUN" | "JIN" | "WU" | "SHU" | "WEI";

export const NIVEL_MINIMO_JIN = 9;

const TODAS: DinastiaLE[] = ["QUN", "JIN", "WU", "SHU", "WEI"];

export function dinastiasLE(nivel: number): DinastiaLE[] {
  return nivel >= NIVEL_MINIMO_JIN ? TODAS : TODAS.filter((d) => d !== "JIN");
}

/** Borde con que la Mesa pinta la dinastía elegida (colores del cliente). */
export const COLOR_DINASTIA: Record<DinastiaLE, string> = {
  QUN: "#111111",
  JIN: "#e75480",
  WU: "#1f9d3a",
  SHU: "#d42020",
  WEI: "#1f5fd4",
};

/**
 * La dinastía `LE` (columna `Dynasty` del Excel) obliga a elegir dinastía.
 * Vive aquí y no en ../data/personajes.ts para que la Mesa no arrastre
 * read-excel-file al bundle principal (ese módulo se carga con import()).
 */
export function esDinastiaLE(dinastia: string | null | undefined): boolean {
  return dinastia?.trim().toUpperCase() === "LE";
}

export function esDinastiaLEValida(valor: unknown): valor is DinastiaLE {
  return typeof valor === "string" && (TODAS as string[]).includes(valor);
}
