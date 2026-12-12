import { describe, expect, it } from "vitest";
import {
  dinastiaBordeAsiento,
  opcionesCambioDinastia,
  opcionesDinastia,
  pideDinastia,
  type DinastiaLE,
} from "./dinastias";
import { leerEsStealth } from "../data/personajes";

// La frontera del 9 está duplicada en public.elegir_dinastia() (script 37 de
// BD; BD/test/test_niveles_alineados.py compara el número y la lista). Si
// alguien la mueve aquí sin allí, la Mesa ofrecería JIN y la base de datos lo
// rechazaría (o al revés).
describe("opcionesDinastia", () => {
  it("LE, DE y WEST eligen entre las cinco, con JIN sólo desde el nivel 9", () => {
    for (const celda of ["LE", " de ", "West"]) {
      expect(opcionesDinastia(celda, 9)).toEqual(["QUN", "JIN", "WU", "SHU", "WEI"]);
      expect(opcionesDinastia(celda, 15)).toContain("JIN");
      expect(opcionesDinastia(celda, 8)).toEqual(["QUN", "WU", "SHU", "WEI"]);
      expect(opcionesDinastia(celda, 6.5)).not.toContain("JIN");
    }
  });

  // Decisión del cliente: un híbrido sólo elige entre sus dos partes, en el
  // orden del Excel, y JIN sigue la regla de siempre.
  it("un híbrido de dos dinastías ofrece sus dos partes, en el orden escrito", () => {
    expect(opcionesDinastia("WEI&QUN", 1)).toEqual(["WEI", "QUN"]);
    expect(opcionesDinastia(" qun & shu ", 11)).toEqual(["QUN", "SHU"]);
    expect(opcionesDinastia("JIN&WEI", 9)).toEqual(["JIN", "WEI"]);
    expect(opcionesDinastia("JIN&WEI", 8)).toEqual(["WEI"]);
  });

  it("LE&DE elige entre LE y DE, y nada más", () => {
    expect(opcionesDinastia("LE&DE", 15)).toEqual(["LE", "DE"]);
    expect(opcionesDinastia("de&le", 3)).toEqual(["DE", "LE"]);
  });

  // Lo que se protege: que la regla pase a "empieza por" o "contiene" y
  // empiecen a pedirla otras celdas (DEMON existió en el Excel), o que una
  // mezcla sin sentido ofrezca LE o DE junto a una dinastía real.
  it("lo demás no elige", () => {
    for (const celda of [
      "QUN", "", null, "DEMON", "DE 003", "WESTERN", "GOD",
      "LE&WEI", "DE&WEI", "WEST&WEI", "QUN&QUN", "LE&LE", "WEI&WU&SHU", "QUN / SHU",
    ]) {
      expect(opcionesDinastia(celda, 15)).toEqual([]);
    }
  });
});

describe("leerEsStealth / pideDinastia", () => {
  it("acepta booleanos reales y las formas tecleadas, y lo demás es false", () => {
    expect([true, 1, "TRUE", " sí ", "x"].map(leerEsStealth)).toEqual([true, true, true, true, true]);
    expect([false, 0, "", null, undefined, "FALSE", "no"].map(leerEsStealth)).toEqual(
      [false, false, false, false, false, false, false]
    );
  });

  // pideDinastia decide el es_le que va a la BD, y la BD no revela la mesa
  // hasta que toda carta con es_le tenga dinastía: tiene que coincidir con
  // las cartas a las que el panel enseña opciones a algún nivel. "JIN&WEI" la
  // pide también a nivel 8 (sólo con WEI).
  it("coincide con tener opciones a algún nivel", () => {
    const pide = ["LE", "de", "WEST", "QUN&SHU", "JIN&WEI", "LE&DE"];
    const noPide = ["WEI", "DEMON", "LE&WEI", "QUN&QUN", "", null];
    expect(pide.map(pideDinastia)).toEqual(pide.map(() => true));
    expect(noPide.map(pideDinastia)).toEqual(noPide.map(() => false));
    expect(opcionesDinastia("JIN&WEI", 8).length).toBeGreaterThan(0);
  });
});

// Decisión del cliente: tras la revelación un híbrido de dinastías normales
// puede pasar a cualquiera de las cinco (JIN con la regla de siempre, que
// también aplica la BD); "LE&DE" sólo entre LE y DE; LE, DE y WEST no cambian.
describe("opcionesCambioDinastia", () => {
  it("un híbrido de dinastías normales cambia a cualquiera de las cinco", () => {
    expect(opcionesCambioDinastia("QUN&SHU", 9)).toEqual(["QUN", "JIN", "WU", "SHU", "WEI"]);
    expect(opcionesCambioDinastia("QUN&SHU", 8)).toEqual(["QUN", "WU", "SHU", "WEI"]);
    expect(opcionesCambioDinastia("JIN&WEI", 8)).toEqual(["QUN", "WU", "SHU", "WEI"]);
  });

  it("LE&DE sólo cambia entre LE y DE", () => {
    expect(opcionesCambioDinastia("LE&DE", 15)).toEqual(["LE", "DE"]);
  });

  it("LE, DE, WEST y lo que no elige dinastía no cambian", () => {
    for (const celda of ["LE", "DE", "WEST", "QUN", "LE&WEI", "QUN&QUN", "", null]) {
      expect(opcionesCambioDinastia(celda, 15)).toEqual([]);
    }
  });

  // Lo que se protege: que la dinastía elegida antes de revelar salga marcada
  // entre los botones del cambio. Si el cambio dejara fuera una de las
  // opciones de elegir, el jugador vería los botones sin ninguno marcado.
  it("contiene siempre lo que se ofrece al elegir", () => {
    for (const celda of ["QUN&SHU", "WEI&QUN", "JIN&WEI", "LE&DE"]) {
      for (const nivel of [1, 6.5, 8, 9, 15]) {
        const cambio = opcionesCambioDinastia(celda, nivel);
        expect(opcionesDinastia(celda, nivel).every((d) => cambio.includes(d))).toBe(true);
      }
    }
  });
});

// El borde del círculo con "Mostrar la dinastía de todos" (Gestionar). Lo que
// se protege: la elegida se ve siempre, apagado no se ve nada más, y encendido
// no chiva nada de una carta que aún no se ve (pendiente / elegido) ni pinta
// un híbrido por su celda en vez de por la elegida.
describe("dinastiaBordeAsiento", () => {
  const borde = (
    estado: "pendiente" | "listo" | "stealth" | "carta",
    dinastiaCarta: string | null,
    mostrarTodas: boolean,
    dinastiaElegida: DinastiaLE | null = null
  ) => dinastiaBordeAsiento({ estado, dinastiaElegida, dinastiaCarta, mostrarTodas });

  it("apagado sólo pinta la dinastía elegida (LE, DE, WEST o híbrido)", () => {
    expect(borde("carta", "WEI", false)).toBeNull();
    expect(borde("stealth", null, false)).toBeNull();
    expect(borde("carta", "LE", false, "QUN")).toBe("QUN");
    expect(borde("carta", "QUN&SHU", false, "SHU")).toBe("SHU");
    expect(borde("carta", "LE&DE", false, "DE")).toBe("DE");
  });

  it("encendido, la elegida sigue mandando y una carta que elige sin elegida no lleva borde", () => {
    expect(borde("carta", "QUN&SHU", true, "QUN")).toBe("QUN");
    expect(borde("carta", "LE", true)).toBeNull();
    expect(borde("carta", "QUN&SHU", true)).toBeNull();
    expect(borde("carta", "LE&DE", true)).toBeNull();
  });

  it("encendido: stealth es JIN; pendiente y elegido no dicen nada", () => {
    expect(borde("stealth", null, true)).toBe("JIN");
    expect(borde("pendiente", "WEI", true)).toBeNull();
    expect(borde("listo", "WEI", true)).toBeNull();
  });

  it("encendido: la dinastía de la carta, sin distinguir mayúsculas ni espacios", () => {
    expect(borde("carta", " wei ", true)).toBe("WEI");
    expect(borde("carta", "WEI&WEI", true)).toBe("WEI");
    expect(borde("carta", null, true)).toBeNull();
    expect(borde("carta", "GOD", true)).toBeNull();
    expect(borde("carta", "LE&WEI", true)).toBeNull();
  });
});
