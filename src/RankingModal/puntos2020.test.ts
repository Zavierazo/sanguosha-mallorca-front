import { describe, expect, it } from "vitest";
import { puntuarRonda, validarRonda, type DatosAdicionales, type JugadorRonda } from "./puntos";
import { reglasDe } from "./sistemas";

/**
 * Lo que se protege: que una ronda de un torneo de 2020 se puntúe con la
 * regla oficial de 2020-01 (./config2020.ts). Es la tabla de 2021 con una sola
 * casilla distinta (8 jugadores, gana el Rey con sus dos leales vivos: 12 y
 * no 11), y la tabla de 2020 se construye a partir de la de 2021: el test de
 * acoplamiento de abajo avisa si un cambio en 2021 se cuela en 2020 (o si
 * alguien cree estar cambiando sólo 2020). Los casos con número de torneo son
 * partidas reales de la BD.
 */

const R2020 = reglasDe("2020-01-01")!;
const R2021 = reglasDe("2021-04-01")!;

const nada: DatosAdicionales = {
  loyalDeathOnLastRebelDeath: 0,
  spyRebelKilled: 0,
  spyFinalDuel: false,
  spyFinalTrio: false,
  spyDeadFinalTrio: false,
};
const con = (parcial: Partial<DatosAdicionales>): DatosAdicionales => ({ ...nada, ...parcial });

/** Leales (sin el Rey), rebeldes y espías de cada mesa. */
const REPARTO: Record<number, [number, number, number]> = {
  5: [1, 2, 1],
  6: [1, 3, 1],
  7: [2, 3, 1],
  8: [2, 4, 1],
  9: [3, 4, 1],
  10: [3, 4, 2],
};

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

const puntos = (jugadores: JugadorRonda[], ganador: string, datos = nada) =>
  puntuarRonda(R2020, jugadores, ganador, datos).map((p) => p.puntos);

describe("2020: lo que la distingue de 2021", () => {
  it.each([
    [2, 12], [1, 10], [0, 8],
  ])("8 jugadores, gana el Rey con %i leales vivos: Rey y leales %i (torneo 374: 12)", (leales, esperado) => {
    const m = mesa(8, { rey: true, leales });
    expect(validarRonda(R2020, m, "King", nada)).toEqual([]);
    expect(puntos(m, "King").slice(0, 3)).toEqual([esperado, esperado, esperado]);
  });

  it("el espía que gana cobra 22 con 8 (torneo 350) y con 9 (torneo 358)", () => {
    expect(puntos(mesa(8, { espias: 1 }), "Spy").at(-1)).toBe(22);
    expect(puntos(mesa(9, { espias: 1 }), "Spy").at(-1)).toBe(22);
  });

  it("6 jugadores: duelo final más rebeldes matados (6 + 2 = 8, como en las partidas de 2020)", () => {
    expect(puntos(mesa(6, { rey: true }), "King", con({ spyFinalDuel: true, spyRebelKilled: 2 })).at(-1)).toBe(8);
  });
});

/*
 * Todas las rondas posibles de 5 a 10 jugadores (cada ganador, cada número de
 * vivos de su bando, con y sin duelo final y rebeldes matados) puntúan igual
 * en 2020 y en 2021, salvo la casilla de arriba.
 */
describe("2020 frente a 2021: sólo cambia la mesa de 8 con el Rey y 2 leales vivos", () => {
  const rondas: { nombre: string; jugadores: JugadorRonda[]; ganador: string; datos: DatosAdicionales }[] = [];
  for (const n of [5, 6, 7, 8, 9, 10]) {
    const [leales, rebeldes] = REPARTO[n];
    for (let l = 0; l <= leales; l++) {
      for (const datos of [nada, con({ spyFinalDuel: true }), con({ spyFinalDuel: true, spyRebelKilled: 2 }), con({ espiaDueloFinal: "A1" })]) {
        rondas.push({ nombre: `${n}, Rey, ${l} leales vivos`, jugadores: mesa(n, { rey: true, leales: l }), ganador: "King", datos });
      }
    }
    for (let r = 1; r <= rebeldes; r++) {
      for (const datos of [nada, con({ spyRebelKilled: 1 })]) {
        rondas.push({ nombre: `${n}, rebeldes, ${r} vivos`, jugadores: mesa(n, { rebeldes: r }), ganador: "Rebel", datos });
      }
    }
    rondas.push({ nombre: `${n}, espía`, jugadores: mesa(n, { espias: 1 }), ganador: "Spy", datos: nada });
  }

  it("las demás rondas, iguales", () => {
    const distintas = rondas
      .filter(({ jugadores, ganador, datos }) => {
        const a = puntuarRonda(R2020, jugadores, ganador, datos);
        const b = puntuarRonda(R2021, jugadores, ganador, datos);
        return JSON.stringify(a) !== JSON.stringify(b);
      })
      .map((r) => r.nombre);
    expect(new Set(distintas)).toEqual(new Set(["8, Rey, 2 leales vivos"]));
    expect(rondas.length).toBeGreaterThan(100);
  });

  it("los mismos repartos que 2021: un espía de 5 a 9 y dos en 10", () => {
    for (const n of [5, 6, 7, 8, 9, 10]) {
      const { minRebel, maxRebel, minLoyal, maxLoyal, minSpy, maxSpy } = R2020.tabla[n];
      const t = R2021.tabla[n];
      expect({ minRebel, maxRebel, minLoyal, maxLoyal, minSpy, maxSpy }).toEqual({
        minRebel: t.minRebel, maxRebel: t.maxRebel, minLoyal: t.minLoyal,
        maxLoyal: t.maxLoyal, minSpy: t.minSpy, maxSpy: t.maxSpy,
      });
    }
  });
});
