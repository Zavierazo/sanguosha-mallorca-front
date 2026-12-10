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
  JIN: "#7b2fbe",
  WU: "#1f9d3a",
  SHU: "#d42020",
  WEI: "#1f5fd4",
};

/**
 * La dinastía `LE` (columna `Dynasty` del Excel) obliga a elegir dinastía.
 * Vive aquí y no en ../data/personajes.ts porque ése es el lector del Excel,
 * que corre al compilar: importarlo desde la web metería read-excel-file en
 * lo que descarga el navegador.
 */
export function esDinastiaLE(dinastia: string | null | undefined): boolean {
  return dinastia?.trim().toUpperCase() === "LE";
}

export function esDinastiaLEValida(valor: unknown): valor is DinastiaLE {
  return typeof valor === "string" && (TODAS as string[]).includes(valor);
}

/** La celda `Dynasty` normalizada: recortada y en mayúsculas ("" si vacía). */
export const claveDinastia = (d: string | null | undefined): string =>
  (d ?? "").trim().toUpperCase();

/**
 * Las dos dinastías de una híbrida ("QUN&SHU", "qun & shu", "JIN / WEI"), en
 * el orden escrito y normalizadas; null si la celda no es una híbrida de
 * exactamente dos partes no vacías (entonces se trata tal cual).
 */
export function separarHibrida(dinastia: string | null | undefined): [string, string] | null {
  const partes = claveDinastia(dinastia).split(/[&/]/).map((p) => p.trim());
  if (partes.length !== 2 || partes.some((p) => p === "")) return null;
  return [partes[0], partes[1]];
}

/** Todos los personajes son JIN con stealth: su dinastía se sabe sin ver la carta. */
const DINASTIA_STEALTH: DinastiaLE = "JIN";

/**
 * Las dinastías del borde de un asiento del círculo: null (sin borde), una o
 * dos (una híbrida: un color en cada mitad).
 *
 *   * La dinastía elegida por un LE (ya visible: la BD sólo la manda tras la
 *     revelación) manda siempre, con el interruptor encendido o apagado.
 *   * Apagado ("Mostrar la dinastía de todos" en Gestionar), nada más: lo de
 *     siempre.
 *   * Encendido: un stealth sin revelar es JIN; una carta a la vista, la
 *     dinastía del Excel (las partes sin color, como el LE de "LE&WEI", se
 *     descartan). Pendiente y "elegido" no llevan borde: no se ve la carta.
 */
export function dinastiasBordeAsiento({
  estado,
  dinastiaElegida,
  dinastiaCarta,
  mostrarTodas,
}: {
  estado: "pendiente" | "listo" | "stealth" | "carta";
  dinastiaElegida: DinastiaLE | null;
  dinastiaCarta: string | null | undefined;
  mostrarTodas: boolean;
}): DinastiaLE[] | null {
  if (dinastiaElegida) return [dinastiaElegida];
  if (!mostrarTodas) return null;
  if (estado === "stealth") return [DINASTIA_STEALTH];
  if (estado !== "carta") return null;
  const partes = separarHibrida(dinastiaCarta) ?? [claveDinastia(dinastiaCarta)];
  const dinastias = Array.from(new Set(partes.filter(esDinastiaLEValida)));
  return dinastias.length > 0 ? dinastias : null;
}

/**
 * Mostrar la dinastía de todos los personajes en el círculo (⚙️ Gestionar).
 * Preferencia de cada dispositivo, como el fondo: apagada por defecto y sin
 * clave cuando está apagada.
 */
export const CLAVE_MOSTRAR_DINASTIAS = "mesaDinastias-v1";

export function leerMostrarDinastias(): boolean {
  try {
    return window.localStorage.getItem(CLAVE_MOSTRAR_DINASTIAS) === "1";
  } catch {
    return false;
  }
}

export function escribirMostrarDinastias(mostrar: boolean): void {
  try {
    if (mostrar) window.localStorage.setItem(CLAVE_MOSTRAR_DINASTIAS, "1");
    else window.localStorage.removeItem(CLAVE_MOSTRAR_DINASTIAS);
  } catch {
    // Sin sitio o sin permiso: la preferencia dura lo que dure la pestaña.
  }
}
