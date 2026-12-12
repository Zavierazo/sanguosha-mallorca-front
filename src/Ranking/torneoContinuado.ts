import { reglasDe } from "../RankingModal/sistemas";

/**
 * El torneo que continúa la pantalla y su sistema de puntuación, juntos en
 * `torneoContinuado-v1`. Sustituye al campo "Continuación de torneo" (y a
 * `lastTorneoId-v1`, que se abandona sin convertir): nadie lo escribe a mano.
 *
 * Lo ponen Continue Tournament (el torneo de la BD), guardar (el torneo que
 * devuelve `crear_torneo`) e importar un Raw Data (el `Torneo` y el `Sistema`
 * del texto). Se vacía donde la partida deja de ser la continuación de ese
 * torneo: cambiar los jugadores, Nueva partida, otro Raw Data sin torneo, y
 * Randomize o Restore tras Continue Tournament.
 *
 * El sistema decide con qué tablas puntúa el modal y qué `scoring_system` se
 * manda a `crear_torneo`, que lo compara con el del torneo. Sin torneo, el
 * sistema actual.
 */
export interface TorneoContinuado {
  torneoId: number;
  /** `torneo.scoring_system`, siempre uno con reglas (../RankingModal/sistemas.ts). */
  scoringSystem: string;
}

export const CLAVE_TORNEO_CONTINUADO = "torneoContinuado-v1";

/**
 * El torneo continuado, o null si no lo es: un id que no es un entero
 * positivo, o un sistema que el modal no sabe puntuar. Vale para lo leído del
 * navegador (puede estar roto o editado a mano) y para lo que llega de la BD.
 */
export function torneoContinuado(
  torneoId: unknown,
  scoringSystem: unknown
): TorneoContinuado | null {
  const id = typeof torneoId === "string" && /^\d+$/.test(torneoId) ? Number(torneoId) : torneoId;
  if (typeof id !== "number" || !Number.isInteger(id) || id <= 0) return null;
  if (typeof scoringSystem !== "string" || !reglasDe(scoringSystem)) return null;
  return { torneoId: id, scoringSystem };
}

/** Lo guardado en el navegador, comprobado (ver `torneoContinuado`). */
export function leerTorneoContinuado(guardado: unknown): TorneoContinuado | null {
  if (typeof guardado !== "object" || guardado === null) return null;
  const { torneoId, scoringSystem } = guardado as Record<string, unknown>;
  return torneoContinuado(torneoId, scoringSystem);
}
