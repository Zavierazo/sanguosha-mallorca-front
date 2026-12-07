import type { TournamentRounds } from "../data/types";
import { gameScoreVacio, playerScoreVacio } from "./rawDataPantalla";
import type { GameScore, PlayerScore } from "./tipos";

/*
 * La parte sin estado de 🏆 Continue Tournament y de cambiar el orden de
 * asiento (Ranking.tsx, `handleTournamentOrder` y `handleRestoreOriginalOrder`).
 */

/**
 * Las rondas ya jugadas de un torneo, como matriz ronda x jugador en el orden
 * de asiento `orden`, más el nivel y el ranked de cada ronda.
 *
 * Las celdas que vienen de la base de datos se marcan `imported` (no se
 * reenvían al guardar: ver `buildFilas`) y vivas, porque la BD no guarda quién
 * sobrevivió. La de un jugador que no estaba en esa ronda sale vacía y sin la
 * marca.
 *
 * Ojo, fallo conocido y sin arreglar aquí: una ronda que falta en `datos`
 * (torneo con huecos) se salta, así que las siguientes quedan una posición
 * antes de la que les toca.
 */
export function rondasDeTorneo(
  datos: TournamentRounds,
  orden: string[]
): { playerScores: PlayerScore[][]; gameScores: GameScore[] } {
  // Crear matriz de puntuaciones para los jugadores actuales
  const maxRound = Math.max(...Array.from(datos.keys()));
  const importedScores: PlayerScore[][] = [];
  const importedGameScores: GameScore[] = [];

  for (let round = 1; round <= maxRound; round++) {
    const roundData = datos.get(round);
    if (roundData) {
      // Nivel y ranked son de la partida: el mismo en todas sus celdas.
      const unaCelda = roundData.values().next().value;
      // Sin mayúsculas, como `claveDeMesa`: la mesa casa con el torneo aunque
      // un nombre esté escrito de otra forma (la BD es citext), y entonces la
      // celda tiene que encontrar igualmente su columna.
      const porNombre = new Map(
        Array.from(roundData, ([nombre, celda]) => [normalizarNombre(nombre), celda])
      );
      const roundScores: PlayerScore[] = orden.map(player => {
        const playerData = porNombre.get(normalizarNombre(player));
        if (playerData) {
          return {
            role: playerData.role,
            score: playerData.score,
            alive: true, // Por defecto, asumimos que están vivos
            winner: playerData.winner,
            imported: true, // Ya está en la base de datos: no reenviarla
            // El personaje ya está guardado y no se reenvía (v_games no lo trae).
            personaje: null,
            excelIdPersonaje: null,
          };
        }
        // Marcar como no importado
        return playerScoreVacio();
      });
      importedScores.push(roundScores);

      // GameScore de la ronda ya jugada. Su nivel y su ranked son los que
      // heredará la ronda siguiente al abrir el modal.
      importedGameScores.push({
        ...gameScoreVacio(),
        nivel: unaCelda?.nivel ?? null,
        isRanked: unaCelda?.isRanked ?? null,
      });
    }
  }

  return { playerScores: importedScores, gameScores: importedGameScores };
}

/** Un nombre de jugador como lo compara la BD (citext) y `claveDeMesa`. */
function normalizarNombre(nombre: string): string {
  return nombre.trim().toLowerCase();
}

/**
 * El orden de asiento del torneo para la mesa de ahora: los jugadores de
 * `mesa` colocados como en `ordenOriginal` (el del torneo en la BD), con la
 * grafía de `mesa`, que es la que usan las columnas de la tabla.
 *
 * Se casa sin mayúsculas porque así casa `claveDeMesa` la mesa con el torneo.
 * Cada jugador de la mesa se usa una vez; los del torneo que no están en la
 * mesa se saltan.
 */
export function ordenDelTorneo(ordenOriginal: readonly string[], mesa: readonly string[]): string[] {
  const libres = [...mesa];
  const orden: string[] = [];
  for (const jugador of ordenOriginal) {
    const k = normalizarNombre(jugador);
    const i = libres.findIndex((m) => normalizarNombre(m) === k);
    if (i >= 0) orden.push(libres.splice(i, 1)[0]);
  }
  return orden;
}

/**
 * Las mismas puntuaciones con las columnas en `ordenNuevo`: cada columna se
 * mueve con su jugador. Se usa con los mismos nombres en otro orden; un
 * nombre que no esté en `ordenActual` daría una celda `undefined`.
 */
export function reordenarPorNombre(
  scores: PlayerScore[][],
  ordenActual: string[],
  ordenNuevo: string[]
): PlayerScore[][] {
  const currentIndexMap = new Map(ordenActual.map((player, index) => [player, index]));
  return scores.map(round =>
    ordenNuevo.map(player => round[currentIndexMap.get(player)!])
  );
}
