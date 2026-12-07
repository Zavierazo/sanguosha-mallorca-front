import { describe, expect, it } from "vitest";
import { claveDeMesa, indiceTorneosPorMesa, mismoDestino } from "./torneosDeMesa";

const torneo = (torneoId: string, jugadores: string[]) => ({ torneoId, jugadores });

describe("indiceTorneosPorMesa", () => {
  // Lo que protege: un `new Map(torneos.map(...))` se quedaría con el ÚLTIMO
  // torneo de cada mesa, y la web avisaría (y continuaría) otro torneo que el
  // que casaba antes, sin que nada chille.
  it("con dos torneos de la misma mesa se queda con el primero de la lista", () => {
    const indice = indiceTorneosPorMesa([
      torneo("1087", ["Arcan", "Miquel", "Bahamut", "Echan", "Marc"]),
      torneo("1001", ["Marc", "Echan", "Bahamut", "Miquel", "Arcan"]),
    ]);
    expect(indice.get(claveDeMesa(["Echan", "Arcan", "Marc", "Miquel", "Bahamut"]))?.torneoId).toBe(
      "1087"
    );
  });

  it("no casa mesas con un jugador de más o de menos", () => {
    const indice = indiceTorneosPorMesa([torneo("1", ["A", "B", "C", "D", "E"])]);
    expect(indice.get(claveDeMesa(["A", "B", "C", "D"]))).toBeUndefined();
    expect(indice.get(claveDeMesa(["A", "B", "C", "D", "E", "F"]))).toBeUndefined();
  });

  // Lo que protege: en la BD `jugadores.nombre` es citext y "AliG" es "Alig".
  // Si la clave distinguiera mayúsculas, esa mesa no avisaría de su torneo y
  // no se podría continuar. Continue Tournament casa con la misma regla: ver
  // continuarTorneo.test.ts.
  it("no distingue mayúsculas ni espacios a los lados, como la BD (citext)", () => {
    const indice = indiceTorneosPorMesa([torneo("1", ["AliG", "B", "C", "D", "E"])]);
    expect(indice.get(claveDeMesa(["alig ", "b", "C", "D", "E"]))?.torneoId).toBe("1");
  });
});

/*
 * Lo que protege: GuardarPartida sólo deja que Ranking apunte el torneo
 * devuelto (y marque sus rondas como guardadas) si la pantalla sigue en la
 * mesa y el torneo a los que se mandó. Si esto diera true con otra mesa, las
 * rondas de la mesa nueva se mandarían como continuación de un torneo ajeno;
 * si diera false al reordenar, un guardado normal dejaría de apuntarse.
 */
describe("mismoDestino", () => {
  const mesa = ["Arcan", "Miquel", "Bahamut", "Echan", "Marc"];

  it("reordenar o cambiar mayúsculas no es otro destino", () => {
    expect(
      mismoDestino(
        { jugadores: mesa, torneoId: 1087 },
        { jugadores: ["marc", "Echan", "Bahamut", "miquel", "Arcan"], torneoId: 1087 }
      )
    ).toBe(true);
  });

  it("otro jugador sí", () => {
    expect(
      mismoDestino(
        { jugadores: mesa, torneoId: 1087 },
        { jugadores: [...mesa.slice(0, 4), "Corrin"], torneoId: 1087 }
      )
    ).toBe(false);
  });

  it("otro torneo con la misma mesa también (otro Raw Data importado)", () => {
    expect(
      mismoDestino({ jugadores: mesa, torneoId: null }, { jugadores: mesa, torneoId: 1090 })
    ).toBe(false);
  });

  it("dos torneos nuevos de mesas distintas no son el mismo destino", () => {
    expect(
      mismoDestino(
        { jugadores: mesa, torneoId: null },
        { jugadores: ["A", "B", "C", "D", "E"], torneoId: null }
      )
    ).toBe(false);
  });
});