/*
 * Los tipos de la partida que se apunta en Ranking: una celda por jugador y
 * ronda (`PlayerScore`), los datos de cada ronda (`GameScore`) y los torneos
 * ya guardados (`TournamentData`).
 *
 * Viven aquí y no en Ranking.tsx para que la lógica que los usa (crearTorneo,
 * borrador, rawDataPantalla, datosRonda, mesaRonda...) no dependa de un
 * fichero de componente. Se guardan tal cual en localStorage
 * (`playerScore-v5`, `gameScore-v5`): cambiar su forma obliga a subir la
 * versión de las claves de la partida en curso a la vez (ver Ranking.tsx).
 */

export interface PlayerScore {
  role: string | null;
  score: number;
  alive: boolean;
  winner: boolean;
  /**
   * La fila ya está en la base de datos: la trajo 🏆 Continue Tournament o se
   * acaba de guardar (`marcarGuardadas`). `buildFilas` y el Raw Data la
   * excluyen, así que el siguiente guardado lleva sólo las rondas nuevas.
   */
  imported: boolean;
  /**
   * Nombre del personaje que llevaba en esta ronda, o null si no se apuntó.
   * Las filas importadas de un torneo ya guardado no lo traen: su personaje ya
   * está en la base de datos y no se reenvía.
   *
   * Sólo para mostrar, pero hace falta para guardar: `emparejarFilas` descarta
   * `excelIdPersonaje` si la fila no tiene también el nombre.
   */
  personaje: string | null;
  /**
   * `excelID` de characters.xlsm (`Personaje.excelId`) del personaje elegido,
   * o null. Al guardar, `buildFilas` lo traduce con el catálogo cargado a la
   * carta: los cinco campos de su clave (codigo, servidor, expansion, version,
   * nombre) y el `excel_id`.
   */
  excelIdPersonaje: number | null;
}
export interface GameScore {
  winner: string | null;
  loyalDeathOnLastRebelDeath: number;
  spyRebelKilled: number;
  spyFinalDuel: boolean;
  spyFinalTrio: boolean;
  /**
   * Con dos espías y victoria del espía, si el espía muerto llegó al trío
   * final (rey + espía + espía): le suma puntos (ver puntos.ts). No viaja en
   * el Raw Data (decisión del cliente).
   */
  spyDeadFinalTrio: boolean;
  /*
   * Con dos espías y victoria del Rey o de los rebeldes, los bonus de cada
   * espía (ver `DatosAdicionales` en ../RankingModal/puntos.ts): quién llegó al
   * duelo final, quién al trío final y cuántos rebeldes mató cada uno.
   * Opcionales porque sólo existen en las rondas con dos espías (los completa
   * `datosConEspias`). Tampoco viajan en el Raw Data.
   */
  espiaDueloFinal?: string | null;
  trioFinalPorEspia?: Record<string, boolean>;
  rebeldesMatadosPorEspia?: Record<string, number>;
  /*
   * Sistema 2011 (`killsPorJugador`): las kills de cada jugador, por nombre, y
   * el rebelde que mató al Rey (o "None"). Opcionales porque sólo existen en
   * las rondas de ese sistema. No viajan en el Raw Data (decisión del
   * cliente): reabrir una ronda importada las deja a 0.
   */
  killsPorJugador?: Record<string, number>;
  quienMatoAlRey?: string | null;
  /*
   * Sistema 2026 (ver `DatosAdicionales` en ../RankingModal/puntos.ts): la
   * protección de la primera ronda y los datos del espía, de la mesa o de cada
   * espía. Opcionales porque sólo existen en las rondas de ese sistema (y no
   * cambian la forma de lo guardado de antes). No viajan en el Raw Data: los
   * puntos ya van calculados.
   */
  firstRoundWin?: boolean;
  spyFinalStage?: string | null;
  loyalDeathOnSpyDeath?: number;
  rebelDeathOnSpyDeath?: number;
  spyLastFourLoyalDead?: boolean;
  faseFinalPorEspia?: Record<string, string>;
  lealesMuertosPorEspia?: Record<string, number>;
  rebeldesMuertosPorEspia?: Record<string, number>;
  ultimosCuatroPorEspia?: Record<string, boolean>;
  /**
   * `partidas.nivel` de esta ronda: lo elige el modal y va tal cual a la base
   * de datos. Null mientras la ronda no está apuntada. Es de cada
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
