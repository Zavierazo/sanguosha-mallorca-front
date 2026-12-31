import { ESPIA_NO_GANADOR_2024, pointByNumberPlayers, type IPointsMap } from "./config";
import { puntos2011 } from "./config2011";
import { puntos2020 } from "./config2020";
import { puntos2021 } from "./config2021";
import { puntos2026 } from "./config2026";

/*
 * Los sistemas de puntuación (`torneo.scoring_system` en la BD) con los que el
 * modal de ronda sabe puntuar. Un torneo nuevo es siempre del sistema actual;
 * al continuar uno se puntúa con el suyo, y `crear_torneo` rechaza un envío con
 * otro sistema que el del torneo.
 *
 * En la BD hay cuatro: 2011-01-01, 2020-01-01, 2021-04-01 y 2024-01-01, y
 * los cuatro tienen tablas. El quinto, 2026-12-01 (./config2026.ts), es para
 * los torneos desde el 1 de enero de 2027. Un sistema nuevo: su tabla (como ./config2021.ts),
 * su página de reglas en public/docs y su entrada en SISTEMAS. El modal, la
 * mesa, el guardado y el Raw Data leen de aquí.
 */

export interface ReglasSistema {
  /** `torneo.scoring_system`, AAAA-MM-DD. */
  id: string;
  /** Cómo se nombra en los textos: el año. */
  nombre: string;
  /** Fórmulas y repartos por número de jugadores (de 5 a 10). */
  tabla: IPointsMap;
  /**
   * Con dos espías y victoria del espía, lo que cobra el muerto, por tamaño de
   * mesa. Sin fila cobra 0, y no se pregunta si llegó al trío final.
   */
  espiaNoGanador: Readonly<Record<number, { base: number; trio: number }>>;
  /** Dónde se consultan sus tablas. */
  reglamento: { href: string; texto: string };
  /**
   * Cada jugador suma sus kills (2011): el modal pregunta "Kills" en la fila
   * de cada jugador y, si ganan los rebeldes, quién mató al Rey.
   */
  killsPorJugador?: boolean;
  /**
   * Protección de la primera ronda (2026): si la partida acabó en la primera
   * ronda (`firstRoundWin`), cada ganador cobra estos puntos menos. Sin él, la
   * casilla no se pregunta ni resta nada.
   */
  proteccionPrimeraRonda?: number;
}

/** El sistema de los torneos nuevos. */
export const SISTEMA_ACTUAL = "2026-12-01";

const SISTEMAS: Readonly<Record<string, ReglasSistema>> = {
  // Para los torneos desde el 1 de enero de 2027. Pasa a ser el actual a mano
  // (decisión del cliente): cambiar SISTEMA_ACTUAL y publicar ese día o después.
  "2026-12-01": {
    id: "2026-12-01",
    nombre: "2026",
    tabla: puntos2026,
    // Con dos espías, el muerto que no gana cobra lo de 2024 (decisión del cliente).
    espiaNoGanador: ESPIA_NO_GANADOR_2024,
    reglamento: { href: "/docs/Puntuaciones_2026.html", texto: "Puntuaciones 2026" },
    proteccionPrimeraRonda: 5,
  },
  "2024-01-01": {
    id: "2024-01-01",
    nombre: "2024",
    tabla: pointByNumberPlayers,
    espiaNoGanador: ESPIA_NO_GANADOR_2024,
    reglamento: { href: "/docs/Puntuaciones_2024.html", texto: "Puntuaciones 2024" },
  },
  "2021-04-01": {
    id: "2021-04-01",
    nombre: "2021",
    tabla: puntos2021,
    espiaNoGanador: {},
    reglamento: { href: "/docs/Puntuaciones_2021.html", texto: "Puntuaciones 2021" },
  },
  "2020-01-01": {
    id: "2020-01-01",
    nombre: "2020",
    tabla: puntos2020,
    espiaNoGanador: {},
    reglamento: { href: "/docs/Puntuaciones_2020.html", texto: "Puntuaciones 2020" },
  },
  "2011-01-01": {
    id: "2011-01-01",
    nombre: "2011",
    tabla: puntos2011,
    // Con dos espías (mesas de 10) el que no gana cobra 0.
    espiaNoGanador: {},
    reglamento: { href: "/docs/Puntuaciones_2011.html", texto: "Puntuaciones 2011" },
    killsPorJugador: true,
  },
};

/** Las reglas de un sistema, o null si el modal no sabe puntuarlo. */
export function reglasDe(sistema: string | null | undefined): ReglasSistema | null {
  return (sistema && SISTEMAS[sistema]) || null;
}

/** Las del sistema actual. */
export const REGLAS_ACTUALES: ReglasSistema = SISTEMAS[SISTEMA_ACTUAL];

/** Los sistemas con reglas, el actual primero. */
export const SISTEMAS_CON_REGLAS: readonly string[] = [
  SISTEMA_ACTUAL,
  ...Object.keys(SISTEMAS).filter((id) => id !== SISTEMA_ACTUAL),
];

/** El nombre de un sistema para los textos, también de uno sin reglas. */
export function nombreSistema(sistema: string): string {
  return SISTEMAS[sistema]?.nombre ?? sistema.slice(0, 4);
}
