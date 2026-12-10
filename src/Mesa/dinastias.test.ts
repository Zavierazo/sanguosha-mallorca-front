import { describe, expect, it } from "vitest";
import { dinastiasBordeAsiento, dinastiasLE, esDinastiaLE } from "./dinastias";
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

// El borde del círculo con "Mostrar la dinastía de todos" (Gestionar). Lo que
// se protege: apagado no cambia nada respecto al LE de siempre, y encendido no
// chiva nada de una carta que aún no se ve (pendiente / elegido).
describe("dinastiasBordeAsiento", () => {
  const [QUN, JIN, SHU, WEI] = ["QUN", "JIN", "SHU", "WEI"];
  const borde = (
    estado: "pendiente" | "listo" | "stealth" | "carta",
    dinastiaCarta: string | null,
    mostrarTodas: boolean,
    dinastiaElegida: "QUN" | "WU" | null = null
  ) => dinastiasBordeAsiento({ estado, dinastiaElegida, dinastiaCarta, mostrarTodas });

  it("apagado sólo pinta la dinastía elegida por un LE", () => {
    expect(borde("carta", "WEI", false)).toBeNull();
    expect(borde("stealth", null, false)).toBeNull();
    expect(borde("carta", "LE", false, "QUN")).toEqual([QUN]);
  });

  it("encendido, la elegida por un LE sigue mandando y un LE sin elegir no lleva borde", () => {
    expect(borde("carta", "LE", true, "QUN")).toEqual([QUN]);
    expect(borde("carta", "LE", true)).toBeNull();
  });

  it("encendido: stealth es JIN; pendiente y elegido no dicen nada", () => {
    expect(borde("stealth", null, true)).toEqual([JIN]);
    expect(borde("pendiente", "WEI", true)).toBeNull();
    expect(borde("listo", "WEI", true)).toBeNull();
  });

  it("encendido: la dinastía de la carta, sin distinguir mayúsculas ni espacios", () => {
    expect(borde("carta", " wei ", true)).toEqual([WEI]);
    expect(borde("carta", null, true)).toBeNull();
    expect(borde("carta", "GOD", true)).toBeNull();
  });

  it("encendido: una híbrida da dos colores en orden, sin las partes sin color", () => {
    expect(borde("carta", "QUN&SHU", true)).toEqual([QUN, SHU]);
    expect(borde("carta", "JIN / WEI", true)).toEqual([JIN, WEI]);
    expect(borde("carta", "LE&WEI", true)).toEqual([WEI]);
    expect(borde("carta", "WEI&WEI", true)).toEqual([WEI]);
  });
});