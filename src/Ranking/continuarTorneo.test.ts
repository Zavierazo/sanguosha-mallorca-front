import { describe, expect, it } from "vitest";
import type { RoundEntry, TournamentRounds } from "../data/types";
import { playerScoreVacio } from "./rawDataPantalla";
import { ordenDelTorneo, reordenarPorNombre, rondasDeTorneo } from "./continuarTorneo";
import type { PlayerScore } from "./tipos";

/*
 * Continue Tournament: las rondas que llegan de la base de datos (un Map por
 * jugador, en el orden en que las devuelve la lectura) pasan a la tabla en el
 * orden de asiento. Lo que protege es que cada celda acabe en la columna de su
 * jugador: si se usara el orden del Map, los puntos se apuntarían a otro sin
 * que nada lo dijera (el mismo tipo de fallo que tuvo emparejarFilas).
 *
 * No se fija aquí qué pasa con un torneo con huecos (falta la ronda 2 y está
 * la 3): hoy las siguientes se desplazan una posición, que es un fallo conocido
 * pendiente de arreglar en otra sesión. Cuando se arregle, añadir su test.
 */

const celda = (parcial: Partial<RoundEntry>): RoundEntry => ({
  role: "V",
  score: 0,
  winner: false,
  nivel: null,
  isRanked: null,
  ...parcial,
});

describe("rondasDeTorneo", () => {
  // El Map trae a Bob antes que a Ana; el asiento es Ana, Bob, Cid.
  const datos: TournamentRounds = new Map([
    [
      1,
      new Map([
        ["Bob", celda({ role: "V", score: 12, nivel: 7, isRanked: false })],
        ["Ana", celda({ role: "R", score: 30, winner: true, nivel: 7, isRanked: false })],
      ]),
    ],
  ]);
  const orden = ["Ana", "Bob", "Cid"];

  it("pone cada celda en la columna de su jugador, en el orden de asiento", () => {
    const { playerScores } = rondasDeTorneo(datos, orden);

    expect(playerScores).toHaveLength(1);
    expect(playerScores[0].map((p) => p.score)).toEqual([30, 12, 0]);
    expect(playerScores[0][0]).toEqual({
      role: "R",
      score: 30,
      alive: true,
      winner: true,
      imported: true,
      personaje: null,
      excelIdPersonaje: null,
    });
  });

  it("marca importadas las celdas de la BD y deja vacía la de quien no estaba", () => {
    const { playerScores } = rondasDeTorneo(datos, orden);

    expect(playerScores[0][1].imported).toBe(true);
    // La BD no guarda quién sobrevivió: todos vivos.
    expect(playerScores[0][1].alive).toBe(true);
    expect(playerScores[0][2]).toEqual(playerScoreVacio());
  });

  it("toma el nivel y el ranked de la ronda de su primera celda", () => {
    const { gameScores } = rondasDeTorneo(datos, orden);

    expect(gameScores).toHaveLength(1);
    expect(gameScores[0].nivel).toBe(7);
    expect(gameScores[0].isRanked).toBe(false);
    expect(gameScores[0].winner).toBeNull();
  });
});

/*
 * La mesa casa con su torneo sin mayúsculas (claveDeMesa, como el citext de la
 * BD). Lo que protege: si la detección casa "arcan" con "Arcan" pero Continue
 * Tournament compara tal cual, ese jugador se queda sin columna en el orden
 * del torneo y sus puntos importados se pierden sin que nada lo diga.
 */
describe("Continue Tournament con un nombre escrito de otra forma", () => {
  const ordenBD = ["Bob", "Arcan", "Cid"];
  const mesa = ["arcan", "Cid", "Bob"];

  it("ordenDelTorneo coloca a todos como en el torneo, con la grafía de la mesa", () => {
    expect(ordenDelTorneo(ordenBD, mesa)).toEqual(["Bob", "arcan", "Cid"]);
  });

  it("rondasDeTorneo pone la celda de \"Arcan\" en la columna de \"arcan\"", () => {
    const datos: TournamentRounds = new Map([
      [1, new Map([["Arcan", celda({ role: "R", score: 30, winner: true })]])],
    ]);
    const { playerScores } = rondasDeTorneo(datos, ordenDelTorneo(ordenBD, mesa));

    expect(playerScores[0].map((p) => p.score)).toEqual([0, 30, 0]);
    expect(playerScores[0][1].imported).toBe(true);
  });
});

describe("reordenarPorNombre", () => {
  it("mueve cada columna con su jugador", () => {
    const ps = (score: number): PlayerScore => ({ ...playerScoreVacio(), score });
    const scores = [
      [ps(1), ps(2), ps(3)],
      [ps(10), ps(20), ps(30)],
    ];

    const reordenadas = reordenarPorNombre(scores, ["A", "B", "C"], ["C", "A", "B"]);

    expect(reordenadas.map((r) => r.map((p) => p.score))).toEqual([
      [3, 1, 2],
      [30, 10, 20],
    ]);
  });
});
