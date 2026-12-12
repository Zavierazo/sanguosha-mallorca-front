import type { DatosJugadorPuntos, IPointsMap, PointsData } from "./config";
import { CAMPO_QUIEN_MATO_AL_REY } from "./puntos";

/*
 * El sistema de puntuación de 2011 (`scoring_system = 2011-01-01`): la regla
 * oficial de YOKA publicada en
 * https://sanguoshaenglish.blogspot.com/2011/03/game-rules-part-8-official-points.html
 * (las tablas, en public/docs/Puntuaciones_2011.html).
 *
 * Al contrario que 2020, 2021 y 2024, cada jugador suma sus propias kills (el
 * campo "Kills" del modal, `killsPorJugador` en ./sistemas.ts), y el Rey y el
 * leal tienen bases distintas. k = leales vivos sin contar al Rey, r =
 * rebeldes vivos, N = jugadores:
 *
 *   Gana el Rey:     Rey 4 + 2k, leal 5 + 2k (vivo o muerto), rebelde 0;
 *                    el espía cobra N si murió en el duelo final contra el
 *                    Rey, si no 0.
 *   Ganan rebeldes:  cada rebelde 3r (vivo o muerto), +2 el que mató al Rey;
 *                    Rey y leales 0; el espía 1 si sigue vivo.
 *   Gana el espía:   4 + 2N; el Rey 1 (murió en el duelo final); el resto 0.
 *   Kills: Rey y leales +1 por rebelde o espía que matan; rebeldes +1 por
 *   leal o espía. Se suman ganen o pierdan.
 *
 * Decisiones del cliente (2026-12-12), siguiendo el blog al pie de la letra:
 * el espía no cobra kills (en 6 partidas guardadas sí las cobró: quedan como
 * no cuadra en BD\out\informe_2011.md); con dos espías (mesas de 10) gana el
 * vivo y el otro cobra 0, y el duelo final sólo lo cobra el que llegó a él.
 *
 * Comprobado contra las 651 partidas de 2011 de la BD con
 * BD\migration\analisis_2011\analizar_2011.py: cuadran 628 (con la tabla china
 * del reglamento básico, la del leal a 5 + k, sólo 514).
 */

const kills = (_: PointsData, j: DatosJugadorPuntos) => j.kills;
/** Leales vivos sin el Rey (`loyalistAlive` lo cuenta, ver ./puntos.ts). */
const lealesVivos = (d: PointsData) => Math.max(0, d.loyalistAlive - d.kingAlive);

function mesa2011(n: number, rebeldes: number, leales: number, espias: number): IPointsMap[number] {
  return {
    minRebel: rebeldes,
    maxRebel: rebeldes,
    minLoyal: leales,
    maxLoyal: leales,
    minSpy: espias,
    maxSpy: espias,
    king: {
      king: { points: (d, j) => 4 + 2 * lealesVivos(d) + j.kills },
      loyalist: { points: (d, j) => 5 + 2 * lealesVivos(d) + j.kills },
      rebel: { points: kills },
      spy: { points: (d) => (d.spyFinalDuel ? n : 0) },
      required: ["spyFinalDuel"],
    },
    rebel: {
      king: { points: kills },
      rebel: { points: (d, j) => 3 * d.rebelAlive + j.kills + (j.matoAlRey ? 2 : 0) },
      spy: { points: (_, j) => (j.vivo ? 1 : 0) },
      required: [CAMPO_QUIEN_MATO_AL_REY],
    },
    spy: {
      king: { points: (_, j) => 1 + j.kills },
      // Sin esta línea el leal cobraría lo del Rey (1 + kills).
      loyalist: { points: kills },
      rebel: { points: kills },
      spy: { points: () => 4 + 2 * n },
      required: [],
    },
  };
}

/** Los repartos de role_distributions, con un espía salvo en 10. */
export const puntos2011: IPointsMap = {
  5: mesa2011(5, 2, 1, 1),
  6: mesa2011(6, 3, 1, 1),
  7: mesa2011(7, 3, 2, 1),
  8: mesa2011(8, 4, 2, 1),
  9: mesa2011(9, 4, 3, 1),
  10: mesa2011(10, 4, 3, 2),
};
