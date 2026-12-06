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
      const roundScores: PlayerScore[] = orden.map(player => {
        const playerData = roundData.get(player);
        if (playerData) {
          return {
            role: playerData.role,
            score: playerData.score,
            alive: true, // Por defecto, asumimos que están vivos
            winner: playerData.winner,
            imported: true // Ya está en la base de datos: no reenviarla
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
