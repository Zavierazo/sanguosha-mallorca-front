import { describe, expect, it } from "vitest";
import { FASE_DUELO, FASE_TRIO_LEAL, FASE_TRIO_REBELDE, SIN_FASE } from "./config";
import {
  camposDatosAdicionales,
  CAMPO_CUATRO_POR_ESPIA,
  CAMPO_FASE_POR_ESPIA,
  CAMPO_LEALES_POR_ESPIA,
  CAMPO_REBELDES_POR_ESPIA,
  CAMPO_TRIO_ESPIA_MUERTO,
  CAMPO_TRIO_POR_ESPIA,
  claveEspia,
  fasesEspiaDeRonda,
  puntuarRonda,
  validarRonda,
  type DatosAdicionales,
  type JugadorRonda,
} from "./puntos";
import { reglasDe } from "./sistemas";

/**
 * Lo que se protege: el sistema 2026 (./config2026.ts). Las tablas de 6 y 8
 * vienen del reglamento del cliente; las de 5, 7, 9 y 10 están deducidas y
 * acordadas con él. Además, dos acoplamientos: el Rey, los leales y los
 * rebeldes cobran lo mismo que en 2024 (si alguien toca config.ts, 2026 cambia
 * con él, y eso es lo acordado), y la protección de la primera ronda la aplica
 * puntuarRonda a los ganadores, no las tablas.
 */

const R2024 = reglasDe("2024-01-01")!;
const R2026 = reglasDe("2026-12-01")!;

const nada: DatosAdicionales = {
  loyalDeathOnLastRebelDeath: 0,
  spyRebelKilled: 0,
  spyFinalDuel: false,
  spyFinalTrio: false,
  spyDeadFinalTrio: false,
  firstRoundWin: false,
  spyFinalStage: SIN_FASE,
  loyalDeathOnSpyDeath: 0,
  rebelDeathOnSpyDeath: 0,
  spyLastFourLoyalDead: false,
};
const con = (parcial: Partial<DatosAdicionales>): DatosAdicionales => ({ ...nada, ...parcial });

/** Leales y rebeldes de cada mesa con un espía (los repartos de config.ts). */
const REPARTO: Record<number, [number, number]> = { 5: [1, 2], 6: [1, 3], 7: [2, 3], 8: [2, 4], 9: [3, 4], 10: [3, 5] };

/**
 * Una mesa de `n`: Rey, leales, rebeldes y espías, en ese orden. `vivos` dice
 * cuántos de cada uno siguen vivos al final.
 */
function mesa(
  n: number,
  vivos: { rey?: boolean; leales?: number; rebeldes?: number; espias?: number },
  espias = 1
): JugadorRonda[] {
  const [leales, rebeldes] = espias === 2 ? [REPARTO[n][0], REPARTO[n][1] - 1] : REPARTO[n];
  const fila = (rol: string, total: number, vivosDe: number, prefijo: string) =>
    Array.from({ length: total }, (_, i) => ({ rol, vivo: i < vivosDe, nombre: `${prefijo}${i + 1}` }));
  return [
    { rol: "King", vivo: vivos.rey ?? false, nombre: "Rey" },
    ...fila("Loyalist", leales, vivos.leales ?? 0, "L"),
    ...fila("Rebel", rebeldes, vivos.rebeldes ?? 0, "V"),
    ...fila("Spy", espias, vivos.espias ?? 0, "A"),
  ];
}
const puntos = (m: JugadorRonda[], ganador: string, d: DatosAdicionales) =>
  puntuarRonda(R2026, m, ganador, d).map((p) => p.puntos);
const espia = (m: JugadorRonda[], ganador: string, d: DatosAdicionales) => puntos(m, ganador, d).at(-1);

describe("2026: el Rey, los leales y los rebeldes cobran lo mismo que en 2024", () => {
  const rondas: [string, JugadorRonda[], string, DatosAdicionales][] = [];
  for (const n of [5, 6, 7, 8, 9, 10]) {
    const [leales, rebeldes] = REPARTO[n];
    for (let l = 0; l <= leales; l++) {
      for (let muertos = 0; muertos <= leales - l; muertos++) {
        rondas.push([`${n}, gana el Rey, ${l} leales vivos`, mesa(n, { rey: true, leales: l }), "King", con({ loyalDeathOnLastRebelDeath: muertos })]);
      }
    }
    for (let r = 1; r <= rebeldes; r++) {
      rondas.push([`${n}, ganan los rebeldes, ${r} vivos`, mesa(n, { rebeldes: r }), "Rebel", nada]);
    }
    rondas.push([`${n}, gana el espía`, mesa(n, { espias: 1 }), "Spy", con({ loyalDeathOnLastRebelDeath: 1 })]);
  }
  it.each(rondas)("%s", (_, m, ganador, d) => {
    const sinEspia = (r: { rol: string }[]) => r.filter((p) => p.rol !== "A");
    expect(sinEspia(puntuarRonda(R2026, m, ganador, d))).toEqual(sinEspia(puntuarRonda(R2024, m, ganador, d)));
  });
});

describe("2026: el espía en las mesas de 6 y 8 (las del reglamento)", () => {
  it("8, gana el Rey: base 9, o 13 si llegó a los últimos cuatro con un leal muerto; +5 por leal muerto cuando murió", () => {
    const m = mesa(8, { rey: true, leales: 1 });
    expect(espia(m, "King", nada)).toBe(9);
    expect(espia(m, "King", con({ loyalDeathOnSpyDeath: 1 }))).toBe(9 + 5);
    expect(espia(m, "King", con({ loyalDeathOnSpyDeath: 1, spyLastFourLoyalDead: true }))).toBe(13 + 5);
  });

  it("8, gana el Rey: +15 por el trío con leal o +20 por el trío con rebelde, sólo uno", () => {
    const m = mesa(8, { rey: true, leales: 1 });
    expect(espia(m, "King", con({ spyFinalStage: FASE_TRIO_LEAL }))).toBe(9 + 15);
    const todos = mesa(8, { rey: true });
    expect(espia(todos, "King", con({ spyFinalStage: FASE_TRIO_REBELDE, loyalDeathOnSpyDeath: 2 }))).toBe(13 + 10 + 20);
  });

  it("8, ganan los rebeldes: +5 por rebelde muerto cuando murió el espía, +15 por el trío", () => {
    const m = mesa(8, { rebeldes: 1 });
    expect(espia(m, "Rebel", con({ rebelDeathOnSpyDeath: 2, spyFinalTrio: true }))).toBe(13 + 10 + 15);
    expect(espia(m, "Rebel", con({ rebelDeathOnSpyDeath: 2, spyLastFourLoyalDead: true }))).toBe(13 + 10);
  });

  it("8, ganan los rebeldes con el espía vivo: cuentan los rebeldes muertos al morir el Rey (los del final)", () => {
    const m = mesa(8, { rebeldes: 2, espias: 1 });
    expect(espia(m, "Rebel", con({ rebelDeathOnSpyDeath: 0 }))).toBe(9 + 2 * 5);
  });

  // Lo que se protege: el campo se oculta con el espía vivo (decisión del
  // cliente), así que un número que quedó escrito no puede contar.
  it("con el espía vivo no se pregunta cuántos rebeldes había muertos, y lo escrito no cuenta", () => {
    const vivo = mesa(8, { rebeldes: 2, espias: 1 });
    expect(camposDatosAdicionales(R2026, vivo, "Rebel")).not.toContain("rebelDeathOnSpyDeath");
    expect(camposDatosAdicionales(R2026, mesa(8, { rebeldes: 2 }), "Rebel")).toContain("rebelDeathOnSpyDeath");
    expect(espia(vivo, "Rebel", con({ rebelDeathOnSpyDeath: 1 }))).toBe(9 + 2 * 5);
    // El mismo array en cada llamada: el modal memoriza el schema por él.
    expect(camposDatosAdicionales(R2026, vivo, "Rebel")).toBe(camposDatosAdicionales(R2026, vivo, "Rebel"));
  });

  it("8, gana el espía: 85; el Rey y los leales 20", () => {
    const r = puntos(mesa(8, { espias: 1 }), "Spy", con({ loyalDeathOnLastRebelDeath: 2 }));
    expect(r).toEqual([20, 20, 20, 10, 10, 10, 10, 85]);
  });

  it("6, gana el Rey: 8, +4 si había muerto el leal, +14 por el duelo o +18 por el trío con rebelde", () => {
    const m = mesa(6, { rey: true });
    expect(espia(m, "King", con({ loyalDeathOnSpyDeath: 1, spyFinalStage: FASE_DUELO }))).toBe(8 + 4 + 14);
    expect(espia(m, "King", con({ loyalDeathOnSpyDeath: 1, spyFinalStage: FASE_TRIO_REBELDE }))).toBe(8 + 4 + 18);
  });

  it("6, ganan los rebeldes: 8, +4 por rebelde muerto, +14 por el trío; gana el espía: 75", () => {
    expect(espia(mesa(6, { rebeldes: 1 }), "Rebel", con({ rebelDeathOnSpyDeath: 2, spyFinalTrio: true }))).toBe(8 + 8 + 14);
    expect(puntos(mesa(6, { espias: 1 }), "Spy", nada)).toEqual([18, 18, 0, 0, 0, 75]);
  });

  it("la base 13 sólo existe de 7 a 10: en 5 y 6 ni se pregunta ni suma", () => {
    for (const n of [5, 6, 7, 8, 9, 10]) {
      const pregunta = (ganador: string, m: JugadorRonda[]) =>
        camposDatosAdicionales(R2026, m, ganador).includes("spyLastFourLoyalDead");
      expect(pregunta("King", mesa(n, { rey: true }))).toBe(n >= 7);
      expect(pregunta("Rebel", mesa(n, { rebeldes: 1 }))).toBe(n >= 7);
      expect(pregunta("Spy", mesa(n, { espias: 1 }))).toBe(false);
    }
    expect(espia(mesa(6, { rey: true }), "King", con({ spyLastFourLoyalDead: true }))).toBe(8);
  });
});

/*
 * Lo que se protege: hay fases que obligan a haber pasado por los últimos
 * cuatro con un leal muerto (decisión del cliente). El formulario marca la
 * casilla solo, pero los puntos no dependen de ello: si por lo que sea no
 * llega marcada, la base 13 se cobra igual. Y donde la fase NO lo implica
 * (trío con leal en 7 y 8), manda la casilla.
 */
describe("2026: la base 13 implícita en la fase", () => {
  it("gana el Rey: el trío con rebelde la implica de 7 a 10; el trío con leal, sólo en 9 y 10", () => {
    const sinCasilla = (n: number, fase: string, leales: number) =>
      espia(mesa(n, { rey: true }), "King", con({ spyFinalStage: fase, loyalDeathOnSpyDeath: leales }));
    expect(sinCasilla(8, FASE_TRIO_REBELDE, 2)).toBe(13 + 10 + 20);
    expect(sinCasilla(7, FASE_TRIO_REBELDE, 2)).toBe(12 + 10 + 19);
    expect(sinCasilla(9, FASE_TRIO_LEAL, 2)).toBe(13 + 10 + 15);
    expect(sinCasilla(10, FASE_TRIO_LEAL, 2)).toBe(14 + 12 + 16);
    // En 7 y 8 el trío con leal no: los cuatro últimos pudieron ser Rey + leal + leal + espía.
    expect(sinCasilla(8, FASE_TRIO_LEAL, 1)).toBe(9 + 5 + 15);
    expect(sinCasilla(7, FASE_TRIO_LEAL, 1)).toBe(8 + 5 + 14);
  });

  it("ganan los rebeldes: el trío la implica de 7 a 10", () => {
    expect(espia(mesa(8, { rebeldes: 1 }), "Rebel", con({ spyFinalTrio: true, rebelDeathOnSpyDeath: 1 }))).toBe(13 + 5 + 15);
    expect(espia(mesa(6, { rebeldes: 1 }), "Rebel", con({ spyFinalTrio: true, rebelDeathOnSpyDeath: 1 }))).toBe(8 + 4 + 14);
  });

  it("con dos espías, cada uno según su fase", () => {
    const m = mesa(8, { rey: true }, 2);
    const d = con({
      faseFinalPorEspia: { [claveEspia("A1")]: SIN_FASE, [claveEspia("A2")]: FASE_TRIO_REBELDE },
      lealesMuertosPorEspia: { [claveEspia("A1")]: 0, [claveEspia("A2")]: 2 },
      ultimosCuatroPorEspia: { [claveEspia("A1")]: false, [claveEspia("A2")]: false },
    });
    expect(puntos(m, "King", d).slice(-2)).toEqual([9, 13 + 10 + 20]);
  });
});

describe("2026: las cifras deducidas para 5, 7, 9 y 10 (acordadas con el cliente)", () => {
  // [mesa, fase menor, gana el Rey con la menor, con el trío Rey + espía +
  //  rebelde, ganan los rebeldes con un rebelde muerto y el trío, gana el espía].
  // Los tríos que implican la base 13 la cobran (ver "la base 13 implícita").
  it.each([
    [5, FASE_DUELO, 6 + 10, 6 + 14, 6 + 5 + 10, 65],
    [7, FASE_TRIO_LEAL, 8 + 14, 12 + 19, 12 + 4 + 14, 80],
    [9, FASE_TRIO_LEAL, 13 + 15, 13 + 20, 13 + 4 + 15, 95],
    [10, FASE_TRIO_LEAL, 14 + 16, 14 + 22, 14 + 5 + 16, 105],
  ])("%i jugadores", (n, menor, conMenor, conTrio, rebeldes, gana) => {
    const rey = mesa(n, { rey: true });
    expect(fasesEspiaDeRonda(R2026, n, "King")).toEqual([menor, FASE_TRIO_REBELDE]);
    expect(espia(rey, "King", con({ spyFinalStage: menor }))).toBe(conMenor);
    expect(espia(rey, "King", con({ spyFinalStage: FASE_TRIO_REBELDE }))).toBe(conTrio);
    expect(espia(mesa(n, { rebeldes: 1 }), "Rebel", con({ rebelDeathOnSpyDeath: 1, spyFinalTrio: true }))).toBe(rebeldes);
    expect(espia(mesa(n, { espias: 1 }), "Spy", nada)).toBe(gana);
  });

  it("por leal muerto: 4 en 5, 5 en 7 y 9, 6 en 10; base 13: 12, 13 y 14", () => {
    expect(espia(mesa(5, { rey: true }), "King", con({ loyalDeathOnSpyDeath: 1 }))).toBe(6 + 4);
    expect(espia(mesa(7, { rey: true }), "King", con({ loyalDeathOnSpyDeath: 2, spyLastFourLoyalDead: true }))).toBe(12 + 10);
    expect(espia(mesa(9, { rey: true }), "King", con({ loyalDeathOnSpyDeath: 1, spyLastFourLoyalDead: true }))).toBe(13 + 5);
    expect(espia(mesa(10, { rey: true }), "King", con({ loyalDeathOnSpyDeath: 3, spyLastFourLoyalDead: true }))).toBe(14 + 18);
  });
});

describe("2026: protección de la primera ronda", () => {
  it("gana el Rey: el Rey y los leales, también el muerto, cobran 5 menos; el resto igual", () => {
    const m = mesa(8, { rey: true, leales: 1 });
    const d = con({ loyalDeathOnLastRebelDeath: 1, loyalDeathOnSpyDeath: 1 });
    const sin = puntos(m, "King", d);
    const conProteccion = puntos(m, "King", { ...d, firstRoundWin: true });
    expect(conProteccion).toEqual(sin.map((p, i) => (i <= 2 ? p - 5 : p)));
  });

  it("ganan los rebeldes y gana el espía: sólo los ganadores", () => {
    const rebeldes = mesa(6, { rebeldes: 1 });
    expect(puntos(rebeldes, "Rebel", con({ firstRoundWin: true }))).toEqual([10, 10, 41 - 5, 41 - 5, 41 - 5, 8]);
    const espiaGana = mesa(5, { espias: 1 });
    expect(puntos(espiaGana, "Spy", con({ firstRoundWin: true }))).toEqual([16, 16, 0, 0, 60]);
  });

  it("con dos espías y victoria del espía, sólo pierde 5 el que gana", () => {
    const m = mesa(8, { espias: 1 }, 2);
    const r = puntos(m, "Spy", con({ firstRoundWin: true, spyDeadFinalTrio: true }));
    expect(r.slice(-2)).toEqual([85 - 5, 19 + 15]);
  });

  it("en 2024 la casilla no resta nada", () => {
    const m = mesa(8, { rey: true, leales: 2 });
    expect(puntuarRonda(R2024, m, "King", con({ firstRoundWin: true }))).toEqual(puntuarRonda(R2024, m, "King", nada));
  });
});

describe("2026: el espía muerto cuando gana el otro espía", () => {
  // Como en 2024 salvo el trío Rey + espía + espía de la mesa de 10: +22, no
  // +16 (decisión del cliente).
  it.each([
    [6, 4, 14, 75],
    [8, 19, 15, 85],
    [10, 28, 22, 105],
  ])("mesa de %i: cobra %i, más %i con el trío final", (n, base, trio, gana) => {
    const m = mesa(n, { espias: 1 }, 2);
    expect(validarRonda(R2026, m, "Spy", nada)).toEqual([]);
    expect(puntos(m, "Spy", nada).slice(-2)).toEqual([gana, base]);
    expect(puntos(m, "Spy", con({ spyDeadFinalTrio: true })).slice(-2)).toEqual([gana, base + trio]);
  });

  it("en 2024 la mesa de 10 sigue con +16", () => {
    const m = mesa(10, { espias: 1 }, 2);
    expect(puntuarRonda(R2024, m, "Spy", con({ spyDeadFinalTrio: true })).at(-1)?.puntos).toBe(28 + 16);
  });
});

describe("2026: validación de los datos del espía", () => {
  const errores = (m: JugadorRonda[], ganador: string, d: DatosAdicionales) => validarRonda(R2026, m, ganador, d);

  it("los leales muertos al morir el espía no pasan de los leales muertos (sin el Rey)", () => {
    const m = mesa(8, { rey: true, leales: 1 });
    expect(errores(m, "King", con({ loyalDeathOnSpyDeath: 1 }))).toEqual([]);
    expect(errores(m, "King", con({ loyalDeathOnSpyDeath: 2 }))).not.toEqual([]);
    expect(errores(m, "King", con({ loyalDeathOnSpyDeath: -1 }))).not.toEqual([]);
  });

  it("con el duelo o el trío con rebelde, todos los leales habían muerto al morir el espía", () => {
    const m = mesa(8, { rey: true });
    expect(errores(m, "King", con({ spyFinalStage: FASE_TRIO_REBELDE, loyalDeathOnSpyDeath: 2 }))).toEqual([]);
    expect(errores(m, "King", con({ spyFinalStage: FASE_TRIO_REBELDE, loyalDeathOnSpyDeath: 1 }))).not.toEqual([]);
  });

  it("el duelo, sin leales vivos, y sólo en las mesas que lo tienen", () => {
    expect(errores(mesa(6, { rey: true, leales: 1 }), "King", con({ spyFinalStage: FASE_DUELO }))).not.toEqual([]);
    expect(errores(mesa(6, { rey: true }), "King", con({ spyFinalStage: FASE_DUELO, loyalDeathOnSpyDeath: 1 }))).toEqual([]);
    expect(errores(mesa(8, { rey: true }), "King", con({ spyFinalStage: FASE_DUELO, loyalDeathOnSpyDeath: 2 }))).not.toEqual([]);
  });

  it("los rebeldes muertos al morir el espía no pasan de los rebeldes muertos; con el espía vivo no se miran", () => {
    expect(errores(mesa(8, { rebeldes: 1 }), "Rebel", con({ rebelDeathOnSpyDeath: 3 }))).toEqual([]);
    expect(errores(mesa(8, { rebeldes: 1 }), "Rebel", con({ rebelDeathOnSpyDeath: 4 }))).not.toEqual([]);
    expect(errores(mesa(8, { rebeldes: 1, espias: 1 }), "Rebel", con({ rebelDeathOnSpyDeath: 9 }))).toEqual([]);
  });

  it("los últimos cuatro con un leal muerto exigen algún leal muerto", () => {
    expect(errores(mesa(8, { rey: true, leales: 2 }), "King", con({ spyLastFourLoyalDead: true }))).not.toEqual([]);
    expect(errores(mesa(8, { rey: true, leales: 1 }), "King", con({ spyLastFourLoyalDead: true }))).toEqual([]);
  });

  it("lo que el bando ganador no pregunta no impide enviar", () => {
    // Gana el espía: ni fase ni muertos al morir el espía.
    const m = mesa(8, { espias: 1 });
    expect(errores(m, "Spy", con({ spyFinalStage: FASE_DUELO, loyalDeathOnSpyDeath: 9, rebelDeathOnSpyDeath: -3 }))).toEqual([]);
  });
});

describe("2026 con dos espías", () => {
  const dosEspias = (d: Partial<DatosAdicionales>) => {
    const k1 = claveEspia("A1");
    const k2 = claveEspia("A2");
    const por = <T,>(a: T, b: T) => ({ [k1]: a, [k2]: b });
    return con({
      faseFinalPorEspia: por(SIN_FASE, SIN_FASE),
      lealesMuertosPorEspia: por(0, 0),
      rebeldesMuertosPorEspia: por(0, 0),
      ultimosCuatroPorEspia: por(false, false),
      trioFinalPorEspia: por(false, false),
      ...d,
    });
  };

  it("las preguntas del espía se hacen por espía", () => {
    expect(camposDatosAdicionales(R2026, mesa(8, { rey: true }, 2), "King")).toEqual([
      "loyalDeathOnLastRebelDeath",
      CAMPO_LEALES_POR_ESPIA,
      CAMPO_FASE_POR_ESPIA,
      CAMPO_CUATRO_POR_ESPIA,
      "firstRoundWin",
    ]);
    expect(camposDatosAdicionales(R2026, mesa(6, { rebeldes: 1 }, 2), "Rebel")).toEqual([
      CAMPO_REBELDES_POR_ESPIA,
      CAMPO_TRIO_POR_ESPIA,
      "firstRoundWin",
    ]);
    expect(camposDatosAdicionales(R2026, mesa(10, { espias: 1 }, 2), "Spy")).toEqual([
      "loyalDeathOnLastRebelDeath",
      "firstRoundWin",
      CAMPO_TRIO_ESPIA_MUERTO,
    ]);
  });

  it("8, gana el Rey: cada espía cobra con sus datos", () => {
    const m = mesa(8, { rey: true }, 2);
    const d = dosEspias({
      faseFinalPorEspia: { [claveEspia("A1")]: SIN_FASE, [claveEspia("A2")]: FASE_TRIO_REBELDE },
      lealesMuertosPorEspia: { [claveEspia("A1")]: 0, [claveEspia("A2")]: 2 },
      ultimosCuatroPorEspia: { [claveEspia("A1")]: false, [claveEspia("A2")]: true },
    });
    expect(validarRonda(R2026, m, "King", d)).toEqual([]);
    expect(puntos(m, "King", d).slice(-2)).toEqual([9, 13 + 10 + 20]);
  });

  it("10, ganan los rebeldes: los rebeldes muertos de cada espía; el vivo cuenta los del final", () => {
    const m = mesa(10, { rebeldes: 1, espias: 1 }, 2);
    const d = dosEspias({ rebeldesMuertosPorEspia: { [claveEspia("A1")]: 0, [claveEspia("A2")]: 1 } });
    expect(validarRonda(R2026, m, "Rebel", d)).toEqual([]);
    // A1 vive (3 rebeldes muertos al final); A2 murió con 1.
    expect(puntos(m, "Rebel", d).slice(-2)).toEqual([10 + 3 * 5, 10 + 5]);
  });

  it("sólo un espía puede haber llegado a una fase final", () => {
    const m = mesa(8, { rey: true }, 2);
    const d = dosEspias({
      faseFinalPorEspia: { [claveEspia("A1")]: FASE_TRIO_LEAL, [claveEspia("A2")]: FASE_TRIO_LEAL },
    });
    expect(validarRonda(R2026, m, "King", d)).not.toEqual([]);
  });
});
