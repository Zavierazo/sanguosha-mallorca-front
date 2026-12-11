import { describe, expect, it } from "vitest";
import { cartasDelMazo } from "../data/mazos";
import type { Personaje } from "../data/types";
import {
  barajarPonderado,
  cartasElegibles,
  mazosParaMesa,
  probabilidadesDinastia,
  resolverDinastias,
} from "./reparto";
import { separarHibrida } from "./dinastias";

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

  it("JIN y las vacías cuentan como resto, y la suma sigue siendo 1", () => {
    const mazo = [
      ...cartas(10, { dinastia: "JIN" }),
      ...cartas(5, { dinastia: null }),
      ...cartas(60, { dinastia: "WEI" }),
      ...cartas(25, { dinastia: " wu " }),
    ];
    const p = probabilidadesDinastia(mazo);
    expect(p.get("JIN")).toBeCloseTo(0.1);
    expect(p.get("")).toBeCloseTo(0.05);
    // Sin QUN ni SHU, la media es sólo de las dos que hay.
    expect(p.get("WEI")).toBeCloseTo(0.425);
    expect(p.get("WU")).toBeCloseTo(0.425);
    let suma = 0;
    p.forEach((v) => (suma += v));
    expect(suma).toBeCloseTo(1);
  });
});

describe("separarHibrida", () => {
  it("separa por &, con o sin espacios y sin distinguir mayúsculas", () => {
    for (const celda of ["QUN&SHU", "qun & shu", " Qun&Shu "]) {
      expect(separarHibrida(celda)).toEqual(["QUN", "SHU"]);
    }
  });

  // El Excel dejó de usar "/" como separador (2026-12): ya no es híbrida.
  it("lo que no son exactamente dos partes separadas por & no es híbrida", () => {
    for (const celda of ["WEI", "WEI&", "&WEI", "WEI&WU&SHU", "QUN / SHU", "JIN/WEI", "", null]) {
      expect(separarHibrida(celda)).toBeNull();
    }
  });
});

describe("resolverDinastias", () => {
  const nunca = () => {
    throw new Error("no debería sortear");
  };

  // Decisión del cliente: "la que tiene menos" se mide sólo con las cartas
  // puras. Si las híbridas sumaran al decidir, la 2.ª QUN&SHU ya iría a QUN.
  it("cada híbrida va a la de menos cartas puras; las híbridas no suman", () => {
    const mazo = [
      ...cartas(20, { dinastia: "QUN" }),
      ...cartas(19, { dinastia: "SHU" }),
      ...cartas(5, { dinastia: "QUN&SHU" }),
    ];
    const efectivas = resolverDinastias(mazo, nunca);
    expect(efectivas.filter((d) => d === "SHU")).toHaveLength(24);
    expect(efectivas.filter((d) => d === "QUN")).toHaveLength(20);
  });

  it("una dinastía sin cartas puras cuenta 0 y se lleva la híbrida", () => {
    const mazo = [...cartas(10, { dinastia: "QUN" }), carta({ dinastia: "QUN & SHU" })];
    expect(resolverDinastias(mazo, nunca).at(-1)).toBe("SHU");
  });

  it("también compiten JIN y LE", () => {
    const mazo = [
      ...cartas(3, { dinastia: "LE" }),
      ...cartas(10, { dinastia: "WEI" }),
      carta({ dinastia: "LE&WEI" }),
      ...cartas(2, { dinastia: "JIN" }),
      carta({ dinastia: "jin & wei" }),
    ];
    const efectivas = resolverDinastias(mazo, nunca);
    expect(efectivas[13]).toBe("LE");
    expect(efectivas.at(-1)).toBe("JIN");
  });

  it("en un empate decide el generador, en el orden escrito", () => {
    const mazo = [...cartas(4, { dinastia: "WU" }), ...cartas(4, { dinastia: "WEI" }), carta({ dinastia: "WU&WEI" })];
    expect(resolverDinastias(mazo, () => 0).at(-1)).toBe("WU");
    expect(resolverDinastias(mazo, () => 0.99).at(-1)).toBe("WEI");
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
      const { mazo: orden } = mazosParaMesa(mazo, 7, null, rng);
      const d = mazo.find((c) => c.excelId === orden[0])!.dinastia!;
      veces.set(d, (veces.get(d) ?? 0) + 1);
    }
    // Sin igualar, WEI saldría el 45 % de las veces.
    expect(Math.abs((veces.get("LE") ?? 0) / tiradas - 0.05)).toBeLessThan(0.02);
    for (const d of ["WEI", "WU", "QUN", "SHU"]) {
      expect(Math.abs((veces.get(d) ?? 0) / tiradas - 0.2375)).toBeLessThan(0.025);
    }
  });

  // La híbrida tiene que salir como una carta más de la dinastía a la que se
  // asigna. Con la regla vieja (peso propio de "QUN&SHU" como resto) saldría
  // un 0,8 % de las veces (1 de 130) en vez del 2,5 % de una carta SHU.
  it("una híbrida sale con el peso de una carta de la dinastía asignada", () => {
    const mazo = [
      ...cartas(40, { dinastia: "QUN" }),
      ...cartas(9, { dinastia: "SHU" }),
      ...cartas(40, { dinastia: "WEI" }),
      ...cartas(40, { dinastia: "WU" }),
    ];
    const hibrida = carta({ dinastia: "QUN&SHU" });
    mazo.push(hibrida);
    // 10 cartas efectivas de SHU con 1/4 de probabilidad: cada una 2,5 %.
    const rng = semilla(11);
    let veces = 0;
    const tiradas = 6000;
    for (let i = 0; i < tiradas; i += 1) {
      if (mazosParaMesa(mazo, 7, null, rng).mazo[0] === hibrida.excelId) veces += 1;
    }
    expect(Math.abs(veces / tiradas - 0.025)).toBeLessThan(0.01);
  });

  it("una híbrida sola en una dinastía sin puras se lleva toda su probabilidad", () => {
    const mazo = [
      ...cartas(30, { dinastia: "QUN" }),
      ...cartas(30, { dinastia: "WEI" }),
      ...cartas(30, { dinastia: "WU" }),
    ];
    const hibrida = carta({ dinastia: "QUN&SHU" });
    mazo.push(hibrida);
    const rng = semilla(5);
    let veces = 0;
    const tiradas = 4000;
    for (let i = 0; i < tiradas; i += 1) {
      if (mazosParaMesa(mazo, 7, null, rng).mazo[0] === hibrida.excelId) veces += 1;
    }
    expect(Math.abs(veces / tiradas - 0.25)).toBeLessThan(0.03);
  });

  it("no pierde ni repite elementos", () => {
    const orden = barajarPonderado([1, 2, 3, 4, 5], (x) => x, semilla(1));
    expect([...orden].sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("cartasElegibles y mazosParaMesa", () => {
  it("sólo el tramo del nivel y sin nada en Práctico offline", () => {
    const catalogo = [
      carta({ nivel: 6.5 }),
      carta({ nivel: 7 }),
      carta({ nivel: 9 }),
      carta({ nivel: 10 }),
      carta({ nivel: 8, practicoOffline: "No" }),
    ];
    expect(cartasElegibles(catalogo, 9, null).map((c) => c.nivel)).toEqual([7, 9]);
  });

  it("el mazo de reyes sólo lleva isRuler, y también están en el general", () => {
    const catalogo = [...cartas(20, {}), ...cartas(6, { esRuler: true, dinastia: "LE" })];
    const { mazo, mazoRey } = mazosParaMesa(catalogo, 7, null, semilla(3));
    const reyes = new Set(catalogo.filter((c) => c.esRuler).map((c) => c.excelId));
    expect(mazoRey).toHaveLength(6);
    expect(mazoRey.every((id) => reyes.has(id))).toBe(true);
    expect(mazo).toHaveLength(26);
    expect(mazoRey.every((id) => mazo.includes(id))).toBe(true);
  });

  /*
   * Acoplamiento: el reparto y los dos selectores (modal de ronda y "Tu
   * personaje") tienen que ofrecer las mismas cartas, salvo el tramo del nivel.
   * Si alguien vuelve a filtrar aquí por su cuenta (p. ej. otra regla de
   * "Práctico offline" o del mazo), un jugador podría recibir en la mano una
   * carta que el selector no le dejaría apuntar, o al revés.
   */
  it("son las cartas de cartasDelMazo dentro del tramo del nivel", () => {
    const catalogo = [
      carta({ nivel: 7, impreso: ["Arcan"] }),
      carta({ nivel: 9, impreso: ["Miquel", "arcan"] }),
      carta({ nivel: 8, impreso: ["Miquel"] }),
      carta({ nivel: 8, impreso: ["Arcan"], practicoOffline: "No" }),
      carta({ nivel: 10, impreso: ["Arcan"] }),
      carta({ nivel: 7 }),
    ];
    for (const mazo of [null, "Arcan", "MIQUEL"]) {
      const tramo = cartasDelMazo(catalogo, mazo).filter((c) => c.nivel >= 7 && c.nivel <= 9);
      expect(cartasElegibles(catalogo, 9, mazo)).toEqual(tramo);
    }
    expect(cartasElegibles(catalogo, 9, "Arcan").map((c) => c.nivel)).toEqual([7, 9]);
  });

  it("el mazo de reyes también sale sólo del mazo de la mesa", () => {
    const catalogo = [
      ...cartas(3, { esRuler: true, impreso: ["Arcan"] }),
      ...cartas(4, { esRuler: true }),
    ];
    const { mazo, mazoRey } = mazosParaMesa(catalogo, 7, "Arcan", semilla(2));
    expect(mazoRey).toHaveLength(3);
    expect(mazo).toHaveLength(3);
  });
});
