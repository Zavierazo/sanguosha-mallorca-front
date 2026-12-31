import { describe, expect, it } from "vitest";
import {
  anadirTanda,
  cursorSiguiente,
  fechaDeRonda,
  leerTorneoEnlace,
  parsearHistorial,
  type Historial,
  type TorneoHistorial,
} from "./historial";

/**
 * Tests del historial de partidas: lo que puede romperse sin que se vea es
 * juntar las tandas de «Ver más» (torneos repetidos o desordenados, un «Ver
 * más» que vuelve tras llegar al final), el orden por la última vez que se
 * jugó (el de la BD, script 40) y el parseo de la respuesta.
 */

const torneo = (torneoId: number, ultimaFecha = "2026-12-01"): TorneoHistorial => ({
  torneoId,
  fecha: "2026-11-01",
  ultimaFecha,
  descripcion: null,
  rondas: [
    {
      numPartida: 1,
      fecha: "2026-11-01",
      filas: [
        { jugador: "A", rol: "R", excelId: 4, nombre: "Sima Yi", expansion: null, version: null, muerto: null },
      ],
    },
  ],
});

const tanda = (torneos: TorneoHistorial[], hayMas: boolean): Historial => ({ torneos, hayMas });
const misma = (ids: number[], hayMas: boolean) => tanda(ids.map((id) => torneo(id)), hayMas);
const ids = (h: Historial) => h.torneos.map((t) => t.torneoId);

describe("anadirTanda", () => {
  it("añade la tanda siguiente detrás y toma su hayMas", () => {
    const h = anadirTanda(misma([30, 29, 28], true), misma([27, 26], false));
    expect(ids(h)).toEqual([30, 29, 28, 27, 26]);
    expect(h.hayMas).toBe(false);
    expect(cursorSiguiente(h)).toEqual({ fecha: "2026-12-01", torneoId: 26 });
  });

  it("una tanda repetida (doble toque) no duplica ni reabre «Ver más»", () => {
    const final = anadirTanda(misma([30, 29], true), misma([28, 27], false));
    const otraVez = anadirTanda(final, misma([28, 27], false));
    expect(ids(otraVez)).toEqual([30, 29, 28, 27]);
    expect(otraVez.hayMas).toBe(false);
  });

  it("una respuesta vieja que llega tarde no reordena ni devuelve «Ver más»", () => {
    const final = anadirTanda(misma([30, 29], true), misma([28], false));
    const tarde = anadirTanda(final, misma([30, 29], true));
    expect(ids(tarde)).toEqual([30, 29, 28]);
    expect(tarde.hayMas).toBe(false);
  });

  it("una tanda vacía tras el último cierra «Ver más»", () => {
    const h = anadirTanda(misma([30, 29], true), misma([], false));
    expect(ids(h)).toEqual([30, 29]);
    expect(h.hayMas).toBe(false);
  });

  it("ordena como la BD: la última vez que se jugó y, a igualdad, el id", () => {
    // El torneo 10 se continuó en marzo: va delante de los de diciembre aunque
    // su id sea menor. Si el orden de aquí fuera por id, al juntar tandas el
    // torneo continuado bajaría al final de lo cargado.
    const primera = tanda(
      [torneo(10, "2027-03-12"), torneo(31, "2026-12-10"), torneo(30, "2026-12-10")],
      true
    );
    const segunda = tanda([torneo(29, "2026-12-03"), torneo(11, "2026-12-03")], false);
    const h = anadirTanda(primera, segunda);
    expect(ids(h)).toEqual([10, 31, 30, 29, 11]);
    expect(cursorSiguiente(primera)).toEqual({ fecha: "2026-12-10", torneoId: 30 });
    expect(h.hayMas).toBe(false);
  });
});

describe("fechaDeRonda", () => {
  it("sólo la enseña cuando no es la del torneo", () => {
    const t = torneo(1);
    expect(fechaDeRonda(t, t.rondas[0])).toBeNull();
    expect(fechaDeRonda(t, { ...t.rondas[0], fecha: "2027-03-12" })).toBe("2027-03-12");
    expect(fechaDeRonda(t, { ...t.rondas[0], fecha: null })).toBeNull();
  });
});

describe("parsearHistorial", () => {
  it("lee la forma de la BD y descarta lo mal formado sin tumbar el resto", () => {
    const h = parsearHistorial({
      hay_mas: true,
      torneos: [
        {
          torneo_id: 1109,
          fecha: "2026-12-11",
          ultima_fecha: "2026-12-11",
          descripcion: "  ",
          rondas: [
            {
              num_partida: 2,
              fecha: "2026-12-11",
              filas: [
                // char(1) con relleno y un rol desconocido: la fila se queda.
                { jugador: "Arcan", rol: "R", excel_id: 4, nombre: "Sima Yi", expansion: "SP", version: null, muerto: true },
                // Sin `muerto` (guardada antes del script 39) o con otro tipo: no se sabe.
                { jugador: "Miquel", rol: "X", excel_id: null, nombre: null, expansion: null, version: null, muerto: "sí" },
                { jugador: "", rol: "V" },
                "basura",
              ],
            },
            { num_partida: 0, filas: [] },
          ],
        },
        { torneo_id: "1108", ultima_fecha: "2026-12-10", rondas: [] },
        // Sin ultima_fecha no hay cursor: fuera.
        { torneo_id: 1106, rondas: [{ num_partida: 1, filas: [{ jugador: "C", rol: "R" }] }] },
        {
          torneo_id: 1107,
          fecha: "11/12/2026",
          ultima_fecha: "2026-12-09",
          rondas: [{ num_partida: 1, filas: [{ jugador: "B", rol: "L " }] }],
        },
      ],
    });
    expect(h.hayMas).toBe(true);
    expect(h.torneos.map((t) => t.torneoId)).toEqual([1109, 1107]);
    const [primero, segundo] = h.torneos;
    expect(primero.descripcion).toBeNull();
    expect(primero.rondas).toHaveLength(1);
    expect(primero.rondas[0].fecha).toBe("2026-12-11");
    expect(primero.rondas[0].filas).toEqual([
      { jugador: "Arcan", rol: "R", excelId: 4, nombre: "Sima Yi", expansion: "SP", version: null, muerto: true },
      { jugador: "Miquel", rol: null, excelId: null, nombre: null, expansion: null, version: null, muerto: null },
    ]);
    expect(segundo.fecha).toBeNull();
    expect(segundo.rondas[0].fecha).toBeNull();
    expect(segundo.rondas[0].filas[0].rol).toBe("L");
    expect(segundo.rondas[0].filas[0].muerto).toBeNull();
  });

  it("una respuesta sin torneos es un error, no un historial vacío", () => {
    expect(() => parsearHistorial(null)).toThrow();
    expect(() => parsearHistorial({ hay_mas: false })).toThrow();
    expect(parsearHistorial({ hay_mas: false, torneos: [] })).toEqual({ torneos: [], hayMas: false });
  });
});

// El enlace del aviso de Telegram (avisar-partida) monta `?torneo=<id>`: un
// valor raro tiene que ignorarse, no buscar un torneo que no es.
describe("leerTorneoEnlace", () => {
  it("lee el torneo del enlace del aviso", () => {
    expect(leerTorneoEnlace("?torneo=12")).toBe(12);
    expect(leerTorneoEnlace("?x=1&torneo=7")).toBe(7);
  });
  it("cualquier otra cosa es como no traerlo", () => {
    for (const s of ["", "?torneo=", "?torneo=0", "?torneo=-3", "?torneo=12abc", "?torneo=1.5", "?torneo=%2012", "?otro=3"]) {
      expect(leerTorneoEnlace(s)).toBeNull();
    }
  });
});
