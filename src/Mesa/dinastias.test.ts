import { describe, expect, it } from "vitest";
import { dinastiasLE, esDinastiaLE } from "./dinastias";
import { leerEsStealth } from "../data/personajes";

// La frontera del 9 está duplicada en public.elegir_dinastia() (script 27 de
// BD). Si alguien la mueve aquí sin allí, la Mesa ofrecería JIN y la base de
// datos lo rechazaría (o al revés).
describe("dinastiasLE", () => {
  it("ofrece JIN desde el nivel 9", () => {
    expect(dinastiasLE(9)).toEqual(["QUN", "JIN", "WU", "SHU", "WEI"]);
    expect(dinastiasLE(15)).toContain("JIN");
  });

  it("no ofrece JIN en nivel 8 o menos, incluido el 6.5", () => {
    expect(dinastiasLE(8)).toEqual(["QUN", "WU", "SHU", "WEI"]);
    expect(dinastiasLE(6.5)).not.toContain("JIN");
    expect(dinastiasLE(1)).not.toContain("JIN");
  });
});

describe("leerEsStealth / esDinastiaLE", () => {
  it("acepta booleanos reales y las formas tecleadas, y lo demás es false", () => {
    expect([true, 1, "TRUE", " sí ", "x"].map(leerEsStealth)).toEqual([true, true, true, true, true]);
    expect([false, 0, "", null, undefined, "FALSE", "no"].map(leerEsStealth)).toEqual(
      [false, false, false, false, false, false, false]
    );
  });

  it("sólo LE exacto (sin distinguir mayúsculas) es LE", () => {
    expect(esDinastiaLE("LE")).toBe(true);
    expect(esDinastiaLE(" le ")).toBe(true);
    expect(esDinastiaLE("JIN / WEI")).toBe(false);
    expect(esDinastiaLE(null)).toBe(false);
  });
});
