import { describe, expect, it } from "vitest";
import { pointByNumberPlayers } from "./config";
import {
  camposDatosAdicionales,
  CAMPO_DUELO_POR_ESPIA,
  CAMPO_MATADOS_POR_ESPIA,
  CAMPO_TRIO_ESPIA_MUERTO,
  CAMPO_TRIO_POR_ESPIA,
  puntuarRonda,
  SIN_ESPIA,
  validarRonda,
  type DatosAdicionales,
  type JugadorRonda,
} from "./puntos";
import { reglasDe } from "./sistemas";

// Por su id y no REGLAS_ACTUALES: el actual pasa a ser 2026 el 1 de enero de 2027.
const R2024 = reglasDe("2024-01-01")!;

/**
 * Lo que se protege: que los puntos de cada rol salgan como dicen las tablas de
 * 2024 (el PDF original; hoy public/docs/Puntuaciones_2024.html), y que la validación no deje pasar datos
 * adicionales imposibles (entran tal cual en los puntos de toda la mesa).
 */

const nada: DatosAdicionales = {
  loyalDeathOnLastRebelDeath: 0,
  spyRebelKilled: 0,
  spyFinalDuel: false,
  spyFinalTrio: false,
  spyDeadFinalTrio: false,
};
const con = (parcial: Partial<DatosAdicionales>): DatosAdicionales => ({ ...nada, ...parcial });
const j = (rol: string, vivo: boolean): JugadorRonda => ({ rol, vivo });

describe("puntuarRonda: tablas de 2024", () => {
  it("5 jugadores, victoria del Rey con el leal vivo: Rey y Leal 48 y ganan", () => {
    const mesa = [j("King", true), j("Loyalist", true), j("Rebel", false), j("Rebel", false), j("Spy", false)];
    expect(puntuarRonda(R2024, mesa, "King", nada)).toEqual([
      { rol: "R", puntos: 48, ganador: true },
      { rol: "L", puntos: 48, ganador: true },
      { rol: "V", puntos: 0, ganador: false },
      { rol: "V", puntos: 0, ganador: false },
      { rol: "A", puntos: 6, ganador: false },
    ]);
  });

  it("5 jugadores, victoria del Rey con el leal muerto y duelo final", () => {
    const mesa = [j("King", true), j("Loyalist", false), j("Rebel", false), j("Rebel", false), j("Spy", false)];
    const r = puntuarRonda(R2024, mesa, "King", con({ loyalDeathOnLastRebelDeath: 1, spyFinalDuel: true }));
    expect(r.map((p) => p.puntos)).toEqual([42, 42, 9, 9, 6 + 4 + 10]);
  });

  it("5 jugadores, victoria rebelde con los dos vivos y trío final", () => {
    const mesa = [j("King", false), j("Loyalist", false), j("Rebel", true), j("Rebel", true), j("Spy", false)];
    const r = puntuarRonda(R2024, mesa, "Rebel", con({ spyFinalTrio: true }));
    expect(r.map((p) => p.puntos)).toEqual([0, 0, 49, 49, 6 + 0 + 10]);
    expect(r.map((p) => p.ganador)).toEqual([false, false, true, true, false]);
  });

  it("5 jugadores, victoria del espía", () => {
    const mesa = [j("King", false), j("Loyalist", false), j("Rebel", false), j("Rebel", false), j("Spy", true)];
    const r = puntuarRonda(R2024, mesa, "Spy", con({ loyalDeathOnLastRebelDeath: 1 }));
    expect(r.map((p) => p.puntos)).toEqual([16, 16, 9, 9, 75]);
    expect(r.map((p) => p.ganador)).toEqual([false, false, false, false, true]);
  });

  it("6 jugadores, victoria rebelde: el espía cobra por rebelde que haya matado", () => {
    const mesa = [
      j("King", false), j("Loyalist", false),
      j("Rebel", true), j("Rebel", false), j("Rebel", false), j("Spy", false),
    ];
    const r = puntuarRonda(R2024, mesa, "Rebel", con({ spyRebelKilled: 1, spyFinalTrio: true }));
    expect(r.map((p) => p.puntos)).toEqual([10, 10, 41, 41, 41, 8 + 5 + 15]);
  });

  it("7 jugadores, victoria del Rey con sus dos leales vivos", () => {
    const mesa = [
      j("King", true), j("Loyalist", true), j("Loyalist", true),
      j("Rebel", false), j("Rebel", false), j("Rebel", false), j("Spy", false),
    ];
    const r = puntuarRonda(R2024, mesa, "King", con({ spyFinalDuel: true }));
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

  /** Una mesa de `n` (8 o 10) con dos espías y victoria del primero. */
  const conDosEspias = (n: number): JugadorRonda[] => {
    const leales = n === 10 ? 3 : 2;
    const rebeldes = n - 3 - leales;
    return [
      j("King", false),
      ...Array.from({ length: leales }, () => j("Loyalist", false)),
      ...Array.from({ length: rebeldes }, () => j("Rebel", false)),
      j("Spy", true),
      j("Spy", false),
    ];
  };

  // Base y extra por el trío final del espía muerto (decisión del cliente) y
  // lo que cobra el espía ganador según las tablas de 2024.
  it.each([
    [8, 19, 34, 95],
    [10, 28, 44, 115],
  ])("mesa de %i: el espía muerto cobra %i, o %i con el trío final", (n, base, conTrio, ganador) => {
    const mesa = conDosEspias(n);
    expect(mesa).toHaveLength(n);
    expect(validarRonda(R2024, mesa, "Spy", nada)).toEqual([]);
    const sin = puntuarRonda(R2024, mesa, "Spy", nada);
    expect(sin[n - 2]).toEqual({ rol: "A", puntos: ganador, ganador: true });
    expect(sin[n - 1]).toEqual({ rol: "A", puntos: base, ganador: false });
    const con_ = puntuarRonda(R2024, mesa, "Spy", con({ spyDeadFinalTrio: true }));
    expect(con_[n - 2]).toEqual({ rol: "A", puntos: ganador, ganador: true });
    expect(con_[n - 1]).toEqual({ rol: "A", puntos: conTrio, ganador: false });
  });

  // 6 = Rey + 1 leal + 2 rebeldes + 2 espías (role_distributions). El espía
  // muerto cobra 4, más 14 por el trío final (decisión del cliente).
  it("mesa de 6 con dos espías: valida, y el espía muerto cobra 4 o 18", () => {
    const seis = [
      j("King", false), j("Loyalist", false), j("Rebel", false), j("Rebel", false),
      j("Spy", true), j("Spy", false),
    ];
    expect(validarRonda(R2024, seis, "Spy", nada)).toEqual([]);
    expect(puntuarRonda(R2024, seis, "Spy", nada).slice(4)).toEqual([
      { rol: "A", puntos: 85, ganador: true },
      { rol: "A", puntos: 4, ganador: false },
    ]);
    expect(puntuarRonda(R2024, seis, "Spy", con({ spyDeadFinalTrio: true }))[5].puntos).toBe(18);
  });

  it("mesa de 6: tres rebeldes y dos espías no cuadra", () => {
    const mal = [
      j("King", true), j("Rebel", false), j("Rebel", false), j("Rebel", false),
      j("Spy", false), j("Spy", false),
    ];
    expect(validarRonda(R2024, mal, "King", nada)).toContain("Loyalist must be between 1 and 1");
  });


  it("si no gana el espía, la casilla marcada no cambia nada", () => {
    const rey = diez([false, false]);
    rey[0] = j("King", true);
    expect(puntuarRonda(R2024, rey, "King", con({ spyDeadFinalTrio: true }))).toEqual(
      puntuarRonda(R2024, rey, "King", nada)
    );
    const rebeldes = diez([false, false]);
    rebeldes[4] = j("Rebel", true);
    expect(puntuarRonda(R2024, rebeldes, "Rebel", con({ spyDeadFinalTrio: true }))).toEqual(
      puntuarRonda(R2024, rebeldes, "Rebel", nada)
    );
  });

  it("con victoria del espía tiene que quedar exactamente un espía vivo", () => {
    expect(validarRonda(R2024, diez([true, false]), "Spy", nada)).toEqual([]);
    expect(validarRonda(R2024, diez([true, true]), "Spy", nada)).toContain(
      "If Spy is the winner, exactly one spy must be alive"
    );
  });

  it("si no gana el espía y ninguno se lleva bonus, los dos cobran lo mismo", () => {
    const mesa = diez([false, false]);
    mesa[0] = j("King", true);
    const r = puntuarRonda(R2024, mesa, "King", nada);
    expect(r[8].puntos).toBe(r[9].puntos);
    expect(r[8].puntos).toBe(10 + 6 * 3);
  });
});

/*
 * Con dos espías y victoria del Rey o de los rebeldes, cada espía cobra sólo
 * SUS bonus (decisión del cliente): en el duelo final sólo cabe uno; al trío
 * final pueden llegar uno (rey + espía + rebelde) o los dos (rey + espía +
 * espía); y cada uno cobra los rebeldes que mató él. Antes la casilla era de
 * la mesa y los dos cobraban el bonus. La base y lo que va por leales o
 * rebeldes muertos sigue siendo igual para los dos. Con un solo espía, todo
 * como siempre.
 */
describe("puntuarRonda: bonus de cada espía con dos espías", () => {
  /** Una mesa de `n` con dos espías (Ana y Bea) muertos y el ganador vivo. */
  const mesaDosEspias = (n: number, ganador: "King" | "Rebel"): JugadorRonda[] => {
    const leales = n === 10 ? 3 : 2;
    const rebeldes = n - 3 - leales;
    return [
      { rol: "King", vivo: ganador === "King", nombre: "Rey" },
      ...Array.from({ length: leales }, (_, i) => ({ rol: "Loyalist", vivo: false, nombre: `L${i}` })),
      ...Array.from({ length: rebeldes }, (_, i) => ({
        rol: "Rebel",
        vivo: ganador === "Rebel" && i === 0,
        nombre: `V${i}`,
      })),
      { rol: "Spy", vivo: false, nombre: "Ana" },
      { rol: "Spy", vivo: false, nombre: "Bea" },
    ];
  };
  const espias = (r: { puntos: number }[]) => r.slice(-2).map((p) => p.puntos);

  it("8 jugadores, gana el Rey y llega al duelo final Ana: sólo ella cobra el bonus", () => {
    const mesa = mesaDosEspias(8, "King");
    const datos = con({ loyalDeathOnLastRebelDeath: 2, espiaDueloFinal: "Ana" });
    expect(validarRonda(R2024, mesa, "King", datos)).toEqual([]);
    // 9 + 5 por cada leal muerto (los 2 y el Rey no, que vive) + 15 del duelo.
    expect(espias(puntuarRonda(R2024, mesa, "King", datos))).toEqual([9 + 5 * 2 + 15, 9 + 5 * 2]);
  });

  it("10 jugadores, gana el rebelde con trío rey + espía + espía: los dos cobran el trío", () => {
    const mesa = mesaDosEspias(10, "Rebel");
    const datos = con({ trioFinalPorEspia: { Ana: true, Bea: true } });
    expect(validarRonda(R2024, mesa, "Rebel", datos)).toEqual([]);
    const muertos = 3; // de 4 rebeldes vive uno
    expect(espias(puntuarRonda(R2024, mesa, "Rebel", datos))).toEqual([
      10 + 5 * muertos + 16,
      10 + 5 * muertos + 16,
    ]);
  });

  it("10 jugadores, gana el rebelde con trío rey + espía + rebelde: sólo lo cobra quien llegó", () => {
    const mesa = mesaDosEspias(10, "Rebel");
    const datos = con({ trioFinalPorEspia: { Ana: true, Bea: false } });
    expect(validarRonda(R2024, mesa, "Rebel", datos)).toEqual([]);
    const muertos = 3; // de 4 rebeldes vive uno
    expect(espias(puntuarRonda(R2024, mesa, "Rebel", datos))).toEqual([10 + 5 * muertos + 16, 10 + 5 * muertos]);
  });

  it("8 jugadores, gana el rebelde: cada espía cobra los rebeldes que mató él", () => {
    const mesa = mesaDosEspias(8, "Rebel");
    // De 3 rebeldes mueren 2, los dos a manos de Bea.
    const datos = con({
      rebeldesMatadosPorEspia: { Ana: 0, Bea: 2 },
      trioFinalPorEspia: { Bea: true },
    });
    expect(validarRonda(R2024, mesa, "Rebel", datos)).toEqual([]);
    expect(espias(puntuarRonda(R2024, mesa, "Rebel", datos))).toEqual([9, 9 + 5 * 2 + 15]);
  });

  it("valida que el espía del duelo sea uno de los dos, y que no maten más rebeldes que los muertos", () => {
    expect(
      validarRonda(R2024, mesaDosEspias(8, "King"), "King", con({ espiaDueloFinal: "Rey" }))
    ).not.toEqual([]);
    expect(
      validarRonda(R2024, mesaDosEspias(8, "King"), "King", con({ espiaDueloFinal: SIN_ESPIA }))
    ).toEqual([]);
    // En la mesa de 8 con victoria rebelde mueren 2 de los 3 rebeldes.
    expect(
      validarRonda(R2024, mesaDosEspias(8, "Rebel"), "Rebel", con({ rebeldesMatadosPorEspia: { Ana: 2, Bea: 1 } }))
    ).not.toEqual([]);
    expect(
      validarRonda(R2024, mesaDosEspias(8, "Rebel"), "Rebel", con({ rebeldesMatadosPorEspia: { Ana: -1, Bea: 0 } }))
    ).not.toEqual([]);
  });

  it("las casillas de la mesa (de un solo espía) no cuentan con dos espías", () => {
    const mesa = mesaDosEspias(8, "King");
    expect(puntuarRonda(R2024, mesa, "King", con({ spyFinalDuel: true }))).toEqual(
      puntuarRonda(R2024, mesa, "King", nada)
    );
  });
});

describe("camposDatosAdicionales: las preguntas por espía", () => {
  const mesaDe8 = (espias: number): JugadorRonda[] => [
    j("King", true), j("Loyalist", false), j("Loyalist", false),
    j("Rebel", false), j("Rebel", false), j("Rebel", false),
    j("Spy", false), j(espias === 2 ? "Spy" : "Rebel", false),
  ];

  it("con dos espías sustituyen a las de la mesa; con uno, lo de config.ts tal cual", () => {
    expect(camposDatosAdicionales(R2024, mesaDe8(2), "King")).toEqual([
      "loyalDeathOnLastRebelDeath",
      CAMPO_DUELO_POR_ESPIA,
    ]);
    expect(camposDatosAdicionales(R2024, mesaDe8(2), "Rebel")).toEqual([
      CAMPO_TRIO_POR_ESPIA,
      CAMPO_MATADOS_POR_ESPIA,
    ]);
    expect(camposDatosAdicionales(R2024, mesaDe8(1), "King")).toBe(pointByNumberPlayers[8].king.required);
    expect(camposDatosAdicionales(R2024, mesaDe8(1), "Rebel")).toBe(pointByNumberPlayers[8].rebel.required);
    // El mismo array en cada llamada: el modal memoriza el schema por él.
    expect(camposDatosAdicionales(R2024, mesaDe8(2), "Rebel")).toBe(
      camposDatosAdicionales(R2024, mesaDe8(2), "Rebel")
    );
  });
});

describe("camposDatosAdicionales: cuándo se pregunta por el trío del espía muerto", () => {
  // Si la pregunta no sale cuando toca, el espía muerto se queda sin sus
  // puntos de trío sin que nadie lo note; si sale cuando no toca, confunde.
  /** Mesa de 8: Rey + 2 leales + 3 rebeldes y dos asientos de espía (o leal). */
  const ocho = (espias: number): JugadorRonda[] => [
    j("King", false), j("Loyalist", false), j("Loyalist", false),
    ...Array.from({ length: 3 }, () => j("Rebel", false)),
    ...Array.from({ length: 2 }, (_, i) => j(i < espias ? "Spy" : "Loyalist", i === 0)),
  ];

  it("victoria del espía con dos espías: se añade a lo de config.ts", () => {
    const campos = camposDatosAdicionales(R2024, ocho(2), "Spy");
    expect(campos).toEqual(["loyalDeathOnLastRebelDeath", CAMPO_TRIO_ESPIA_MUERTO]);
    // El mismo array en cada llamada: el modal memoriza el schema por él.
    expect(camposDatosAdicionales(R2024, ocho(2), "Spy")).toBe(campos);
  });

  it("con un solo espía o con otro ganador no se pregunta", () => {
    expect(camposDatosAdicionales(R2024, ocho(1), "Spy")).not.toContain(CAMPO_TRIO_ESPIA_MUERTO);
    expect(camposDatosAdicionales(R2024, ocho(2), "King")).not.toContain(CAMPO_TRIO_ESPIA_MUERTO);
    expect(camposDatosAdicionales(R2024, ocho(2), "Rebel")).not.toContain(CAMPO_TRIO_ESPIA_MUERTO);
  });
});

describe("validarRonda", () => {
  const espiaGana = [j("King", false), j("Loyalist", false), j("Rebel", false), j("Rebel", false), j("Spy", true)];

  it("una mesa correcta no da errores", () => {
    expect(validarRonda(R2024, espiaGana, "Spy", con({ loyalDeathOnLastRebelDeath: 1 }))).toEqual([]);
  });

  it("leales muertos al morir el último rebelde: el Rey no cuenta", () => {
    // Con un solo leal, como mucho 1. Al morir el último rebelde el Rey vivía:
    // si no, habrían ganado los rebeldes.
    expect(validarRonda(R2024, espiaGana, "Spy", con({ loyalDeathOnLastRebelDeath: 2 }))).toHaveLength(1);
  });

  it("los datos adicionales no pueden ser negativos", () => {
    expect(validarRonda(R2024, espiaGana, "Spy", con({ loyalDeathOnLastRebelDeath: -1 }))).not.toEqual([]);
    const seis = [
      j("King", false), j("Loyalist", false),
      j("Rebel", true), j("Rebel", false), j("Rebel", false), j("Spy", false),
    ];
    expect(validarRonda(R2024, seis, "Rebel", con({ spyRebelKilled: -1 }))).not.toEqual([]);
  });

  /*
   * Con 9 jugadores sólo cabe un reparto (Rey + 3 leales + 4 rebeldes + 1
   * espía): es lo único que admiten role_distributions de la BD y el
   * desplegable "Espías" de la mesa (opcionesEspias). Si el modal dejara
   * cerrar la ronda con dos espías, el error saldría al guardar, no aquí.
   */
  it("9 jugadores: dos espías o dos leales no cuadran", () => {
    const nueve = (espias: number, leales: number): JugadorRonda[] => [
      j("King", true),
      ...Array.from({ length: leales }, () => j("Loyalist", false)),
      ...Array.from({ length: 4 }, () => j("Rebel", false)),
      ...Array.from({ length: espias }, () => j("Spy", false)),
    ];
    expect(validarRonda(R2024, nueve(1, 3), "King", nada)).toEqual([]);
    expect(validarRonda(R2024, nueve(2, 2), "King", nada)).toEqual([
      "Loyalist must be between 3 and 3",
      "Spy must be between 1 and 1",
    ]);
  });

  it("un dato que el bando ganador no usa no se valida", () => {
    // Con victoria rebelde en 5 no se pide loyalDeathOnLastRebelDeath: un valor
    // viejo del formulario no debe impedir enviar.
    const rebeldes = [j("King", false), j("Loyalist", false), j("Rebel", true), j("Rebel", true), j("Spy", false)];
    expect(validarRonda(R2024, rebeldes, "Rebel", con({ loyalDeathOnLastRebelDeath: 5 }))).toEqual([]);
  });

  /*
   * El Rey muerto y un espía como único vivo es victoria del espía (la misma
   * regla que aplica datosFinalesDesdeMesa al tomar el ganador de la mesa).
   * Dejar marcar "Rebel" guardaba puntos de victoria rebelde.
   */
  const SOLO_ESPIA_VIVO = "If the spy is the only one alive, the Spy is the winner";

  it("con el espía como único vivo no pueden ganar los rebeldes", () => {
    expect(validarRonda(R2024, espiaGana, "Rebel", nada)).toContain(SOLO_ESPIA_VIVO);
    expect(validarRonda(R2024, espiaGana, "Spy", nada)).not.toContain(SOLO_ESPIA_VIVO);
  });

  it("con dos espías y sólo uno vivo, tampoco", () => {
    const diez = [
      j("King", false), j("Loyalist", false), j("Loyalist", false), j("Loyalist", false),
      j("Rebel", false), j("Rebel", false), j("Rebel", false), j("Rebel", false),
      j("Spy", true), j("Spy", false),
    ];
    expect(validarRonda(R2024, diez, "Rebel", nada)).toContain(SOLO_ESPIA_VIVO);
  });

  it("con un rebelde vivo además del espía, ganan los rebeldes", () => {
    const rebeldeYEspia = [j("King", false), j("Loyalist", false), j("Rebel", true), j("Rebel", false), j("Spy", true)];
    expect(validarRonda(R2024, rebeldeYEspia, "Rebel", nada)).not.toContain(SOLO_ESPIA_VIVO);
  });

  it("sin Rey, o con un rebelde vivo cuando gana el Rey", () => {
    const sinRey = [j("Loyalist", true), j("Loyalist", true), j("Rebel", false), j("Rebel", false), j("Spy", false)];
    expect(validarRonda(R2024, sinRey, "King", nada)).toContain("King must be selected");
    const rebeldeVivo = [j("King", true), j("Loyalist", true), j("Rebel", true), j("Rebel", false), j("Spy", false)];
    expect(validarRonda(R2024, rebeldeVivo, "King", nada)).toContain(
      "If King is the winner, no rebel or spy must be alive"
    );
  });
});
