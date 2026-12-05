import { describe, expect, it } from "vitest";
import {
  PUNTOS_ESPIA_NO_GANADOR,
  puntuarRonda,
  validarRonda,
  type DatosAdicionales,
  type JugadorRonda,
} from "./puntos";

/**
 * Lo que se protege: que los puntos de cada rol salgan como dicen las tablas de
 * public/docs/Puntuaciones_2024_v2.pdf, y que la validación no deje pasar datos
 * adicionales imposibles (entran tal cual en los puntos de toda la mesa).
 */

const nada: DatosAdicionales = {
  loyalDeathOnLastRebelDeath: 0,
  spyRebelKilled: 0,
  spyFinalDuel: false,
  spyFinalTrio: false,
};
const con = (parcial: Partial<DatosAdicionales>): DatosAdicionales => ({ ...nada, ...parcial });
const j = (rol: string, vivo: boolean): JugadorRonda => ({ rol, vivo });

describe("puntuarRonda: tablas de 2024", () => {
  it("5 jugadores, victoria del Rey con el leal vivo: Rey y Leal 48 y ganan", () => {
    const mesa = [j("King", true), j("Loyalist", true), j("Rebel", false), j("Rebel", false), j("Spy", false)];
    expect(puntuarRonda(mesa, "King", nada)).toEqual([
      { rol: "R", puntos: 48, ganador: true },
      { rol: "L", puntos: 48, ganador: true },
      { rol: "V", puntos: 0, ganador: false },
      { rol: "V", puntos: 0, ganador: false },
      { rol: "A", puntos: 6, ganador: false },
    ]);
  });

  it("5 jugadores, victoria del Rey con el leal muerto y duelo final", () => {
    const mesa = [j("King", true), j("Loyalist", false), j("Rebel", false), j("Rebel", false), j("Spy", false)];
    const r = puntuarRonda(mesa, "King", con({ loyalDeathOnLastRebelDeath: 1, spyFinalDuel: true }));
    expect(r.map((p) => p.puntos)).toEqual([42, 42, 9, 9, 6 + 4 + 10]);
  });

  it("5 jugadores, victoria rebelde con los dos vivos y trío final", () => {
    const mesa = [j("King", false), j("Loyalist", false), j("Rebel", true), j("Rebel", true), j("Spy", false)];
    const r = puntuarRonda(mesa, "Rebel", con({ spyFinalTrio: true }));
    expect(r.map((p) => p.puntos)).toEqual([0, 0, 49, 49, 6 + 0 + 10]);
    expect(r.map((p) => p.ganador)).toEqual([false, false, true, true, false]);
  });

  it("5 jugadores, victoria del espía", () => {
    const mesa = [j("King", false), j("Loyalist", false), j("Rebel", false), j("Rebel", false), j("Spy", true)];
    const r = puntuarRonda(mesa, "Spy", con({ loyalDeathOnLastRebelDeath: 1 }));
    expect(r.map((p) => p.puntos)).toEqual([16, 16, 9, 9, 75]);
    expect(r.map((p) => p.ganador)).toEqual([false, false, false, false, true]);
  });

  it("6 jugadores, victoria rebelde: el espía cobra por rebelde que haya matado", () => {
    const mesa = [
      j("King", false), j("Loyalist", false),
      j("Rebel", true), j("Rebel", false), j("Rebel", false), j("Spy", false),
    ];
    const r = puntuarRonda(mesa, "Rebel", con({ spyRebelKilled: 1, spyFinalTrio: true }));
    expect(r.map((p) => p.puntos)).toEqual([10, 10, 41, 41, 41, 8 + 5 + 15]);
  });

  it("7 jugadores, victoria del Rey con sus dos leales vivos", () => {
    const mesa = [
      j("King", true), j("Loyalist", true), j("Loyalist", true),
      j("Rebel", false), j("Rebel", false), j("Rebel", false), j("Spy", false),
    ];
    const r = puntuarRonda(mesa, "King", con({ spyFinalDuel: true }));
    expect(r.map((p) => p.puntos)).toEqual([51, 51, 51, 0, 0, 0, 8 + 0 + 14]);
  });
});

describe("puntuarRonda: dos espías", () => {
  // 10 jugadores: el único reparto de role_distributions lleva dos espías.
  const diez = (espiaVivo: boolean[]): JugadorRonda[] => [
    j("King", false), j("Loyalist", false), j("Loyalist", false), j("Loyalist", false),
    j("Rebel", false), j("Rebel", false), j("Rebel", false), j("Rebel", false),
    j("Spy", espiaVivo[0]), j("Spy", espiaVivo[1]),
  ];

  it("gana el espía vivo; el otro cobra la cantidad fija y no gana", () => {
    const r = puntuarRonda(diez([true, false]), "Spy", nada);
    expect(r[8]).toEqual({ rol: "A", puntos: 115, ganador: true });
    expect(r[9]).toEqual({ rol: "A", puntos: PUNTOS_ESPIA_NO_GANADOR, ganador: false });
    expect(PUNTOS_ESPIA_NO_GANADOR).toBe(48);
  });

  it("con victoria del espía tiene que quedar exactamente un espía vivo", () => {
    expect(validarRonda(diez([true, false]), "Spy", nada)).toEqual([]);
    expect(validarRonda(diez([true, true]), "Spy", nada)).toContain(
      "If Spy is the winner, exactly one spy must be alive"
    );
  });

  it("si no gana el espía, los dos cobran lo mismo", () => {
    const mesa = diez([false, false]);
    mesa[0] = j("King", true);
    const r = puntuarRonda(mesa, "King", nada);
    expect(r[8].puntos).toBe(r[9].puntos);
    expect(r[8].puntos).toBe(10 + 6 * 3);
  });
});

describe("validarRonda", () => {
  const espiaGana = [j("King", false), j("Loyalist", false), j("Rebel", false), j("Rebel", false), j("Spy", true)];

  it("una mesa correcta no da errores", () => {
    expect(validarRonda(espiaGana, "Spy", con({ loyalDeathOnLastRebelDeath: 1 }))).toEqual([]);
  });

  it("leales muertos al morir el último rebelde: el Rey no cuenta", () => {
    // Con un solo leal, como mucho 1. Al morir el último rebelde el Rey vivía:
    // si no, habrían ganado los rebeldes.
    expect(validarRonda(espiaGana, "Spy", con({ loyalDeathOnLastRebelDeath: 2 }))).toHaveLength(1);
  });

  it("los datos adicionales no pueden ser negativos", () => {
    expect(validarRonda(espiaGana, "Spy", con({ loyalDeathOnLastRebelDeath: -1 }))).not.toEqual([]);
    const seis = [
      j("King", false), j("Loyalist", false),
      j("Rebel", true), j("Rebel", false), j("Rebel", false), j("Spy", false),
    ];
    expect(validarRonda(seis, "Rebel", con({ spyRebelKilled: -1 }))).not.toEqual([]);
  });

  it("un dato que el bando ganador no usa no se valida", () => {
    // Con victoria rebelde en 5 no se pide loyalDeathOnLastRebelDeath: un valor
    // viejo del formulario no debe impedir enviar.
    const rebeldes = [j("King", false), j("Loyalist", false), j("Rebel", true), j("Rebel", true), j("Spy", false)];
    expect(validarRonda(rebeldes, "Rebel", con({ loyalDeathOnLastRebelDeath: 5 }))).toEqual([]);
  });

  it("sin Rey, o con un rebelde vivo cuando gana el Rey", () => {
    const sinRey = [j("Loyalist", true), j("Loyalist", true), j("Rebel", false), j("Rebel", false), j("Spy", false)];
    expect(validarRonda(sinRey, "King", nada)).toContain("King must be selected");
    const rebeldeVivo = [j("King", true), j("Loyalist", true), j("Rebel", true), j("Rebel", false), j("Spy", false)];
    expect(validarRonda(rebeldeVivo, "King", nada)).toContain(
      "If King is the winner, no rebel or spy must be alive"
    );
  });
});
