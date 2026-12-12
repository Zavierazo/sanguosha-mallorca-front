import { describe, expect, it } from "vitest";
import {
  puntuarRonda,
  SIN_ASESINO,
  validarRonda,
  type DatosAdicionales,
  type JugadorRonda,
} from "./puntos";
import { reglasDe } from "./sistemas";

/**
 * Lo que se protege: que una ronda de un torneo de 2011 se puntúe con la
 * regla oficial de YOKA (./config2011.ts), en la que cada jugador suma sus
 * kills y el leal cobra distinto que el Rey. Es lo único que usa el segundo
 * parámetro de las fórmulas (`DatosJugadorPuntos`) y `loyalist`: si
 * puntuarRonda dejara de pasarle a cada fórmula los datos de su jugador, o
 * volviera a dar al leal la fórmula del Rey, fallan estos tests y no los de
 * 2020/2021/2024.
 *
 * Los casos con número de torneo son partidas reales de la BD (las mismas
 * que cuadran en BD\migration\analisis_2011\analizar_2011.py): con los vivos y
 * las kills elegidos, la web da exactamente los puntos guardados.
 */

const R2011 = reglasDe("2011-01-01")!;

const nada: DatosAdicionales = {
  loyalDeathOnLastRebelDeath: 0,
  spyRebelKilled: 0,
  spyFinalDuel: false,
  spyFinalTrio: false,
  spyDeadFinalTrio: false,
};
const con = (parcial: Partial<DatosAdicionales>): DatosAdicionales => ({ ...nada, ...parcial });

const ROL: Record<string, string> = { R: "King", L: "Loyalist", V: "Rebel", A: "Spy" };

/** [nombre, rol R/L/V/A, vivo, kills, puntos guardados en la BD] */
type Fila = [string, string, boolean, number, number];

function comprobar(filas: Fila[], ganador: string, datos: DatosAdicionales = nada) {
  const jugadores: JugadorRonda[] = filas.map(([nombre, rol, vivo, kills]) => ({
    nombre,
    rol: ROL[rol],
    vivo,
    kills,
  }));
  expect(validarRonda(R2011, jugadores, ganador, datos)).toEqual([]);
  expect(puntuarRonda(R2011, jugadores, ganador, datos).map((p) => p.puntos)).toEqual(
    filas.map((f) => f[4])
  );
}

describe("2011: partidas reales que gana el Rey", () => {
  it("torneo 12 p6 (7): 2 leales vivos, Rey 8 + 2 kills y leal 9 + kills", () => {
    comprobar(
      [
        ["Charlie", "L", true, 2, 11], ["Julz", "V", false, 0, 0], ["Van", "L", true, 0, 9],
        ["Fara", "V", false, 0, 0], ["Alberto", "V", false, 0, 0], ["Santi", "R", true, 2, 10],
        ["Arcan", "A", false, 0, 0],
      ],
      "King"
    );
  });

  it("torneo 35 p2 (9): 2 de 3 leales vivos; el muerto cobra igual", () => {
    comprobar(
      [
        ["Van", "A", false, 0, 0], ["Arcan", "L", false, 0, 9], ["Fara", "L", true, 1, 10],
        ["Elena", "V", false, 0, 0], ["Santi", "V", false, 0, 0], ["Jaume", "V", false, 0, 0],
        ["Berto", "V", false, 0, 0], ["Julz", "R", true, 1, 9], ["Charlie", "L", true, 1, 10],
      ],
      "King"
    );
  });

  it("torneo 13 p1 (8): el espía muere en el duelo final (8) y el rebelde cobra su kill", () => {
    comprobar(
      [
        ["Diocles", "R", true, 2, 6], ["Susi", "A", false, 0, 8], ["Alex", "V", false, 0, 0],
        ["Cati", "L", false, 1, 6], ["Arcan", "V", false, 0, 0], ["Victor", "V", false, 0, 0],
        ["Lazarus", "V", false, 1, 1], ["Narvoronwe", "L", false, 0, 5],
      ],
      "King",
      con({ spyFinalDuel: true })
    );
  });

  it("torneo 71 p1 (10, dos espías): sólo el del duelo final cobra 10", () => {
    comprobar(
      [
        ["Lazarus", "R", true, 1, 5], ["J", "L", false, 0, 5], ["Mushi", "V", false, 0, 0],
        ["Alex", "V", false, 0, 0], ["Marta", "L", false, 3, 8], ["Cati", "V", false, 0, 0],
        ["Victor", "V", false, 0, 0], ["Iszo", "A", false, 0, 10], ["Arcan", "A", false, 0, 0],
        ["Gabri", "L", false, 0, 5],
      ],
      "King",
      con({ espiaDueloFinal: "Iszo", trioFinalPorEspia: {}, rebeldesMatadosPorEspia: {} })
    );
  });
});

describe("2011: partidas reales que ganan los rebeldes", () => {
  it("torneo 170 p2 (9): 4 rebeldes vivos (12) y Toxà mata al Rey (+2); el espía vivo, 1", () => {
    comprobar(
      [
        ["Arcan", "V", true, 0, 12], ["Gabri", "V", true, 0, 12], ["Oshiro", "V", true, 0, 12],
        ["Zavierazo", "R", false, 0, 0], ["Simonet", "L", false, 0, 0], ["Toxa", "V", true, 0, 14],
        ["Iren", "L", false, 0, 0], ["Zatara", "A", true, 0, 1], ["Miaka", "L", false, 0, 0],
      ],
      "Rebel",
      con({ quienMatoAlRey: "Toxa" })
    );
  });

  it("torneo 170 p1 (9): los rebeldes muertos cobran 3r y el leal suma su kill aunque pierda", () => {
    comprobar(
      [
        ["Arcan", "V", true, 1, 7], ["Gabri", "A", true, 0, 1], ["Oshiro", "V", false, 0, 6],
        ["Zavierazo", "L", false, 0, 0], ["Simonet", "V", false, 1, 7], ["Toxa", "R", false, 0, 0],
        ["Iren", "L", false, 0, 0], ["Zatara", "V", true, 0, 8], ["Miaka", "L", false, 1, 1],
      ],
      "Rebel",
      con({ quienMatoAlRey: "Zatara" })
    );
  });

  it("torneo 63 p1 (10): 1 rebelde vivo (3), el Rey cobra sus kills", () => {
    comprobar(
      [
        ["Filo-loco", "L", false, 0, 0], ["Mushi", "L", false, 0, 0], ["Cati", "A", true, 0, 1],
        ["Alex", "V", true, 0, 3], ["Victor", "V", false, 0, 3], ["Lazarus", "V", false, 0, 5],
        ["Arcan", "L", false, 0, 0], ["Toxa", "R", false, 2, 2], ["Chirimoya", "A", false, 0, 0],
        ["Diocles", "V", false, 1, 4],
      ],
      "Rebel",
      con({ quienMatoAlRey: "Lazarus" })
    );
  });
});

describe("2011: gana el espía", () => {
  it("torneo 29 p5 (6): espía 4 + 2 x 6 = 16, Rey 1 + kills, el leal sólo sus kills", () => {
    comprobar(
      [
        ["Francis", "V", false, 0, 0], ["Deadpool", "V", false, 1, 1], ["Arcan", "V", false, 0, 0],
        ["World", "R", false, 2, 3], ["Thai", "A", true, 0, 16], ["Kanbaru", "L", false, 0, 0],
      ],
      "Spy"
    );
  });
});

describe("2011: validación de las kills", () => {
  const cinco = (kills: [number, number, number, number, number]): JugadorRonda[] =>
    (
      [
        ["Rey", "King", true], ["Leal", "Loyalist", true], ["V1", "Rebel", false],
        ["V2", "Rebel", false], ["Espia", "Spy", false],
      ] as const
    ).map(([nombre, rol, vivo], i) => ({ nombre, rol, vivo, kills: kills[i] }));

  it("el bando del Rey no puede matar a más de los rebeldes y espías muertos (torneo 19 p1)", () => {
    expect(validarRonda(R2011, cinco([4, 2, 0, 0, 0]), "King", nada)).toEqual([
      "The King and loyalists have 6 kills, more than the dead rebels and spies (3)",
    ]);
  });

  it("kills negativas", () => {
    expect(validarRonda(R2011, cinco([-1, 0, 0, 0, 0]), "King", nada)).toEqual(["Kills can't be negative"]);
  });

  it("las kills del espía no cuentan (su campo no se ve)", () => {
    expect(validarRonda(R2011, cinco([0, 0, 0, 0, 9]), "King", nada)).toEqual([]);
    expect(puntuarRonda(R2011, cinco([0, 0, 0, 0, 9]), "King", nada).at(-1)?.puntos).toBe(0);
  });

  it("con el espía en el duelo final no puede quedar ningún leal vivo", () => {
    expect(validarRonda(R2011, cinco([0, 0, 0, 0, 0]), "King", con({ spyFinalDuel: true }))).toContain(
      "If the spy reached the final duel, no loyalist can be alive"
    );
  });

  it("quien mató al Rey tiene que ser un rebelde (o nadie)", () => {
    const m: JugadorRonda[] = [
      { nombre: "Rey", rol: "King", vivo: false, kills: 0 },
      { nombre: "Leal", rol: "Loyalist", vivo: false, kills: 0 },
      { nombre: "V1", rol: "Rebel", vivo: true, kills: 0 },
      { nombre: "V2", rol: "Rebel", vivo: true, kills: 0 },
      { nombre: "Espia", rol: "Spy", vivo: false, kills: 0 },
    ];
    expect(validarRonda(R2011, m, "Rebel", con({ quienMatoAlRey: "Leal" }))).toEqual([
      "The player who killed the King must be one of the rebels",
    ]);
    expect(validarRonda(R2011, m, "Rebel", con({ quienMatoAlRey: SIN_ASESINO }))).toEqual([]);
    expect(puntuarRonda(R2011, m, "Rebel", con({ quienMatoAlRey: SIN_ASESINO })).map((p) => p.puntos)).toEqual([
      0, 0, 6, 6, 0,
    ]);
  });

  it("los otros sistemas no miran las kills", () => {
    const R2021 = reglasDe("2021-04-01")!;
    expect(validarRonda(R2021, cinco([4, 2, 0, 0, 0]), "King", nada)).toEqual([]);
    expect(puntuarRonda(R2021, cinco([4, 2, 0, 0, 0]), "King", nada).slice(0, 2).map((p) => p.puntos)).toEqual([
      8, 8,
    ]);
  });
});
