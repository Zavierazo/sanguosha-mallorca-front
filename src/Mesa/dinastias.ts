/**
 * Las dinastías que se eligen en la Mesa (`opcionesDinastia`). Las eligen los
 * personajes de dinastía `LE`, `DE` o `WEST` y los híbridos ("QUN&SHU",
 * "LE&DE"), éstos sólo entre sus dos partes.
 *
 * Regla del club: en partidas de nivel 9 o más se puede elegir JIN; en nivel 8
 * o menos (incluido el 6.5), no. Vale también para los híbridos ("JIN&WEI" a
 * nivel 8 sólo puede elegir WEI) y para su cambio tras la revelación
 * (`opcionesCambioDinastia`). La misma regla vive en
 * `public.elegir_dinastia()` (BD/migration/pg/37_mesas_dinastias_hibridas.sql),
 * con la misma lista de dinastías: si cambia aquí, cambiarla allí.
 */
export type DinastiaLE = "QUN" | "JIN" | "WU" | "SHU" | "WEI" | "LE" | "DE";

export const NIVEL_MINIMO_JIN = 9;

/** Las que eligen los LE, DE y WEST. */
const CINCO: DinastiaLE[] = ["QUN", "JIN", "WU", "SHU", "WEI"];
/** Todas las que puede tener un asiento: LE y DE, sólo de un híbrido "LE&DE". */
const TODAS: DinastiaLE[] = [...CINCO, "LE", "DE"];

/** Borde con que la Mesa pinta la dinastía (colores del cliente). */
export const COLOR_DINASTIA: Record<DinastiaLE, string> = {
  QUN: "#a8a9ad",
  JIN: "#7b2fbe",
  WU: "#1f9d3a",
  SHU: "#d42020",
  WEI: "#1f5fd4",
  LE: "#d4af37",
  DE: "#111111",
};

/** Las dinastías del Excel cuyas cartas eligen entre las cinco. */
const DINASTIAS_QUE_ELIGEN = ["LE", "DE", "WEST"];

const sinJinSiNoToca = (opciones: DinastiaLE[], nivel: number): DinastiaLE[] =>
  nivel >= NIVEL_MINIMO_JIN ? opciones : opciones.filter((d) => d !== "JIN");

/**
 * Entre qué dinastías elige en la Mesa una carta (columna `Dynasty` del Excel)
 * en una partida de ese nivel; [] si no elige.
 *
 *   * `LE`, `DE` y `WEST` (el valor exacto, sin distinguir mayúsculas): las
 *     cinco, en el orden de siempre.
 *   * Un híbrido de dos dinastías ("WEI&QUN"): sus dos partes, en el orden
 *     escrito. "LE&DE": LE o DE.
 *   * Lo demás (una dinastía normal, "LE&WEI", tres partes...): [].
 *
 * En los dos primeros casos JIN sólo a nivel 9 o más, así que "JIN&WEI" a
 * nivel 8 se queda con WEI (y no hay nada que alternar).
 *
 * Vive aquí y no en ../data/personajes.ts porque ése es el lector del Excel,
 * que corre al compilar: importarlo desde la web metería read-excel-file en
 * lo que descarga el navegador.
 */
export function opcionesDinastia(
  dinastia: string | null | undefined,
  nivel: number
): DinastiaLE[] {
  if (DINASTIAS_QUE_ELIGEN.includes(claveDinastia(dinastia))) return sinJinSiNoToca(CINCO, nivel);
  const partes = separarHibrida(dinastia);
  if (partes === null || partes[0] === partes[1]) return [];
  const reales = partes.every((p) => (CINCO as string[]).includes(p));
  const leDe = partes.every((p) => p === "LE" || p === "DE");
  return reales || leDe ? sinJinSiNoToca(partes as DinastiaLE[], nivel) : [];
}

/**
 * La carta elige dinastía en la Mesa a algún nivel (`opcionesDinastia`). En
 * la BD es la columna `es_le` de la carta del asiento, que quiere decir "elige
 * dinastía" (también para los híbridos, sin script nuevo).
 */
export function pideDinastia(dinastia: string | null | undefined): boolean {
  return opcionesDinastia(dinastia, Infinity).length > 0;
}

/**
 * A qué dinastías puede cambiar una carta con la mesa ya revelada (decisión
 * del cliente: hay híbridos que durante la partida pasan a cualquier
 * dinastía). [] si no cambia.
 *
 *   * Un híbrido de dos dinastías normales ("QUN&SHU", "JIN&WEI"): las cinco,
 *     con JIN sólo a nivel 9 o más (la regla de siempre; la BD la aplica).
 *   * "LE&DE": LE o DE, nada más.
 *   * LE, DE, WEST y lo demás: [] (siguen bloqueadas tras la revelación).
 *
 * Contiene siempre lo que `opcionesDinastia` ofrece antes de revelar: la
 * dinastía elegida sale marcada entre los botones del cambio.
 */
export function opcionesCambioDinastia(
  dinastia: string | null | undefined,
  nivel: number
): DinastiaLE[] {
  const partes = separarHibrida(dinastia);
  if (partes === null || partes[0] === partes[1]) return [];
  if (partes.every((p) => (CINCO as string[]).includes(p))) return sinJinSiNoToca(CINCO, nivel);
  if (partes.every((p) => p === "LE" || p === "DE")) return opcionesDinastia(dinastia, nivel);
  return [];
}

export function esDinastiaLEValida(valor: unknown): valor is DinastiaLE {
  return typeof valor === "string" && (TODAS as string[]).includes(valor);
}

/** La celda `Dynasty` normalizada: recortada y en mayúsculas ("" si vacía). */
export const claveDinastia = (d: string | null | undefined): string =>
  (d ?? "").trim().toUpperCase();

/**
 * Las dos dinastías de una híbrida ("QUN&SHU", "qun & shu", "LE&DE"), en
 * el orden escrito y normalizadas; null si la celda no es una híbrida de
 * exactamente dos partes no vacías separadas por & (entonces se trata tal cual).
 */
export function separarHibrida(dinastia: string | null | undefined): [string, string] | null {
  const partes = claveDinastia(dinastia).split("&").map((p) => p.trim());
  if (partes.length !== 2 || partes.some((p) => p === "")) return null;
  return [partes[0], partes[1]];
}

/** Todos los personajes son JIN con stealth: su dinastía se sabe sin ver la carta. */
const DINASTIA_STEALTH: DinastiaLE = "JIN";

/**
 * La dinastía del borde de un asiento del círculo, o null (sin borde).
 *
 *   * La elegida por una carta que elige dinastía (LE, DE, WEST o híbrida; ya
 *     visible: la BD sólo la manda tras la revelación) manda siempre, con el
 *     interruptor encendido o apagado.
 *   * Apagado ("Mostrar la dinastía de todos" en Gestionar), nada más.
 *   * Encendido: un stealth sin revelar es JIN; una carta a la vista que no
 *     elige dinastía, la del Excel. Una que elige y aún no se ve la elegida,
 *     sin borde. Pendiente y "elegido" tampoco: no se ve la carta.
 */
export function dinastiaBordeAsiento({
  estado,
  dinastiaElegida,
  dinastiaCarta,
  mostrarTodas,
}: {
  estado: "pendiente" | "listo" | "stealth" | "carta";
  dinastiaElegida: DinastiaLE | null;
  dinastiaCarta: string | null | undefined;
  mostrarTodas: boolean;
}): DinastiaLE | null {
  if (dinastiaElegida) return dinastiaElegida;
  if (!mostrarTodas) return null;
  if (estado === "stealth") return DINASTIA_STEALTH;
  if (estado !== "carta" || pideDinastia(dinastiaCarta)) return null;
  // Una "híbrida" con las dos partes iguales ("QUN&QUN") es esa dinastía.
  const partes = separarHibrida(dinastiaCarta);
  const d = partes && partes[0] === partes[1] ? partes[0] : claveDinastia(dinastiaCarta);
  return (CINCO as string[]).includes(d) ? (d as DinastiaLE) : null;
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
