import { describe, expect, it } from "vitest";
import { reglasDe, SISTEMAS_CON_REGLAS } from "../RankingModal/sistemas";
import {
  claveEleccion,
  datosDesdeMesa,
  datosFinalesDesdeMesa,
  eleccionDelPaso,
  esUltimaRonda,
  mesaVigente,
  opcionesEspias,
  PASO_GUARDAR,
  pasoInicial,
  pasoTrasEnviar,
  reyPorDefecto,
  siguienteRondaSinEnviar,
  type MesaRondaGuardada,
} from "./mesaRonda";
import type { MesaCompartida } from "../Mesa/estadoMesa";
import { playerScoreVacio } from "./rawDataPantalla";
import type { PlayerScore } from "./tipos";

const guardada = (jugadores: string[]): MesaRondaGuardada => ({
  id: "x", claveHost: "y", jugadores, nivel: 8, isRanked: true, impreso: null,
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
  const con = (role: string | null): PlayerScore => ({ ...playerScoreVacio(), role });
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
  const con = (role: string | null): PlayerScore => ({ ...playerScoreVacio(), role });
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
    expect(esUltimaRonda(scores, ronda, 5)).toBe(paso === PASO_GUARDAR);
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
    // Quien no está en la mesa (Eva) no recibe Alive: se queda como esté.
    expect(d.vivos).toEqual({ carl: true, Dani: true, Ana: true, Bea: true });
  });
});

/*
 * El desplegable de espías del paso "Mesa de la ronda" no puede ofrecer un
 * número que el modal rechace al cerrar la ronda ("Spy must be between…"):
 * si alguien estrecha `minSpy`/`maxSpy` de la tabla de un sistema sin tocar
 * opcionesEspias (o al revés), la mesa se crea y la ronda no se puede cerrar.
 * Vale para cada sistema con reglas (./sistemas.ts del modal).
 */
describe("opcionesEspias", () => {
  const casos = SISTEMAS_CON_REGLAS.flatMap((id) => [5, 6, 7, 8, 9, 10].map((n) => [id, n] as const));
  it.each(casos)("sistema %s, mesa de %i: dentro de lo que puntúa el modal", (id, n) => {
    const reglas = reglasDe(id)!;
    const tabla = reglas.tabla[n];
    for (const e of opcionesEspias(n, reglas) ?? []) {
      expect(e).toBeGreaterThanOrEqual(tabla.minSpy);
      expect(e).toBeLessThanOrEqual(tabla.maxSpy);
    }
  });
  it.each(["2024-01-01", "2026-12-01"])("%s: sólo 6 y 8 tienen dos repartos, con 1 espía por defecto", (id) => {
    const reglas = reglasDe(id)!;
    expect([5, 6, 7, 8, 9, 10].filter((n) => opcionesEspias(n, reglas) !== null)).toEqual([6, 8]);
    expect(opcionesEspias(8, reglas)?.[0]).toBe(1);
  });
  it("2021: las tablas son de un espía, no hay nada que elegir", () => {
    const reglas = reglasDe("2021-04-01")!;
    expect([5, 6, 7, 8, 9, 10].filter((n) => opcionesEspias(n, reglas) !== null)).toEqual([]);
  });
});

describe("datosFinalesDesdeMesa", () => {
  /** Una mesa de 5 con el rey en la posición 0 y los muertos indicados. */
  const mesa = (muertos: number[]) =>
    ({
      rey: 0,
      asientos: ["Rey", "Ana", "Bea", "Carl", "Dani"].map((jugador, posicion) => ({
        posicion,
        jugador,
        muerto: muertos.includes(posicion),
      })),
    }) as unknown as MesaCompartida;
  const todos = {
    terminada: true,
    roles: [
      { posicion: 0, rol: "R" as const },
      { posicion: 1, rol: "L" as const },
      { posicion: 2, rol: "V" as const },
      { posicion: 3, rol: "V" as const },
      { posicion: 4, rol: "A" as const },
    ],
  };
  const jugadores = ["ana", "Bea", "Carl", "Dani", "Rey"];

  it("sin terminar (o sin respuesta), nada", () => {
    expect(datosFinalesDesdeMesa(mesa([0]), { terminada: false, roles: [] }, jugadores)).toEqual({
      roles: {},
      ganador: null,
      avisoGanador: null,
    });
    expect(datosFinalesDesdeMesa(mesa([0]), null, jugadores).ganador).toBeNull();
  });

  it("roles por nombre (otro orden en Ranking) con los nombres del formulario", () => {
    const d = datosFinalesDesdeMesa(mesa([2, 3, 4]), todos, jugadores);
    expect(d.roles).toEqual({ Rey: "King", ana: "Loyalist", Bea: "Rebel", Carl: "Rebel", Dani: "Spy" });
    expect(d.ganador).toBe("King");
  });

  it("rey muerto: rebeldes si queda más de uno vivo, o el único vivo no es espía", () => {
    expect(datosFinalesDesdeMesa(mesa([0, 1]), todos, jugadores).ganador).toBe("Rebel");
    expect(datosFinalesDesdeMesa(mesa([0, 1, 3, 4]), todos, jugadores).ganador).toBe("Rebel");
  });

  it("rey muerto y el espía, único vivo: gana el espía", () => {
    expect(datosFinalesDesdeMesa(mesa([0, 1, 2, 3]), todos, jugadores).ganador).toBe("Spy");
  });

  it("rey muerto y un único vivo sin rol: no se sabe, y se avisa", () => {
    const sinDani = { terminada: true, roles: todos.roles.slice(0, 4) };
    const d = datosFinalesDesdeMesa(mesa([0, 1, 2, 3]), sinDani, jugadores);
    expect(d.ganador).toBeNull();
    expect(d.avisoGanador).toContain("Dani");
    expect(d.roles).not.toHaveProperty("Dani");
  });

  // 10 jugadores: dos espías. Con el rey muerto, si quedan los dos espías
  // vivos ganan los rebeldes (el espía gana sólo si queda solo).
  it("dos espías vivos con el rey muerto: rebeldes", () => {
    const diez = {
      rey: 0,
      asientos: Array.from({ length: 10 }, (_, posicion) => ({
        posicion,
        jugador: `J${posicion}`,
        muerto: posicion < 8,
      })),
    } as unknown as MesaCompartida;
    const roles = { terminada: true, roles: [{ posicion: 8, rol: "A" as const }, { posicion: 9, rol: "A" as const }] };
    const nombres = Array.from({ length: 10 }, (_, i) => `J${i}`);
    expect(datosFinalesDesdeMesa(diez, roles, nombres).ganador).toBe("Rebel");
    const uno = { ...diez, asientos: diez.asientos.map((a) => ({ ...a, muerto: a.posicion !== 9 })) };
    expect(datosFinalesDesdeMesa(uno, roles, nombres).ganador).toBe("Spy");
  });
});

describe("pasoInicial", () => {
  const base = { numJugadores: 5, ronda: 1, rondaTieneMesa: false, hayRondasEnviadas: false };
  it("sin mesa válida, empezar; con todo enviado, guardar", () => {
    expect(pasoInicial({ ...base, numJugadores: 3 })).toBe(0);
    expect(pasoInicial({ ...base, ronda: null })).toBe(PASO_GUARDAR);
  });
  it("con la mesa de la ronda creada, a la mesa (donde se cierra); si no, jugadores o mesa", () => {
    expect(pasoInicial({ ...base, rondaTieneMesa: true })).toBe(2);
    expect(pasoInicial(base)).toBe(1);
    expect(pasoInicial({ ...base, ronda: 2, hayRondasEnviadas: true })).toBe(2);
  });
});

/*
 * Sin mesa, el modal guarda el nivel, el ranked y el rey del paso sin
 * enseñarlos: lo guardado tiene que ser lo que se vio, también tras una
 * recarga. Lo que no sea de esta ronda y este orden de asiento no vale.
 */
describe("eleccionDelPaso", () => {
  const jugadores = ["Ana", "Bea", "Carl", "Dani", "Eva"];
  const clave = claveEleccion(2, jugadores);
  const defectos = { rey: 1, nivel: 7, isRanked: true };

  it("toma lo guardado campo a campo; lo no tocado sigue a los de por defecto", () => {
    expect(
      eleccionDelPaso({ clave, rey: 3, nivel: null, isRanked: false }, clave, defectos, 5)
    ).toEqual({ rey: 3, nivel: 7, isRanked: false });
    // El nivel por defecto puede cambiar (llegan los niveles de la BD).
    expect(
      eleccionDelPaso({ clave, rey: null, nivel: null, isRanked: null }, clave, { ...defectos, nivel: 9 }, 5)
    ).toEqual({ rey: 1, nivel: 9, isRanked: true });
  });

  it("otra ronda u otro orden de asiento: los de por defecto", () => {
    const guardada = { clave, rey: 3, nivel: 10, isRanked: false };
    expect(eleccionDelPaso(guardada, claveEleccion(3, jugadores), defectos, 5)).toEqual(defectos);
    const otroOrden = ["Bea", "Ana", "Carl", "Dani", "Eva"];
    expect(eleccionDelPaso(guardada, claveEleccion(2, otroOrden), defectos, 5)).toEqual(defectos);
    // Mayúsculas no: es el mismo jugador (citext en la BD).
    expect(
      eleccionDelPaso(guardada, claveEleccion(2, jugadores.map((j) => j.toLowerCase())), defectos, 5)
    ).toEqual({ rey: 3, nivel: 10, isRanked: false });
  });

  it("lo que no cuadra vuelve a los de por defecto (viene de localStorage)", () => {
    expect(
      eleccionDelPaso({ clave, rey: 7, nivel: 6.4, isRanked: "sí" }, clave, defectos, 5)
    ).toEqual(defectos);
    expect(eleccionDelPaso("roto", clave, defectos, 5)).toEqual(defectos);
    expect(eleccionDelPaso(null, clave, defectos, 5)).toEqual(defectos);
  });
});
