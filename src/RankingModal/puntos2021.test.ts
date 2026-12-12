import { describe, expect, it } from "vitest";
import {
  camposDatosAdicionales,
  CAMPO_DUELO_POR_ESPIA,
  puntuarRonda,
  validarRonda,
  type DatosAdicionales,
  type JugadorRonda,
} from "./puntos";
import { reglasDe } from "./sistemas";

/**
 * Lo que se protege: que una ronda de un torneo de 2021 se puntúe como la
 * regla oficial de 2021 y la tabla de https://sanguosha.es/alvaro/ranking
 * (5 a 8; se copian a mano en public/docs/Puntuaciones_2021.html) y lo deducido de la BD
 * para 9 y 10 (./config2021.ts), con sus trampas: los leales vivos no cuentan
 * al Rey, con 0 y 1 rebeldes vivos se cobra lo mismo, y en 6 y 8 el espía
 * cobra los rebeldes que mató, también con el duelo final. Los casos con
 * número de torneo son partidas reales de la BD.
 */

const R2021 = reglasDe("2021-04-01")!;

const nada: DatosAdicionales = {
  loyalDeathOnLastRebelDeath: 0,
  spyRebelKilled: 0,
  spyFinalDuel: false,
  spyFinalTrio: false,
  spyDeadFinalTrio: false,
};
const con = (parcial: Partial<DatosAdicionales>): DatosAdicionales => ({ ...nada, ...parcial });

/** El reparto de 2021: leales (sin el Rey), rebeldes y espías. */
const REPARTO: Record<number, [number, number, number]> = {
  5: [1, 2, 1],
  6: [1, 3, 1],
  7: [2, 3, 1],
  8: [2, 4, 1],
  9: [3, 4, 1],
  10: [3, 4, 2],
};

/** Una mesa de `n` con el reparto de 2021 y cuántos de cada rol siguen vivos. */
function mesa(
  n: number,
  vivos: { rey?: boolean; leales?: number; rebeldes?: number; espias?: number }
): JugadorRonda[] {
  const [leales, rebeldes, espias] = REPARTO[n];
  const fila = (rol: string, total: number, vivosRol: number, prefijo: string) =>
    Array.from({ length: total }, (_, i) => ({ rol, vivo: i < vivosRol, nombre: `${prefijo}${i}` }));
  return [
    { rol: "King", vivo: vivos.rey ?? false, nombre: "Rey" },
    ...fila("Loyalist", leales, vivos.leales ?? 0, "L"),
    ...fila("Rebel", rebeldes, vivos.rebeldes ?? 0, "V"),
    ...fila("Spy", espias, vivos.espias ?? 0, "A"),
  ];
}

const puntosDe = (jugadores: JugadorRonda[], ganador: string, datos = nada) =>
  puntuarRonda(R2021, jugadores, ganador, datos);
/** Los puntos de cada rol, del primer jugador que lo tenga. */
const porRol = (jugadores: JugadorRonda[], ganador: string, datos = nada) => {
  const r = puntosDe(jugadores, ganador, datos);
  const de = (rol: string) => r[jugadores.findIndex((j) => j.rol === rol)].puntos;
  return { rey: de("King"), leal: de("Loyalist"), rebelde: de("Rebel"), espia: de("Spy") };
};

describe("2021: gana el Rey, por leales vivos sin contar al Rey", () => {
  it.each([
    [5, 1, 8], [5, 0, 7],
    [6, 1, 10], [6, 0, 8],
    [7, 2, 10], [7, 1, 8], [7, 0, 6],
    [8, 2, 11], [8, 1, 10], [8, 0, 8],
    [9, 3, 12], [9, 2, 10], [9, 1, 8], [9, 0, 6],
    [10, 3, 12], [10, 0, 6],
  ])("%i jugadores, %i leales vivos: Rey y leales %i, rebeldes 0", (n, leales, puntos) => {
    const m = mesa(n, { rey: true, leales });
    expect(validarRonda(R2021, m, "King", nada)).toEqual([]);
    expect(porRol(m, "King")).toMatchObject({ rey: puntos, leal: puntos, rebelde: 0 });
    const r = puntosDe(m, "King");
    expect(r.filter((p) => p.ganador).map((p) => p.rol)).toEqual([
      "R",
      ...Array.from({ length: REPARTO[n][0] }, () => "L"),
    ]);
  });
});

describe("2021: ganan los rebeldes, por rebeldes vivos", () => {
  it.each([
    [5, 2, 8], [5, 1, 7],
    [6, 3, 8], [6, 2, 6], [6, 1, 5],
    [7, 3, 11], [7, 2, 9], [7, 1, 8],
    [8, 4, 8], [8, 3, 7], [8, 2, 6], [8, 1, 5],
    [9, 4, 11], [9, 3, 10], [9, 2, 9], [9, 1, 8],
    [10, 4, 11],
  ])("%i jugadores, %i rebeldes vivos: rebeldes %i, Rey y leales 0", (n, rebeldes, puntos) => {
    const m = mesa(n, { rebeldes });
    expect(validarRonda(R2021, m, "Rebel", nada)).toEqual([]);
    expect(porRol(m, "Rebel")).toMatchObject({ rey: 0, leal: 0, rebelde: puntos });
  });
});

describe("2021: el espía", () => {
  it.each([
    [5, 10], [6, 19], [7, 19], [8, 22], [9, 22],
  ])("%i jugadores, gana el espía: %i, y los demás 0", (n, puntos) => {
    const m = mesa(n, { espias: 1 });
    expect(validarRonda(R2021, m, "Spy", nada)).toEqual([]);
    expect(porRol(m, "Spy")).toEqual({ rey: 0, leal: 0, rebelde: 0, espia: puntos });
  });

  it.each([
    [5, 4], [7, 7], [9, 11],
  ])("%i jugadores: el duelo final da %i; sin él, el espía que pierde cobra 0", (n, duelo) => {
    const m = mesa(n, { rey: true });
    expect(porRol(m, "King", con({ spyFinalDuel: true })).espia).toBe(duelo);
    expect(porRol(m, "King").espia).toBe(0);
    // En 5, 7 y 9 los rebeldes matados no cuentan aunque se apunten.
    expect(porRol(m, "King", con({ spyRebelKilled: 2 })).espia).toBe(0);
  });

  it("6 jugadores: duelo final más rebeldes matados (torneo 460: 6 + 2 = 8)", () => {
    const m = mesa(6, { rey: true });
    expect(porRol(m, "King", con({ spyFinalDuel: true, spyRebelKilled: 2 })).espia).toBe(8);
    expect(porRol(m, "King", con({ spyRebelKilled: 1 })).espia).toBe(1);
    // Ganan los rebeldes: el espía cobra los que mató.
    expect(porRol(mesa(6, { rebeldes: 1 }), "Rebel", con({ spyRebelKilled: 2 })).espia).toBe(2);
  });

  it("8 jugadores: duelo final más rebeldes matados (torneo 566: 10 + 1 = 11)", () => {
    const m = mesa(8, { rey: true });
    expect(porRol(m, "King", con({ spyFinalDuel: true, spyRebelKilled: 1 })).espia).toBe(11);
    expect(porRol(mesa(8, { rebeldes: 2 }), "Rebel", con({ spyRebelKilled: 2 })).espia).toBe(2);
  });
});

describe("2021: 10 jugadores con dos espías", () => {
  it("gana un espía: 25, y el otro 0 (torneo 641)", () => {
    const m = mesa(10, { espias: 1 });
    expect(validarRonda(R2021, m, "Spy", nada)).toEqual([]);
    expect(puntosDe(m, "Spy").slice(-2)).toEqual([
      { rol: "A", puntos: 25, ganador: true },
      { rol: "A", puntos: 0, ganador: false },
    ]);
  });

  it("gana el Rey: el duelo final (12) sólo lo cobra el espía que llegó", () => {
    const m = mesa(10, { rey: true });
    const datos = con({ espiaDueloFinal: "A1" });
    expect(validarRonda(R2021, m, "King", datos)).toEqual([]);
    expect(puntosDe(m, "King", datos).slice(-2).map((p) => p.puntos)).toEqual([0, 12]);
  });
});

describe("2021: qué se pregunta en Additional data", () => {
  it("duelo final si gana el Rey; rebeldes matados sólo en 6 y 8", () => {
    expect(camposDatosAdicionales(R2021, mesa(5, { rey: true }), "King")).toEqual(["spyFinalDuel"]);
    expect(camposDatosAdicionales(R2021, mesa(6, { rey: true }), "King")).toEqual([
      "spyFinalDuel",
      "spyRebelKilled",
    ]);
    expect(camposDatosAdicionales(R2021, mesa(7, { rebeldes: 1 }), "Rebel")).toEqual([]);
    expect(camposDatosAdicionales(R2021, mesa(8, { rebeldes: 1 }), "Rebel")).toEqual(["spyRebelKilled"]);
    expect(camposDatosAdicionales(R2021, mesa(8, { espias: 1 }), "Spy")).toEqual([]);
  });

  it("con dos espías, el duelo por espía, y sin trío del espía muerto", () => {
    expect(camposDatosAdicionales(R2021, mesa(10, { rey: true }), "King")).toEqual([
      CAMPO_DUELO_POR_ESPIA,
    ]);
    expect(camposDatosAdicionales(R2021, mesa(10, { espias: 1 }), "Spy")).toEqual([]);
  });
});

describe("2021: los repartos", () => {
  it("6 y 8 sólo con un espía (las tablas de 2021 son de un espía)", () => {
    const seisDosEspias: JugadorRonda[] = [
      { rol: "King", vivo: true }, { rol: "Loyalist", vivo: false },
      { rol: "Rebel", vivo: false }, { rol: "Rebel", vivo: false },
      { rol: "Spy", vivo: false }, { rol: "Spy", vivo: false },
    ];
    expect(validarRonda(R2021, seisDosEspias, "King", nada)).toContain("Spy must be between 1 and 1");
  });

  it("10 sólo con dos espías y cuatro rebeldes", () => {
    const m = mesa(10, { rey: true });
    m[m.length - 1] = { rol: "Rebel", vivo: false, nombre: "V4" };
    expect(validarRonda(R2021, m, "King", nada)).toEqual([
      "Rebel must be between 4 and 4",
      "Spy must be between 2 and 2",
    ]);
  });
});
