/*
 * ¿Esta mesa ya ha jugado un torneo junta? Antes se recorrían los ~1000
 * torneos ordenando la lista de jugadores de cada uno en cada comprobación;
 * ahora se ordenan una vez al llegar los torneos y cada comprobación es una
 * búsqueda en un Map.
 *
 * Si varios torneos tienen la misma mesa, cuenta el PRIMERO de la lista (el
 * `find` de antes). bd-postgres documenta que la web casa la mesa con el
 * primer torneo que coincida.
 *
 * Los nombres se comparan sin mayúsculas (y sin espacios a los lados), como
 * la BD, donde `jugadores.nombre` es citext: "AliG" y "Alig" son el mismo
 * jugador. Continue Tournament casa con la misma regla (ver `ordenDelTorneo`
 * y `rondasDeTorneo` en ./continuarTorneo.ts).
 */

/**
 * La mesa como clave: los jugadores en minúsculas y ordenados, sin importar el
 * asiento ni la grafía.
 */
export function claveDeMesa(jugadores: readonly string[]): string {
  return jugadores
    .map((j) => j.trim().toLowerCase())
    .sort()
    .join("\u0000");
}

/** A qué mesa y a qué torneo va un guardado. */
export interface DestinoGuardado {
  jugadores: readonly string[];
  /** null: torneo nuevo. */
  torneoId: number | null;
}

/**
 * ¿Sigue la pantalla en la mesa y el torneo a los que se mandó un guardado?
 *
 * Guardar puede tardar hasta 20 s y, mientras, se puede cambiar de jugadores o
 * importar otro Raw Data. Si la respuesta apuntara entonces su torneo como el
 * continuado (./torneoContinuado.ts), las rondas de la mesa nueva irían a un torneo que
 * no es el suyo. Reordenar o cambiar mayúsculas no es otra mesa (`claveDeMesa`);
 * otro torneo de destino sí, aunque los jugadores sean los mismos.
 */
export function mismoDestino(enviado: DestinoGuardado, actual: DestinoGuardado): boolean {
  return (
    enviado.torneoId === actual.torneoId &&
    claveDeMesa(enviado.jugadores) === claveDeMesa(actual.jugadores)
  );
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
