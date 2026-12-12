import { describe, expect, it } from "vitest";
import players from "./players.json";
import { opcionesJugadores, type CacheJugadores } from "./cacheJugadores";

/*
 * Las opciones del selector de jugadores sin conexión. Lo que protege:
 *
 * - La semilla del bundle NO se filtra por meses. Sus nombres no llevan fecha:
 *   filtrarla dejaría el selector vacío justo cuando la base de datos no
 *   responde, que es el único caso en que se usa.
 * - La copia guardada SÍ se filtra, y un jugador sin fecha entra siempre (el
 *   comportamiento heredado de la hoja; ver PlayerActivity.ultimaPartida).
 */

const HOY = new Date(2026, 5, 15); // 15 de junio de 2026

describe("opcionesJugadores", () => {
  it("sin copia guardada da la semilla entera, sin filtrar por meses", () => {
    const opciones = opcionesJugadores(null, 3, HOY);

    expect(opciones).toHaveLength(players.length);
    expect(opciones.map((o) => o.value)).toEqual(players.map((p) => p.name));
    expect(opciones[0]).toEqual({ value: players[0].name, label: players[0].name });
  });

  it("con copia guardada filtra por meses y deja pasar al que no tiene fecha", () => {
    const cache: CacheJugadores = {
      fecha: "2026-06-14T20:00:00.000Z",
      jugadores: [
        { nombre: "Reciente", ultimaPartida: "2026-06-01" },
        { nombre: "Antiguo", ultimaPartida: "2025-12-01" },
        { nombre: "SinFecha", ultimaPartida: null },
      ],
    };

    expect(opcionesJugadores(cache, 3, HOY).map((o) => o.value)).toEqual([
      "Reciente",
      "SinFecha",
    ]);
    // "Mostrar todos los jugadores" (null): vuelve a entrar el antiguo.
    expect(opcionesJugadores(cache, null, HOY).map((o) => o.value)).toEqual([
      "Reciente",
      "Antiguo",
      "SinFecha",
    ]);
  });
});
