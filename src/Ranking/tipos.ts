/*
 * Los tipos de la partida que se apunta en Ranking: una celda por jugador y
 * ronda (`PlayerScore`), los datos de cada ronda (`GameScore`) y los torneos
 * ya guardados (`TournamentData`).
 *
 * Viven aquí y no en Ranking.tsx para que la lógica que los usa (crearTorneo,
 * borrador, rawDataPantalla, datosRonda, mesaRonda...) no dependa de un
 * fichero de componente. Se guardan tal cual en localStorage
 * (`playerScore-v4`, `gameScore-v4`): cambiar su forma obliga a subir la
 * versión de las dos claves a la vez (ver Ranking.tsx).
 */

export interface PlayerScore {
  role: string | null;
  score: number;
  alive: boolean;
  winner: boolean;
  /**
   * La fila viene de un torneo ya guardado, no de esta sesión.
   *
   * `buildFilas` las excluye del envío, y sólo 🏆 Continue Tournament las marca.
   * De ahí que continuar un torneo tenga que pasar por ese botón.
   */
  imported?: boolean;
  /**
   * Personaje que llevaba en esta ronda, o null/ausente si no se apuntó.
   *
   * Opcional en el tipo porque `playerScores` se guarda en localStorage y lo que
   * hubiera guardado antes de existir el campo no lo trae. Las filas importadas
   * de un torneo ya guardado tampoco: su personaje ya está en la base de datos y
   * no se reenvía.
   *
   * Sólo para mostrar: lo que se guarda es `excelIdPersonaje`.
   */
  personaje?: string | null;
  /**
   * `excelID` de characters.xlsm (`Personaje.excelId`) del personaje elegido.
   * Al guardar, `buildFilas` la traduce con el catálogo cargado a los seis
   * campos de la carta (codigo, servidor, expansion, version, nombre, nivel).
   * Sin comprobar el nombre, a propósito: el Excel no cambia entre elegir y
   * guardar. Si cambiara, se guardaría la carta que ahora ocupa esa fila.
   */
  excelIdPersonaje?: number | null;
}
export interface GameScore {
  winner: string | null;
  loyalDeathOnLastRebelDeath: number;
  spyRebelKilled: number;
  spyFinalDuel: boolean;
  spyFinalTrio: boolean;
  /**
   * Con dos espías y victoria del espía, si el espía muerto llegó al trío
   * final (rey + espía + espía): le suma puntos (ver puntos.ts). Opcional
   * porque las rondas guardadas antes (`gameScore-v4`) no lo traen; undefined
   * es no. No viaja en el Raw Data (decisión del cliente).
   */
  spyDeadFinalTrio?: boolean;
  /*
   * Con dos espías y victoria del Rey o de los rebeldes, los bonus de cada
   * espía (ver `DatosAdicionales` en ../RankingModal/puntos.ts): quién llegó al
   * duelo final, quién al trío final y cuántos rebeldes mató cada uno.
   * Opcionales por lo mismo que `spyDeadFinalTrio`: sin ellos, reabrir la
   * ronda vuelve a preguntar. Tampoco viajan en el Raw Data.
   */
  espiaDueloFinal?: string | null;
  trioFinalPorEspia?: Record<string, boolean>;
  rebeldesMatadosPorEspia?: Record<string, number>;
  /**
   * `partidas.nivel` de esta ronda: lo elige el modal y va tal cual a la base
   * de datos. Null mientras la ronda no se ha enviado con Submit. Es de cada
   * ronda y no de la sesión: alguien puede subir de nivel a mitad del torneo.
   */
  nivel: number | null;
  /** `partidas.is_ranked` de esta ronda. Null mientras no se ha enviado. */
  isRanked: boolean | null;
}

/** Un torneo ya guardado, para avisar de mesa repetida y continuarlo. */
export interface TournamentData {
  torneoId: string;
  jugadores: string[];
  jugadoresOrdenOriginal: string[];
  maxNumPartida: number;
  numJugadores: number;
  isCompleted: boolean;
  scoringSystem: string | null;
}
