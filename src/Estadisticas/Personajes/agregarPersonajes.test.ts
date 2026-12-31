import { describe, expect, it } from "vitest";
import type { Personaje } from "../../data";
import {
  buscarJugador,
  desgloseJugador,
  estadisticaDeCarta,
  indexarCatalogo,
  porJugador,
  resolverCarta,
  topWinrate,
  type FilaPersonajeJugador,
} from "./agregarPersonajes";

/**
 * Tests de la agregación de /estadisticas/personajes.
 *
 * Lo que se protege: que la BD da una fila por jugador × carta × ROL y aquí se
 * suma (si se olvida, una carta jugada con dos roles saldría dos veces), el
 * mínimo de partidas (sólo sobre el total), los desempates acordados con el
 * cliente, y la vuelta a buscar por nombre cuando `excel_id` es NULL.
 */

const fila = (
  p: Partial<FilaPersonajeJugador> & { personaje_id: number }
): FilaPersonajeJugador => ({
  jugador: "Ana",
  excel_id: p.personaje_id * 10,
  nombre: `Carta ${p.personaje_id}`,
  servidor: null,
  expansion: null,
  version: null,
  rol: "V",
  partidas: 1,
  ganadas: 0,
  activo: true,
  ...p,
});

describe("topWinrate", () => {
  it("suma los roles y los jugadores de una carta en una sola fila", () => {
    const top = topWinrate(
      [
        fila({ personaje_id: 1, rol: "R", partidas: 1, ganadas: 1 }),
        fila({ personaje_id: 1, rol: "V", partidas: 2, ganadas: 1 }),
        fila({ personaje_id: 1, rol: "A", partidas: 2, ganadas: 1, jugador: "Bea" }),
      ],
      1
    );
    expect(top).toHaveLength(1);
    expect(top[0]).toMatchObject({ partidas: 5, ganadas: 3 });
    expect(top[0].porRol).toEqual({
      R: { partidas: 1, ganadas: 1 },
      L: null,
      V: { partidas: 2, ganadas: 1 },
      A: { partidas: 2, ganadas: 1 },
    });
  });

  it("un rol sin partidas es null, no 0 %", () => {
    const [c] = topWinrate([fila({ personaje_id: 1, rol: "L", ganadas: 1 })], 1);
    expect(c.porRol.L).toEqual({ partidas: 1, ganadas: 1 });
    expect(c.porRol.R).toBeNull();
  });

  it("el mínimo va sobre el total de la carta, no sobre cada rol", () => {
    const filas = [
      fila({ personaje_id: 1, partidas: 1, ganadas: 1 }), // 1 de 1: fuera
      fila({ personaje_id: 2, rol: "R", partidas: 1, ganadas: 1 }),
      fila({ personaje_id: 2, rol: "V", partidas: 2, ganadas: 0 }),
    ];
    const top = topWinrate(filas, 3);
    expect(top.map((c) => c.personajeId)).toEqual([2]);
    // El rol con 1 partida se ve aunque no llegue al mínimo.
    expect(top[0].porRol.R).toEqual({ partidas: 1, ganadas: 1 });
  });

  it("ordena por win-rate, luego más partidas, luego nombre; 1/3 empata con 2/6", () => {
    const top = topWinrate(
      [
        fila({ personaje_id: 1, nombre: "Zeta", partidas: 3, ganadas: 1 }),
        fila({ personaje_id: 2, nombre: "Beta", partidas: 6, ganadas: 2 }),
        fila({ personaje_id: 3, nombre: "Alfa", partidas: 3, ganadas: 1 }),
        fila({ personaje_id: 4, nombre: "Gamma", partidas: 3, ganadas: 3 }),
      ],
      3
    );
    expect(top.map((c) => c.nombre)).toEqual(["Gamma", "Beta", "Alfa", "Zeta"]);
  });

  it("el orden no depende de los roles: manda el win-rate general", () => {
    const top = topWinrate(
      [
        // 3/4 en total, pero 0/1 como Rey.
        fila({ personaje_id: 1, rol: "R", partidas: 1, ganadas: 0 }),
        fila({ personaje_id: 1, rol: "V", partidas: 3, ganadas: 3 }),
        // 2/4 en total, 1/1 como Rey.
        fila({ personaje_id: 2, rol: "R", partidas: 1, ganadas: 1 }),
        fila({ personaje_id: 2, rol: "V", partidas: 3, ganadas: 1 }),
      ],
      1
    );
    expect(top.map((c) => c.personajeId)).toEqual([1, 2]);
  });

  it("corta en N aunque haya empate en el último puesto", () => {
    const filas = Array.from({ length: 12 }, (_, i) =>
      fila({ personaje_id: i + 1, nombre: `C${String(i).padStart(2, "0")}`, partidas: 3, ganadas: 2 })
    );
    const top = topWinrate(filas, 3, 10);
    expect(top).toHaveLength(10);
    expect(top[9].nombre).toBe("C09");
  });

  it("dos cartas con el mismo nombre (otra expansión) siguen separadas", () => {
    const top = topWinrate(
      [
        fila({ personaje_id: 1, nombre: "Sun Quan", expansion: "SP", partidas: 3, ganadas: 3 }),
        fila({ personaje_id: 2, nombre: "Sun Quan", expansion: "OL", partidas: 3, ganadas: 0 }),
      ],
      3
    );
    expect(top.map((c) => c.personajeId)).toEqual([1, 2]);
  });

  it("cuenta también a los jugadores no activos", () => {
    const top = topWinrate([fila({ personaje_id: 1, activo: false, partidas: 3 })], 3);
    expect(top).toHaveLength(1);
  });
});

describe("porJugador", () => {
  it("sólo los activos, en orden alfabético", () => {
    const r = porJugador(
      [
        fila({ personaje_id: 1, jugador: "Zoe" }),
        fila({ personaje_id: 1, jugador: "ana" }),
        fila({ personaje_id: 1, jugador: "Inactivo", activo: false }),
      ],
      1
    );
    expect(r.map((j) => j.jugador)).toEqual(["ana", "Zoe"]);
  });

  it("el más jugado suma sus roles antes de comparar", () => {
    const [j] = porJugador(
      [
        // Carta 1: 2 + 2 = 4 partidas repartidas en dos roles.
        fila({ personaje_id: 1, rol: "R", partidas: 2 }),
        fila({ personaje_id: 1, rol: "V", partidas: 2 }),
        // Carta 2: 3 partidas en un solo rol.
        fila({ personaje_id: 2, rol: "V", partidas: 3 }),
      ],
      1
    );
    expect(j.masJugado).toMatchObject({ personajeId: 1, partidas: 4 });
  });

  it("el más jugado desempata por más ganadas y luego por nombre", () => {
    const [j] = porJugador(
      [
        fila({ personaje_id: 1, nombre: "Alfa", partidas: 3, ganadas: 0 }),
        fila({ personaje_id: 2, nombre: "Zeta", partidas: 3, ganadas: 2 }),
        fila({ personaje_id: 3, nombre: "Beta", partidas: 3, ganadas: 2 }),
      ],
      1
    );
    expect(j.masJugado.nombre).toBe("Beta");
  });

  it("el mejor win-rate respeta el mínimo y es null si ninguna llega", () => {
    const filas = [
      fila({ personaje_id: 1, partidas: 1, ganadas: 1 }),
      fila({ personaje_id: 2, partidas: 4, ganadas: 1 }),
      fila({ personaje_id: 3, jugador: "Bea", partidas: 2, ganadas: 2 }),
    ];
    const [ana, bea] = porJugador(filas, 3);
    expect(ana.mejorWinrate?.personajeId).toBe(2);
    expect(bea.mejorWinrate).toBeNull();
    // El más jugado se enseña igual, aunque no llegue al mínimo.
    expect(bea.masJugado.personajeId).toBe(3);
  });

  it("no mezcla las partidas de otros jugadores con la misma carta", () => {
    const [ana] = porJugador(
      [
        fila({ personaje_id: 1, jugador: "Ana", partidas: 1 }),
        fila({ personaje_id: 1, jugador: "Bea", partidas: 9 }),
      ],
      1
    );
    expect(ana.masJugado.partidas).toBe(1);
  });
});

describe("desgloseJugador", () => {
  it("no mezcla las partidas de otro jugador con la misma carta", () => {
    const d = desgloseJugador(
      [
        fila({ personaje_id: 1, jugador: "Ana", partidas: 2, ganadas: 1 }),
        fila({ personaje_id: 1, jugador: "Bea", partidas: 9, ganadas: 9 }),
      ],
      "Ana",
      1
    );
    expect(d.masJugadas).toHaveLength(1);
    expect(d.masJugadas[0]).toMatchObject({ partidas: 2, ganadas: 1 });
  });

  it("suma los roles de una carta antes de ordenar", () => {
    const d = desgloseJugador(
      [
        fila({ personaje_id: 1, rol: "R", partidas: 2, ganadas: 2 }),
        fila({ personaje_id: 1, rol: "V", partidas: 2, ganadas: 0 }),
        fila({ personaje_id: 2, rol: "V", partidas: 3, ganadas: 0 }),
      ],
      "Ana",
      1
    );
    expect(d.masJugadas.map((c) => [c.personajeId, c.partidas])).toEqual([
      [1, 4],
      [2, 3],
    ]);
  });

  it("el mínimo sólo recorta la lista de win-rate; vacía si ninguna llega", () => {
    const d = desgloseJugador(
      [
        fila({ personaje_id: 1, partidas: 2, ganadas: 2 }),
        fila({ personaje_id: 2, partidas: 1, ganadas: 1 }),
      ],
      "Ana",
      3
    );
    expect(d.masJugadas.map((c) => c.personajeId)).toEqual([1, 2]);
    expect(d.mejorWinrate).toEqual([]);
  });

  it("corta cada lista en N", () => {
    const filas = Array.from({ length: 12 }, (_, i) =>
      fila({ personaje_id: i + 1, partidas: 3, ganadas: i % 3 })
    );
    const d = desgloseJugador(filas, "Ana", 3, 10);
    expect(d.masJugadas).toHaveLength(10);
    expect(d.mejorWinrate).toHaveLength(10);
  });

  // «Ver todas»: los totales dicen cuántas hay detrás del corte (el botón
  // enseña ese número), y alargar la lista no reordena las 10 primeras.
  it("totales sin cortar; con n = Infinity, todas y las 10 primeras iguales", () => {
    // 14 cartas: 12 con 3 partidas (llegan al mínimo) y 2 con 1.
    const filas = Array.from({ length: 14 }, (_, i) =>
      fila({ personaje_id: i + 1, partidas: i < 12 ? 3 : 1, ganadas: i % 4 === 0 ? 1 : i % 3 })
    );
    const corta = desgloseJugador(filas, "Ana", 3, 10);
    const entera = desgloseJugador(filas, "Ana", 3, Infinity);
    expect([corta.totalMasJugadas, corta.totalMejorWinrate]).toEqual([14, 12]);
    expect([entera.totalMasJugadas, entera.totalMejorWinrate]).toEqual([14, 12]);
    expect(entera.masJugadas).toHaveLength(14);
    expect(entera.mejorWinrate).toHaveLength(12);
    const ids = (cs: { personajeId: number }[]) => cs.map((c) => c.personajeId);
    expect(ids(entera.masJugadas.slice(0, 10))).toEqual(ids(corta.masJugadas));
    expect(ids(entera.mejorWinrate.slice(0, 10))).toEqual(ids(corta.mejorWinrate));
  });

  // Acoplamiento: la tabla (porJugador) y el desglose ordenan con los mismos
  // criterios. Si uno cambia sin el otro, el primero del desglose dejaría de
  // ser la carta que la fila del jugador enseña justo encima.
  it("el primero de cada lista es el que porJugador pone en la tabla", () => {
    const filas = [
      fila({ personaje_id: 1, nombre: "Alfa", partidas: 3, ganadas: 0 }),
      fila({ personaje_id: 2, nombre: "Zeta", partidas: 3, ganadas: 2 }),
      fila({ personaje_id: 3, nombre: "Beta", partidas: 3, ganadas: 2 }),
      fila({ personaje_id: 4, nombre: "Gamma", rol: "R", partidas: 2, ganadas: 2 }),
      fila({ personaje_id: 4, nombre: "Gamma", rol: "V", partidas: 1, ganadas: 1 }),
      fila({ personaje_id: 5, nombre: "Delta", partidas: 6, ganadas: 6 }),
      fila({ personaje_id: 6, nombre: "Eta", partidas: 1, ganadas: 1 }),
    ];
    for (const minimo of [1, 3, 4, 7]) {
      const [j] = porJugador(filas, minimo);
      const d = desgloseJugador(filas, "Ana", minimo);
      expect(d.masJugadas[0].personajeId).toBe(j.masJugado.personajeId);
      expect(d.mejorWinrate[0]?.personajeId ?? null).toBe(
        j.mejorWinrate?.personajeId ?? null
      );
    }
  });
});

describe("estadisticaDeCarta (el buscador)", () => {
  // Acoplamiento con el top: el puesto que dice el buscador tiene que ser la
  // fila en la que la carta sale en la tabla de encima. Si topWinrate cambia
  // de mínimo u orden sin estadisticaDeCarta, este test falla.
  it("una carta del top tiene de puesto su fila en la tabla", () => {
    const filas = [
      fila({ personaje_id: 1, nombre: "Zeta", partidas: 3, ganadas: 1 }),
      fila({ personaje_id: 2, nombre: "Beta", partidas: 6, ganadas: 2 }),
      fila({ personaje_id: 3, nombre: "Alfa", partidas: 3, ganadas: 1 }),
      fila({ personaje_id: 4, nombre: "Gamma", rol: "R", partidas: 2, ganadas: 2 }),
      fila({ personaje_id: 4, nombre: "Gamma", rol: "V", partidas: 1, ganadas: 1 }),
      fila({ personaje_id: 5, nombre: "Eta", partidas: 2, ganadas: 2 }),
    ];
    for (const minimo of [1, 3]) {
      const top = topWinrate(filas, minimo, Infinity);
      top.forEach((c, i) => {
        const r = estadisticaDeCarta(filas, c.excelId as number, minimo);
        expect(r.puesto).toBe(i + 1);
        expect(r.total).toBe(top.length);
        expect(r.carta).toMatchObject({ partidas: c.partidas, ganadas: c.ganadas });
      });
    }
  });

  it("suma las filas de personajes con el mismo excel_id, con su desglose por rol", () => {
    const r = estadisticaDeCarta(
      [
        fila({ personaje_id: 1, excel_id: 7, expansion: "Vieja", rol: "R", partidas: 2, ganadas: 1 }),
        fila({ personaje_id: 9, excel_id: 7, expansion: "Nueva", rol: "R", partidas: 1, ganadas: 1 }),
        fila({ personaje_id: 9, excel_id: 7, expansion: "Nueva", rol: "A", partidas: 1, ganadas: 0 }),
        fila({ personaje_id: 2, partidas: 3, ganadas: 3 }),
      ],
      7,
      3
    );
    expect(r.carta).toMatchObject({ partidas: 4, ganadas: 2, expansion: "Nueva" });
    expect(r.carta?.porRol).toEqual({
      R: { partidas: 3, ganadas: 2 },
      L: null,
      V: null,
      A: { partidas: 1, ganadas: 0 },
    });
    // Sumada llega al mínimo (4 ≥ 3); cada fila suelta no llegaba.
    expect([r.puesto, r.total]).toEqual([2, 2]);
  });

  it("bajo el mínimo sale la carta sin puesto, y no cuenta en el total", () => {
    const r = estadisticaDeCarta(
      [fila({ personaje_id: 1, partidas: 2, ganadas: 2 }), fila({ personaje_id: 2, partidas: 3 })],
      10,
      3
    );
    expect(r.carta).toMatchObject({ partidas: 2, ganadas: 2 });
    expect([r.puesto, r.total]).toEqual([null, 1]);
  });

  it("una carta que nadie ha jugado da null", () => {
    const r = estadisticaDeCarta([fila({ personaje_id: 1, partidas: 3 })], 999, 3);
    expect([r.carta, r.puesto, r.total]).toEqual([null, null, 1]);
  });
});

describe("buscarJugador", () => {
  const jugadores = [{ jugador: "AliG" }, { jugador: "Han Jin" }];

  it("sin distinguir mayúsculas devuelve el nombre de la tabla", () => {
    expect(buscarJugador(jugadores, "alig")).toBe("AliG");
    expect(buscarJugador(jugadores, " han jin ")).toBe("Han Jin");
  });

  it("null si no está o no se pide nada", () => {
    expect(buscarJugador(jugadores, "Nadie")).toBeNull();
    expect(buscarJugador(jugadores, null)).toBeNull();
  });
});

describe("resolverCarta", () => {
  const p = (excelId: number, nombre: string): Personaje => ({ excelId, nombre, nivel: 5 });
  const indice = indexarCatalogo([p(10, "Zhou Yu"), p(11, "zhou yu"), p(20, "Lu Bu")]);

  it("por excel_id", () => {
    expect(resolverCarta({ excelId: 11, nombre: "Zhou Yu" }, indice)?.excelId).toBe(11);
  });

  it("sin excel_id, la primera del Excel con ese nombre, sin mayúsculas", () => {
    expect(resolverCarta({ excelId: null, nombre: "ZHOU YU " }, indice)?.excelId).toBe(10);
  });

  it("con un excel_id que ya no está en el Excel, también por nombre", () => {
    expect(resolverCarta({ excelId: 999, nombre: "Lu Bu" }, indice)?.excelId).toBe(20);
  });

  it("null si no aparece ni por id ni por nombre", () => {
    expect(resolverCarta({ excelId: null, nombre: "Nadie" }, indice)).toBeNull();
  });
});
