/*
 * ¿Esta mesa ya ha jugado un torneo junta? Antes se recorrían los ~1000
 * torneos ordenando la lista de jugadores de cada uno en cada comprobación;
 * ahora se ordenan una vez al llegar los torneos y cada comprobación es una
 * búsqueda en un Map.
 *
 * Dos reglas del código anterior que se conservan tal cual:
 * - Si varios torneos tienen la misma mesa, cuenta el PRIMERO de la lista (el
 *   `find` de antes). bd-postgres documenta que la web casa la mesa con el
 *   primer torneo que coincida.
 * - Se comparan los nombres tal cual, distinguiendo mayúsculas, con el orden
 *   por defecto de `sort()`.
 */

/** La mesa como clave: los jugadores ordenados, sin importar el asiento. */
export function claveDeMesa(jugadores: readonly string[]): string {
  return jugadores.slice().sort().join("\u0000");
}

export function indiceTorneosPorMesa<T extends { jugadores: readonly string[] }>(
  torneos: readonly T[]
): Map<string, T> {
  const indice = new Map<string, T>();
  for (const torneo of torneos) {
    const clave = claveDeMesa(torneo.jugadores);
    if (!indice.has(clave)) indice.set(clave, torneo);
  }
  return indice;
}
