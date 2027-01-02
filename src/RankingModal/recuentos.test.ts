import { describe, expect, it } from "vitest";
import { createAjv } from "@jsonforms/core";
import {
  datosConEspias,
  esquemaDatosAdicionales,
  esquemaJugadores,
  killsAcotadas,
  killsMaximasDe,
  uiEsquemaDatosAdicionales,
  uiEsquemaJugadores,
} from "./formularioRonda";
import {
  camposDatosAdicionales,
  claveEspia,
  datosAcotados,
  maximoKills,
  maximosRonda,
  nombresEspias,
  validarRonda,
  type DatosAdicionales,
  type JugadorRonda,
} from "./puntos";
import { reglasDe } from "./sistemas";

/*
 * Los recuentos del modal son desplegables de 0 a su máximo (decisión del
 * cliente). Lo que se protege:
 *
 * - El acoplamiento entre las opciones del desplegable (formularioRonda.ts) y
 *   los topes de `validarRonda` (puntos.ts): salen de `maximosRonda`; si
 *   divergieran, elegir una opción del desplegable no dejaría enviar, o el
 *   desplegable ofrecería un número que la validación rechaza.
 * - El recorte: al revivir a alguien, un valor elegido baja a su máximo, y sin
 *   cambios los datos son los mismos (el modal lo aplica en un efecto).
 * - Con máximo 0 la pregunta no se enseña.
 */

const R2024 = reglasDe("2024-01-01")!;
const R2026 = reglasDe("2026-12-01")!;
const R2011 = reglasDe("2011-01-01")!;

const nada: DatosAdicionales = {
  loyalDeathOnLastRebelDeath: 0,
  spyRebelKilled: 0,
  spyFinalDuel: false,
  spyFinalTrio: false,
  spyDeadFinalTrio: false,
  firstRoundWin: false,
  spyFinalStage: "None",
  loyalDeathOnSpyDeath: 0,
  rebelDeathOnSpyDeath: 0,
  spyLastFourLoyalDead: false,
};

/** Mesa de 8: Rey vivo, dos leales, tres rebeldes y uno o dos espías; `muertos` de cada tipo. */
function ocho(leales: number, rebeldes: number, espias = 1): JugadorRonda[] {
  const rebeldesTotal = espias === 2 ? 3 : 4;
  return [
    { rol: "King", vivo: true, nombre: "Rey" },
    ...[0, 1].map((i) => ({ rol: "Loyalist", vivo: i >= leales, nombre: `L${i}` })),
    ...Array.from({ length: rebeldesTotal }, (_, i) => ({ rol: "Rebel", vivo: i >= rebeldes, nombre: `V${i}` })),
    ...Array.from({ length: espias }, (_, i) => ({ rol: "Spy", vivo: false, nombre: i === 0 ? "Ana" : "Dr. Bea" })),
  ];
}
const opciones = (prop: unknown) => ((prop as { oneOf?: { const: number }[] }).oneOf ?? []).map((o) => o.const);
const propiedad = (schema: { properties: object }, ...camino: string[]) =>
  camino.reduce<unknown>((o, s) => (o as Record<string, unknown>)?.[s], schema.properties);
const scopes = (ui: { elements: unknown[] }) =>
  (ui.elements as { scope?: string }[]).map((e) => e.scope).filter(Boolean);

describe("maximosRonda", () => {
  it("cuenta leales (sin el Rey), rebeldes y espías muertos", () => {
    expect(maximosRonda(ocho(1, 3))).toEqual({ leales: 1, rebeldes: 3, espias: 1 });
    const reyMuerto = ocho(2, 0).map((j) => (j.rol === "King" ? { ...j, vivo: false } : j));
    expect(maximosRonda(reyMuerto).leales).toBe(2);
  });

  it("kills: el bando del Rey hasta rebeldes + espías muertos; un rebelde, leales + espías; el espía 0", () => {
    const m = maximosRonda(ocho(1, 3));
    expect(maximoKills("King", m)).toBe(4);
    expect(maximoKills("Loyalist", m)).toBe(4);
    expect(maximoKills("Rebel", m)).toBe(2);
    expect(maximoKills("Spy", m)).toBe(0);
  });
});

describe("las opciones del desplegable casan con la validación", () => {
  it.each([
    ["2024, gana el Rey", R2024, "King", "loyalDeathOnLastRebelDeath"],
    ["2024, ganan los rebeldes (8: rebeldes matados por el espía)", R2024, "Rebel", "spyRebelKilled"],
    ["2026, gana el Rey", R2026, "King", "loyalDeathOnSpyDeath"],
    ["2026, ganan los rebeldes", R2026, "Rebel", "rebelDeathOnSpyDeath"],
  ])("%s", (_, reglas, ganador, campo) => {
    // Gana el Rey: vivo él y nadie más de los otros bandos; ganan los
    // rebeldes: Rey muerto y un rebelde vivo.
    const mesa =
      ganador === "King"
        ? ocho(1, 4)
        : ocho(2, 3).map((j) => (j.rol === "King" ? { ...j, vivo: false } : j));
    const campos = camposDatosAdicionales(reglas, mesa, ganador);
    expect(campos).toContain(campo);
    const maximos = maximosRonda(mesa);
    const schema = esquemaDatosAdicionales(campos, [], [], [], [], maximos);
    const valores = opciones(propiedad(schema, campo));
    expect(valores.length).toBeGreaterThan(1);
    for (const v of valores) {
      expect(validarRonda(reglas, mesa, ganador, { ...nada, [campo]: v })).toEqual([]);
    }
    expect(validarRonda(reglas, mesa, ganador, { ...nada, [campo]: Math.max(...valores) + 1 })).not.toEqual([]);
    expect(createAjv().validate(schema, { ...nada, [campo]: Math.max(...valores) + 1 })).toBe(false);
  });

  it("con máximo 0 la pregunta no se enseña y su 0 es válido", () => {
    const mesa = ocho(0, 4);
    const campos = camposDatosAdicionales(R2024, mesa, "King");
    const maximos = maximosRonda(mesa);
    expect(scopes(uiEsquemaDatosAdicionales(campos, [], undefined, [], maximos))).not.toContain(
      "#/properties/loyalDeathOnLastRebelDeath"
    );
    expect(createAjv().validate(esquemaDatosAdicionales(campos, [], [], [], [], maximos), nada)).toBe(true);
  });

  it("con dos espías, cada desplegable va de 0 a los muertos, y la suma se sigue comprobando al enviar", () => {
    const mesa = ocho(2, 3, 2).map((j) => (j.rol === "King" ? { ...j, vivo: false } : j));
    const espias = nombresEspias(mesa);
    const campos = camposDatosAdicionales(R2024, mesa, "Rebel");
    const maximos = maximosRonda(mesa);
    const schema = esquemaDatosAdicionales(campos, espias, [], [], [], maximos);
    expect(opciones(propiedad(schema, "rebeldesMatadosPorEspia", "properties", claveEspia("Dr. Bea")))).toEqual([0, 1, 2, 3]);
    const datos = datosConEspias(nada, espias);
    const dos = { ...datos, rebeldesMatadosPorEspia: { [claveEspia("Ana")]: 2, [claveEspia("Dr. Bea")]: 2 } };
    expect(createAjv().validate(schema, dos)).toBe(true);
    expect(validarRonda(R2024, mesa, "Rebel", dos)).toContain("The spies killed more rebels than rebels dead");
  });
});

describe("datosAcotados", () => {
  it("baja al máximo lo que lo pasa, de la mesa y de cada espía", () => {
    const m = { leales: 1, rebeldes: 2, espias: 1 };
    const datos = {
      ...nada,
      loyalDeathOnLastRebelDeath: 2,
      rebelDeathOnSpyDeath: 3,
      rebeldesMatadosPorEspia: { a: 3, b: 1 },
    };
    const r = datosAcotados(datos, m);
    expect(r.loyalDeathOnLastRebelDeath).toBe(1);
    expect(r.rebelDeathOnSpyDeath).toBe(2);
    expect(r.rebeldesMatadosPorEspia).toEqual({ a: 2, b: 1 });
  });

  it("sin nada que recortar devuelve los mismos datos", () => {
    const datos = { ...nada, loyalDeathOnLastRebelDeath: 1 };
    expect(datosAcotados(datos, { leales: 1, rebeldes: 0, espias: 0 })).toBe(datos);
  });
});

describe("2011: Kills", () => {
  const players = ["Rey", "L0", "L1", "V0", "V1", "V2", "V3", "Ana"];
  it("desplegable de 0 a su máximo, oculto con máximo 0 (el espía), antes de Personaje", () => {
    const mesa = ocho(1, 4);
    const max = killsMaximasDe(players, mesa, maximosRonda(mesa));
    const schema = esquemaJugadores(players, true, max) as { properties: object };
    expect(opciones(propiedad(schema, "Rey_kills"))).toEqual([0, 1, 2, 3, 4, 5]);
    expect(opciones(propiedad(schema, "V0_kills"))).toEqual([0, 1, 2]);
    const ui = uiEsquemaJugadores(players, new Set(), true, max);
    const todos = JSON.stringify(ui);
    expect(todos).not.toContain("#/properties/Ana_kills");
    const fila = (ui.elements as { elements?: { scope: string }[] }[]).find((e) =>
      e.elements?.some((c) => c.scope === "#/properties/Rey_kills")
    )!;
    expect(fila.elements!.at(-1)!.scope).toBe("#/properties/Rey_personaje");
    // El sistema lo sigue aceptando al enviar (erroresKills).
    expect(validarRonda(R2011, mesa, "King", nada)).toEqual([]);
  });

  it("killsAcotadas baja las kills al máximo nuevo y, sin cambios, no toca los datos", () => {
    const datos = { Rey_kills: 4, V0_kills: 1 };
    const r = killsAcotadas(["Rey", "V0"], datos, { Rey: 2, V0: 1 });
    expect(r).toEqual({ Rey_kills: 2, V0_kills: 1 });
    expect(killsAcotadas(["Rey", "V0"], r, { Rey: 2, V0: 1 })).toBe(r);
  });
});
