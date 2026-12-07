import type { Personaje } from "../data/types";
import type { FilaPuntuacionDetalle } from "../supabase/crearTorneo";
import type { RawDataFila, RawDataPartida } from "./formatoRawData";
import type { GameScore, PlayerScore } from "./tipos";

/**
 * Las dos conversiones entre la pantalla de Ranking y el Raw Data, fuera del
 * componente para poder probar el ciclo completo:
 *
 *   playerScores -> emparejarFilas -> filasRawData -> formatRawData
 *     -> (Telegram) -> parseRawData -> puntuacionesDesdeRawData -> playerScores
 *
 * El acoplamiento que vigila ese ciclo: `emparejarFilas` sólo conserva
 * `excelIdPersonaje` si la fila tiene además el NOMBRE del personaje
 * (`PlayerScore.personaje`). Por eso al importar no basta con poner el id: hay
 * que sacar el nombre del catálogo, o la carta se perdería al guardar sin que
 * nada avisara.
 */

/** Una ronda sin rellenar. */
export const gameScoreVacio = (): GameScore => ({
  winner: null,
  loyalDeathOnLastRebelDeath: 0,
  spyRebelKilled: 0,
  spyFinalDuel: false,
  spyFinalTrio: false,
  spyDeadFinalTrio: false,
  nivel: null,
  isRanked: null,
});

/** Una celda sin rellenar. */
export const playerScoreVacio = (): PlayerScore => ({
  role: null,
  score: 0,
  alive: true,
  winner: false,
  imported: false,
  personaje: null,
  excelIdPersonaje: null,
});

/**
 * Si la ronda ya está guardada en la base de datos: alguna celda `imported`.
 * Las marcan Continue Tournament (`rondasDeTorneo`) y Guardar
 * (`marcarGuardadas`), siempre la ronda entera; las celdas vacías de los
 * jugadores que no estaban en esa ronda van sin la marca.
 *
 * Es la misma marca con la que `emparejarFilas` deja de enviar una celda. Una
 * ronda guardada no se puede volver a apuntar: Submit pone `imported: false`
 * (`filasEnviadas`), se volvería a enviar y la base de datos rechazaría el
 * guardado entero ("ya tiene registrada la partida N"). Por eso la tabla no
 * deja abrirla, y lo vigila rawDataPantalla.test.ts.
 */
export const rondaGuardada = (
  ronda: readonly (PlayerScore | null | undefined)[] | null | undefined
): boolean => (ronda ?? []).some((p) => p?.imported === true);

/**
 * Vacía las rondas que vinieron de un torneo ya guardado (Continue Tournament).
 *
 * Lo usan Randomize y Restore: al cambiar el orden de asiento la partida deja
 * de ser la continuación de ese torneo y pasa a ser un torneo nuevo. Por eso la
 * ronda se vacía entera (también su nivel y su ranked, en `gameScores`), y
 * quien llama, si `habiaImportadas`, tiene que vaciar también "Continuación de
 * torneo". Si sólo se quitaran las celdas, el asistente volvería a la ronda 1
 * con el torneo viejo apuntado y la base de datos la rechazaría ("ya tiene
 * registrada la partida 1").
 *
 * Una ronda importada es la que tiene alguna celda `imported`: las celdas de
 * jugadores que no estaban en el torneo vienen vacías y sin la marca.
 */
export function limpiarImportadas(
  playerScores: PlayerScore[][],
  gameScores: GameScore[]
): { playerScores: PlayerScore[][]; gameScores: GameScore[]; habiaImportadas: boolean } {
  const importada = playerScores.map(rondaGuardada);
  return {
    playerScores: playerScores.map((ronda, i) =>
      importada[i] ? ronda.map(playerScoreVacio) : ronda
    ),
    gameScores: gameScores.map((g, i) => (importada[i] ? gameScoreVacio() : g)),
    habiaImportadas: importada.some(Boolean),
  };
}

/**
 * Las puntuaciones con las rondas `partidas` (números de partida, desde 1)
 * marcadas como ya guardadas: sus celdas con rol pasan a `imported`, como las
 * de Continue Tournament.
 *
 * Lo usa Ranking tras guardar: `buildFilas` (vía `emparejarFilas`) no emite las
 * celdas `imported`, así que el siguiente guardado y el Raw Data llevan sólo
 * las rondas nuevas. Sin esto, guardar a mitad de sesión y volver a guardar
 * reenviaba las rondas ya guardadas y la base de datos lo rechazaba ("ya tiene
 * registrada la partida 1"). Las celdas vacías se quedan como están.
 */
export function marcarGuardadas(
  playerScores: PlayerScore[][],
  partidas: readonly number[]
): PlayerScore[][] {
  const guardadas = new Set(partidas);
  return playerScores.map((ronda, i) =>
    guardadas.has(i + 1) && ronda
      ? ronda.map((p) => (p?.role ? { ...p, imported: true } : p))
      : ronda
  );
}

/**
 * Qué bando ganó una ronda, deducido de los roles marcados como ganadores.
 *
 * `GameScore.winner` guarda el bando ("King", "Rebel", "Spy") con los nombres
 * que usa el formulario de la ronda, mientras que las puntuaciones guardan el
 * rol abreviado (R, L, V, A). Al ganar el rey ganan también sus leales, así que
 * una L ganadora es una victoria del bando del rey.
 *
 * Se usa al importar un Raw Data: el texto trae quién ganó, no qué bando, y sin
 * esto reabrir una ronda importada partiría del bando por defecto.
 */
export function bandoGanador(ronda: PlayerScore[]): string | null {
  for (const puntuacion of ronda) {
    if (!puntuacion?.winner) continue;
    if (puntuacion.role === "R" || puntuacion.role === "L") return "King";
    if (puntuacion.role === "V") return "Rebel";
    if (puntuacion.role === "A") return "Spy";
  }
  return null;
}

/**
 * Las filas del Raw Data, a partir de `emparejarFilas` (las mismas que se
 * envían a la base de datos). El nombre del personaje va sólo para que
 * `formatRawData` denuncie una fila con personaje pero sin carta.
 */
export function filasRawData(filas: FilaPuntuacionDetalle[]): RawDataFila[] {
  return filas.map((fila) => ({
    numPartida: fila.num_partida,
    jugador: fila.jugador,
    rol: fila.rol,
    puntos: fila.puntos,
    gana: fila.ganada,
    vive: fila.vive,
    excelIdPersonaje: fila.excelIdPersonaje,
    nombrePersonaje: fila.personaje,
  }));
}

/**
 * La matriz ronda x jugador y las rondas de una partida que llega en un Raw
 * Data.
 *
 * Las filas se colocan en el índice de su `num_partida`, no una detrás de otra:
 * si el texto sólo trae la ronda 2 (una continuación), la ronda 1 tiene que
 * quedar vacía para que `buildFilas` vuelva a emitir `num_partida` 2.
 *
 * El personaje: `excelIdPersonaje` del texto y el nombre del catálogo. Si el id
 * no está en `catalogo` (no debería: `parseRawData` ya los quita), la fila va
 * sin personaje en lugar de con un id sin nombre.
 */
export function puntuacionesDesdeRawData(
  partida: RawDataPartida,
  catalogo: readonly Personaje[] | null
): { playerScores: PlayerScore[][]; gameScores: GameScore[] } {
  const jugadores = partida.jugadores;
  const vacia = playerScoreVacio;

  const nombres = new Map<number, string>();
  for (const p of catalogo ?? []) nombres.set(p.excelId, p.nombre);

  // Tantas rondas como jugadores, como la tabla: `parseRawData` ya rechaza
  // una partida mayor.
  const playerScores: PlayerScore[][] = Array.from({ length: jugadores.length }, () =>
    jugadores.map(vacia)
  );

  const indice = new Map(jugadores.map((nombre, i) => [nombre, i]));
  for (const fila of partida.filas) {
    const columna = indice.get(fila.jugador);
    if (columna === undefined) continue;
    const nombre =
      fila.excelIdPersonaje === null ? undefined : nombres.get(fila.excelIdPersonaje);
    playerScores[fila.numPartida - 1][columna] = {
      role: fila.rol,
      score: fila.puntos,
      alive: fila.vive,
      winner: fila.gana,
      // Se envían a la base de datos: es justo lo que se viene a hacer.
      imported: false,
      personaje: nombre ?? null,
      excelIdPersonaje: nombre === undefined ? null : fila.excelIdPersonaje,
    };
  }

  // El resto de GameScore (muertes de leales, duelo final...) no viaja en el
  // texto: son datos de entrada del cálculo, y los puntos ya están calculados.
  // Se reconstruye el bando ganador, que se deduce de los roles, para que
  // reabrir una ronda parta del bando correcto; y el nivel y el ranked de cada
  // ronda, que sí viajan y van tal cual a la base de datos.
  const datosRonda = new Map(partida.rondas.map((r) => [r.numPartida, r]));
  const gameScores: GameScore[] = playerScores.map((ronda, i) => ({
    ...gameScoreVacio(),
    winner: bandoGanador(ronda),
    nivel: datosRonda.get(i + 1)?.nivel ?? null,
    isRanked: datosRonda.get(i + 1)?.isRanked ?? null,
  }));

  return { playerScores, gameScores };
}
