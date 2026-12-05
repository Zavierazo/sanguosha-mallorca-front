import { describe, expect, it } from "vitest";
import type { Personaje } from "../data/types";
import {
  barajarPonderado,
  cartasElegibles,
  mazosParaMesa,
  probabilidadesDinastia,
} from "./reparto";

/** Generador reproducible (mulberry32) para que los tests no dependan del azar. */
function semilla(s: number): () => number {
  let a = s >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let siguienteId = 1;
const carta = (p: Partial<Personaje>): Personaje => ({
  nombre: `P${siguienteId}`,
  nivel: 7,
  excelId: siguienteId++,
  dinastia: "WEI",
  ...p,
});
const cartas = (n: number, p: Partial<Personaje>) => Array.from({ length: n }, () => carta(p));

describe("probabilidadesDinastia", () => {
  it("iguala WEI, WU, QUN y SHU y deja el resto como estaba (ejemplo del cliente)", () => {
    const mazo = [
      ...cartas(4, { dinastia: "LE" }),
      ...cartas(23, { dinastia: "QUN" }),
      ...cartas(24, { dinastia: "SHU" }),
      ...cartas(27, { dinastia: "WEI" }),
      ...cartas(22, { dinastia: "WU" }),
    ];
    const p = probabilidadesDinastia(mazo);
    expect(p.get("LE")).toBeCloseTo(0.04);
    for (const d of ["QUN", "SHU", "WEI", "WU"]) expect(p.get(d)).toBeCloseTo(0.24);
  });

  it("las mixtas y las vacías cuentan como resto, y la suma sigue siendo 1", () => {
    const mazo = [
      ...cartas(10, { dinastia: "JIN / WEI" }),
      ...cartas(5, { dinastia: null }),
      ...cartas(60, { dinastia: "WEI" }),
      ...cartas(25, { dinastia: " wu " }),
    ];
    const p = probabilidadesDinastia(mazo);
    expect(p.get("JIN / WEI")).toBeCloseTo(0.1);
    expect(p.get("")).toBeCloseTo(0.05);
    // Sin QUN ni SHU, la media es sólo de las dos que hay.
    expect(p.get("WEI")).toBeCloseTo(0.425);
    expect(p.get("WU")).toBeCloseTo(0.425);
    let suma = 0;
    p.forEach((v) => (suma += v));
    expect(suma).toBeCloseTo(1);
  });
});

describe("barajarPonderado", () => {
  // Lo que quiere el cliente es que la PRIMERA carta robada siga las
  // probabilidades igualadas. Con un peso mal calculado (p. ej. la
  // probabilidad de la dinastía sin dividir entre sus cartas) WEI saldría
  // mucho más.
  it("la carta de arriba sale con la probabilidad igualada de su dinastía", () => {
    const mazo = [
      ...cartas(10, { dinastia: "LE" }),
      ...cartas(90, { dinastia: "WEI" }),
      ...cartas(30, { dinastia: "WU" }),
      ...cartas(30, { dinastia: "QUN" }),
      ...cartas(40, { dinastia: "SHU" }),
    ];
    const rng = semilla(7);
    const veces = new Map<string, number>();
    const tiradas = 4000;
    for (let i = 0; i < tiradas; i += 1) {
      const { mazo: orden } = mazosParaMesa(mazo, 7, rng);
      const d = mazo.find((c) => c.excelId === orden[0])!.dinastia!;
      veces.set(d, (veces.get(d) ?? 0) + 1);
    }
    // Sin igualar, WEI saldría el 45 % de las veces.
    expect(Math.abs((veces.get("LE") ?? 0) / tiradas - 0.05)).toBeLessThan(0.02);
    for (const d of ["WEI", "WU", "QUN", "SHU"]) {
      expect(Math.abs((veces.get(d) ?? 0) / tiradas - 0.2375)).toBeLessThan(0.025);
    }
  });

  it("no pierde ni repite elementos", () => {
    const orden = barajarPonderado([1, 2, 3, 4, 5], (x) => x, semilla(1));
    expect([...orden].sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("cartasElegibles y mazosParaMesa", () => {
  it("sólo el tramo del nivel, con excelID y sin nada en Práctico offline", () => {
    const catalogo = [
      carta({ nivel: 6.5 }),
      carta({ nivel: 7 }),
      carta({ nivel: 9 }),
      carta({ nivel: 10 }),
      carta({ nivel: 8, practicoOffline: "No" }),
      { ...carta({ nivel: 8 }), excelId: undefined },
    ];
    expect(cartasElegibles(catalogo, 9).map((c) => c.nivel)).toEqual([7, 9]);
  });

  it("el mazo de reyes sólo lleva isRuler, y también están en el general", () => {
    const catalogo = [...cartas(20, {}), ...cartas(6, { esRuler: true, dinastia: "LE" })];
    const { mazo, mazoRey } = mazosParaMesa(catalogo, 7, semilla(3));
    const reyes = new Set(catalogo.filter((c) => c.esRuler).map((c) => c.excelId));
    expect(mazoRey).toHaveLength(6);
    expect(mazoRey.every((id) => reyes.has(id))).toBe(true);
    expect(mazo).toHaveLength(26);
    expect(mazoRey.every((id) => mazo.includes(id))).toBe(true);
  });

});
