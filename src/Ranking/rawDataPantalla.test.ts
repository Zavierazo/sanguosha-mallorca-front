import { describe, expect, it } from "vitest";
import type { Personaje } from "../data/types";
import { buildFilas, emparejarFilas, personajesSinResolver } from "../supabase/crearTorneo";
import { formatRawData, parseRawData, type RawDataPartida } from "./formatoRawData";
import { NIVELES_PARTIDA } from "./niveles";
import type { PlayerScore } from "./tipos";
import {
  filasRawData,
  gameScoreVacio,
  limpiarImportadas,
  marcarGuardadas,
  puntuacionesDesdeRawData,
} from "./rawDataPantalla";

/**
 * El ciclo entero de un Raw Data con personajes, de la pantalla de quien
 * apunta a la de quien guarda:
 *
 *   playerScores -> emparejarFilas -> filasRawData -> formatRawData
 *     -> parseRawData -> puntuacionesDesdeRawData -> buildFilas
 *
 * Protege un acoplamiento que no se ve: `emparejarFilas` descarta
 * `excelIdPersonaje` si la fila no lleva también el NOMBRE del personaje. Si
 * `puntuacionesDesdeRawData` sólo pusiera el id, la carta llegaría a la base de
 * datos como "no se apuntó" sin que nada avisara.
 */

const JUGADORES = ["Arcan", "Miquel", "AliG", "Zatara", "Han Jin"];

const CATALOGO: Personaje[] = [
  { excelId: 101, nombre: "Zhou Yu", nivel: 5, codigo: "SP001", servidor: "OL" },
  { excelId: 202, nombre: "Cao Cao", nivel: 4 },
];

const ps = (parcial: Partial<PlayerScore>): PlayerScore => ({
  role: null,
  score: 0,
  alive: true,
  winner: false,
  ...parcial,
});

/** Una ronda con dos personajes apuntados y tres sin apuntar. */
const RONDA: PlayerScore[] = [
  ps({ role: "R", score: 5, winner: true, personaje: "Zhou Yu", excelIdPersonaje: 101 }),
  ps({ role: "L", score: 3, winner: true }),
  ps({ role: "V", alive: false }),
  ps({ role: "V", alive: false }),
  ps({ role: "A", score: 1, personaje: "Cao Cao", excelIdPersonaje: 202 }),
];

/** Lo que haría la pantalla de quien apunta, y luego la de quien importa. */
function ciclo(playerScores: PlayerScore[][], catalogoImportador: Personaje[] | null) {
  const partida: RawDataPartida = {
    fecha: "2026-12-01",
    scoringSystem: "2024-01-01",
    torneoId: null,
    descripcion: "",
    jugadores: JUGADORES,
    rondas: [{ numPartida: 1, nivel: 5, isRanked: true }],
    filas: filasRawData(emparejarFilas(playerScores, JUGADORES)),
  };
  const leido = parseRawData(formatRawData(partida), {
    sistemaEsperado: "2024-01-01",
    nivelesValidos: NIVELES_PARTIDA,
    excelIdsValidos:
      catalogoImportador === null
        ? null
        : new Set(catalogoImportador.map((p) => p.excelId as number)),
  });
  if (!leido.ok) throw new Error(leido.errores.join(" "));
  return {
    leido,
    ...puntuacionesDesdeRawData(leido.partida, catalogoImportador),
  };
}

describe("Raw Data con personajes: de una pantalla a otra", () => {
  it("las cartas llegan al payload de crear_torneo igual que en origen", () => {
    const { playerScores } = ciclo([RONDA], CATALOGO);

    expect(buildFilas(playerScores, JUGADORES, CATALOGO)).toEqual(
      buildFilas([RONDA], JUGADORES, CATALOGO)
    );
    expect(personajesSinResolver(playerScores, JUGADORES, CATALOGO)).toEqual([]);
  });

  it("rellena el nombre además del id, que es lo que pide emparejarFilas", () => {
    const { playerScores } = ciclo([RONDA], CATALOGO);

    expect(playerScores[0][0].personaje).toBe("Zhou Yu");
    expect(playerScores[0][0].excelIdPersonaje).toBe(101);
    expect(emparejarFilas(playerScores, JUGADORES).map((f) => f.excelIdPersonaje)).toEqual([
      101, null, null, null, 202,
    ]);
  });

  it("las filas sin personaje vuelven sin personaje y no bloquean el guardado", () => {
    const { playerScores } = ciclo([RONDA], CATALOGO);

    expect(playerScores[0][1].personaje).toBeNull();
    expect(playerScores[0][1].excelIdPersonaje).toBeNull();
    expect(personajesSinResolver(playerScores, JUGADORES, CATALOGO)).toEqual([]);
  });

  it("sin catálogo en quien importa, entra todo sin personaje y se puede guardar", () => {
    const { playerScores, leido } = ciclo([RONDA], null);

    expect(leido.avisos.some((a) => a.includes("no ha cargado"))).toBe(true);
    expect(playerScores[0].every((p) => !p.personaje && p.excelIdPersonaje == null)).toBe(true);
    expect(personajesSinResolver(playerScores, JUGADORES, null)).toEqual([]);
  });

  it("conserva bando ganador, nivel y ranked de la ronda", () => {
    const { gameScores } = ciclo([RONDA], CATALOGO);

    expect(gameScores[0]).toMatchObject({ winner: "King", nivel: 5, isRanked: true });
  });
});

/**
 * Lo que se protege: Randomize tras Continue Tournament. Si las rondas
 * importadas se quedan a medias (sin celdas pero con su nivel) o el torneo
 * sigue apuntado, el asistente propone la ronda 1 de un torneo que ya la tiene
 * y la base de datos la rechaza.
 */
describe("limpiarImportadas", () => {
  const importada = (role: string) => ps({ role, score: 9, winner: true, imported: true });
  const scores: PlayerScore[][] = [
    // Ronda 1, del torneo ya guardado; Han Jin no estaba en él.
    [importada("R"), importada("L"), importada("V"), importada("V"), ps({})],
    // Ronda 2, apuntada en esta sesión.
    RONDA,
  ];
  const games = [
    { ...gameScoreVacio(), winner: "King", nivel: 7, isRanked: false },
    { ...gameScoreVacio(), winner: "King", nivel: 8, isRanked: true },
  ];

  it("vacía la ronda importada entera, con su nivel y su ranked", () => {
    const r = limpiarImportadas(scores, games);
    expect(r.habiaImportadas).toBe(true);
    expect(r.playerScores[0].every((p) => p.role === null && !p.imported && p.score === 0)).toBe(true);
    expect(r.gameScores[0]).toEqual(gameScoreVacio());
  });

  it("no toca las rondas de esta sesión, que se siguen enviando", () => {
    const r = limpiarImportadas(scores, games);
    expect(r.playerScores[1]).toBe(RONDA);
    expect(r.gameScores[1]).toBe(games[1]);
    expect(new Set(buildFilas(r.playerScores, JUGADORES, CATALOGO).map((f) => f.num_partida))).toEqual(
      new Set([2])
    );
  });

  it("sin rondas importadas no cambia nada", () => {
    const r = limpiarImportadas([RONDA], [games[1]]);
    expect(r.habiaImportadas).toBe(false);
    expect(r.playerScores[0]).toBe(RONDA);
  });
});

/*
 * Lo que se protege: guardar a mitad de sesión y volver a guardar. Tras el
 * primer guardado Ranking marca sus rondas con `marcarGuardadas`, y el
 * siguiente envío sólo puede llevar las nuevas: si llevara otra vez la 1, la
 * base de datos lo rechazaría ("ya tiene registrada la partida 1"). Depende de
 * dos cosas de otros ficheros: que `emparejarFilas` salte las celdas
 * `imported` y que el índice de la ronda sea `num_partida - 1`.
 */
describe("marcarGuardadas", () => {
  const vacia = JUGADORES.map(() => ps({}));

  it("el siguiente envío lleva sólo las rondas que no se guardaron", () => {
    const scores = [RONDA, RONDA, RONDA, vacia, vacia];
    const marcadas = marcarGuardadas(scores, [1, 2]);
    expect(new Set(buildFilas(marcadas, JUGADORES, CATALOGO).map((f) => f.num_partida))).toEqual(
      new Set([3])
    );
    // Lo guardado se sigue viendo en la tabla, con sus puntos.
    expect(marcadas[0][0]).toMatchObject({ role: "R", score: 5, imported: true });
  });
});