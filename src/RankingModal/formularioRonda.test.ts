import { describe, expect, it } from "vitest";
import type { PlayerScore } from "../Ranking/tipos";
import { datosInicialesJugadores, uiEsquemaJugadores } from "./formularioRonda";

/*
 * El formulario de jugadores del modal de ronda. Dos acoplamientos que no se
 * ven desde este fichero:
 *
 * - RankingModal.css pone a ancho completo el TERCER control de cada fila
 *   (`.MuiGrid-direction-xs-row > :nth-child(3)`) para que, en el móvil,
 *   Personaje baje a su línea y Role y Alive compartan la de arriba. Si el
 *   orden cambia o se añade un control, esa regla se aplica a otro campo.
 * - `personajeControlTester` elige el renderer del personaje por
 *   `options.personaje === true`, y PersonajeControl saca el jugador de
 *   `options.jugador`. Sin ellas el campo sale como texto libre.
 */

interface Control {
  type: string;
  scope?: string;
  options?: Record<string, unknown>;
}

describe("uiEsquemaJugadores", () => {
  const ui = uiEsquemaJugadores(["Ana", "Bob"]);
  const filas = (ui.elements as { type: string; elements?: Control[] }[])
    .filter((e) => e.type === "HorizontalLayout")
    .map((e) => ({ elements: e.elements ?? [] }));

  it("cada fila lleva Role, Alive y Personaje, en ese orden", () => {
    expect(filas).toHaveLength(2);
    expect(filas[0].elements.map((c) => c.scope)).toEqual([
      "#/properties/Ana_role",
      "#/properties/Ana_alive",
      "#/properties/Ana_personaje",
    ]);
    expect(filas[1].elements).toHaveLength(3);
  });

  it("el control de Personaje lleva lo que leen el tester y el renderer", () => {
    expect(filas[1].elements[2].options).toEqual({ personaje: true, jugador: "Bob" });
  });
});

describe("datosInicialesJugadores", () => {
  const jugadores = ["Ana", "Bob", "Cid", "Dan", "Eva"];

  it("sin nada guardado: el jugador de la ronda es Rey, el resto rebeldes, gana el Rey", () => {
    const datos = datosInicialesJugadores(jugadores, undefined, undefined, 2) as Record<
      string,
      unknown
    >;

    expect(datos.winner).toBe("King");
    expect(datos.Bob_role).toBe("King");
    expect(datos.Ana_role).toBe("Rebel");
    expect(datos.Eva_alive).toBe(true);
  });

  it("con la ronda guardada traduce R/L/V/A y no crea la clave de un personaje vacío", () => {
    const celda = (role: string, parcial: Partial<PlayerScore> = {}): PlayerScore => ({
      role,
      score: 0,
      alive: true,
      winner: false,
      ...parcial,
    });
    const guardada = [
      celda("V", { alive: false }),
      celda("R", { personaje: "Cao Cao" }),
      celda("L"),
      celda("A", { personaje: "" }),
      celda("V"),
    ];

    const datos = datosInicialesJugadores(jugadores, guardada, undefined, 1) as Record<
      string,
      unknown
    >;

    expect([datos.Ana_role, datos.Bob_role, datos.Cid_role, datos.Dan_role]).toEqual([
      "Rebel",
      "King",
      "Loyalist",
      "Spy",
    ]);
    expect(datos.Ana_alive).toBe(false);
    expect(datos.Bob_personaje).toBe("Cao Cao");
    // Un null (o una cadena vacía) como valor rompería la validación de
    // JsonForms: el schema dice "string". La clave no tiene que existir.
    expect("Dan_personaje" in datos).toBe(false);
    expect("Ana_personaje" in datos).toBe(false);
  });
});
