import { describe, expect, it } from "vitest";
import {
  datosDesdeMesa,
  esUltimaRonda,
  mesaVigente,
  pasoInicial,
  pasoTrasEnviar,
  reyPorDefecto,
  siguienteRondaSinEnviar,
  type MesaRondaGuardada,
} from "./mesaRonda";
import type { MesaCompartida } from "../Mesa/estadoMesa";
import type { PlayerScore } from "./tipos";

const guardada = (jugadores: string[]): MesaRondaGuardada => ({
  id: "x", claveHost: "y", canal: "z", jugadores, nivel: 8, isRanked: true, creada: "2026-12-01",
});

describe("mesaVigente", () => {
  // La posición del asiento lleva el personaje: si la mesa se reordena, la
  // mesa vieja cruzaría personajes. Por eso el orden cuenta.
  it("exige los mismos jugadores en el mismo orden (sin distinguir mayúsculas)", () => {
    expect(mesaVigente(guardada(["A", "b", "C"]), ["a", "B", "c"])).toBe(true);
    expect(mesaVigente(guardada(["A", "B", "C"]), ["B", "A", "C"])).toBe(false);
    expect(mesaVigente(guardada(["A", "B", "C"]), ["A", "B"])).toBe(false);
    expect(mesaVigente(null, ["A"])).toBe(false);
  });
});

describe("reyPorDefecto", () => {
  // Mismo criterio que el modal (`playerIndex + 1 === currentRound`).
  it("es el jugador de la ronda, y da la vuelta", () => {
    expect(reyPorDefecto(1, 5)).toBe(0);
    expect(reyPorDefecto(5, 5)).toBe(4);
    expect(reyPorDefecto(6, 5)).toBe(0);
  });
});

describe("siguienteRondaSinEnviar", () => {
  const con = (role: string | null): PlayerScore => ({ role, score: 0, alive: true, winner: false });
  it("es la siguiente a la última apuntada, y null si están todas", () => {
    expect(siguienteRondaSinEnviar([], 5)).toBe(1);
    // Partida nueva: Ranking crea N rondas vacías.
    expect(siguienteRondaSinEnviar(Array.from({ length: 5 }, () => [con(null)]), 5)).toBe(1);
    expect(siguienteRondaSinEnviar([[con("R"), con(null)], [con(null)]], 5)).toBe(2);
    // Continue Tournament con 2 rondas jugadas.
    expect(siguienteRondaSinEnviar([[con("R")], [con("V")]], 5)).toBe(3);
    expect(siguienteRondaSinEnviar(Array.from({ length: 5 }, () => [con("V")]), 5)).toBeNull();
  });

  // Un Raw Data de continuación con sólo la ronda 2 deja la 1 vacía a
  // propósito: lo que toca es la 3, no rellenar el hueco.
  it("no vuelve a un hueco anterior a la última apuntada", () => {
    expect(siguienteRondaSinEnviar([[con(null)], [con("R")], [con(null)]], 5)).toBe(3);
  });
});

describe("esUltimaRonda", () => {
  const con = (role: string | null): PlayerScore => ({ role, score: 0, alive: true, winner: false });
  /** 5 rondas; las de `apuntadas` (1-based) tienen rol. */
  const mesa = (apuntadas: number[]) =>
    Array.from({ length: 5 }, (_, i) => [con(apuntadas.includes(i + 1) ? "V" : null)]);

  const casos: { nombre: string; scores: PlayerScore[][]; ronda: number; ultima: boolean }[] = [
    { nombre: "la 5 de 5", scores: mesa([1, 2, 3, 4]), ronda: 5, ultima: true },
    { nombre: "la 3 con la 1 y la 2 apuntadas", scores: mesa([1, 2]), ronda: 3, ultima: false },
    { nombre: "corregir la 2 con la 5 apuntada", scores: mesa([1, 2, 5]), ronda: 2, ultima: true },
    { nombre: "corregir la 2 con 1 a 3 apuntadas", scores: mesa([1, 2, 3]), ronda: 2, ultima: false },
    { nombre: "la 1 de una partida nueva", scores: mesa([]), ronda: 1, ultima: false },
  ];

  it.each(casos)("$nombre", ({ scores, ronda, ultima }) => {
    expect(esUltimaRonda(scores, ronda, 5)).toBe(ultima);
  });

  // Acoplamiento: el modal esconde "Siguiente ronda" con esUltimaRonda, y
  // Ranking decide el paso tras Submit con pasoTrasEnviar. Si una regla cambia
  // sin la otra, "Siguiente ronda" llevaría a guardar (o se escondería cuando
  // aún quedan rondas). Aquí se simula el Submit apuntando la ronda.
  it.each(casos)("coincide con pasoTrasEnviar: $nombre", ({ scores, ronda }) => {
    const tras = scores.map((r, i) => (i === ronda - 1 ? [con("R")] : r));
    const paso = pasoTrasEnviar(siguienteRondaSinEnviar(tras, 5));
    expect(esUltimaRonda(scores, ronda, 5)).toBe(paso === 4);
  });
});

describe("datosDesdeMesa", () => {
  const mesa = {
    rey: 2,
    asientos: [
      { posicion: 0, jugador: "Ana", excelId: 10, esLe: false, dinastia: null },
      { posicion: 1, jugador: "Bea", excelId: null, esLe: false, dinastia: null },
      { posicion: 2, jugador: "Carl", excelId: 30, esLe: true, dinastia: null },
      { posicion: 3, jugador: "Dani", excelId: 40, esLe: true, dinastia: "WU" },
    ],
  } as unknown as MesaCompartida;

  it("empareja por nombre, aunque el orden de Ranking sea otro", () => {
    const d = datosDesdeMesa(mesa, ["carl", "Dani", "Ana", "Bea", "Eva"]);
    expect(d.excelIds).toEqual({ carl: 30, Dani: 40, Ana: 10 });
    expect(d.rey).toBe("carl");
    expect(d.sinPersonaje).toEqual(["Bea", "Eva"]);
    expect(d.sinDinastia).toEqual(["carl"]);
  });
});

describe("pasoInicial", () => {
  const base = { numJugadores: 5, ronda: 1, rondaTieneMesa: false, hayRondasEnviadas: false };
  it("sin mesa válida, empezar; con todo enviado, guardar", () => {
    expect(pasoInicial({ ...base, numJugadores: 3 })).toBe(0);
    expect(pasoInicial({ ...base, ronda: null })).toBe(4);
  });
  it("con la mesa de la ronda creada, a cerrarla; si no, jugadores o mesa", () => {
    expect(pasoInicial({ ...base, rondaTieneMesa: true })).toBe(3);
    expect(pasoInicial(base)).toBe(1);
    expect(pasoInicial({ ...base, ronda: 2, hayRondasEnviadas: true })).toBe(2);
  });
});
