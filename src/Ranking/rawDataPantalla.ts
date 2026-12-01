import type { Personaje } from "../data/types";
import type { FilaPuntuacionDetalle } from "../supabase/crearTorneo";
import type { RawDataFila, RawDataPartida } from "./formatoRawData";
import type { GameScore, PlayerScore } from "./Ranking";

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
  nivel: null,
  isRanked: null,
});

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
  const vacia = (): PlayerScore => ({
    role: null,
    score: 0,
    alive: true,
    winner: false,
    imported: false,
  });

  const nombres = new Map<number, string>();
  for (const p of catalogo ?? []) {
    if (typeof p.excelId === "number") nombres.set(p.excelId, p.nombre);
  }

  // La tabla pinta tantas rondas como jugadores; si el texto trae más (no
  // debería), no se pierden.
  const numRondas = partida.filas.reduce(
    (max, fila) => Math.max(max, fila.numPartida),
    jugadores.length
  );
  const playerScores: PlayerScore[][] = Array.from({ length: numRondas }, () =>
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
