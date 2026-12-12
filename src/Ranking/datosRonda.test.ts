import { describe, expect, it } from "vitest";
import {
  calcularAvisoNivel,
  indiceNiveles,
  listarNombres,
  nivelAutomaticoMesa,
  valoresInicialesRonda,
  valoresParaModal,
} from "./datosRonda";
import type { PlayerLevel } from "../data";
import type { GameScore } from "./tipos";

/**
 * Lo que se protege: con qué nivel y ranked nace cada ronda. Ese valor es el
 * que acaba en `partidas.nivel` si nadie lo cambia, y el nivel multiplica la
 * experiencia de toda la mesa: un error aquí se guarda sin que nada chille.
 */

const juego = (parcial: Partial<GameScore> = {}): GameScore => ({
  winner: "King",
  loyalDeathOnLastRebelDeath: 0,
  spyRebelKilled: 0,
  spyFinalDuel: false,
  spyFinalTrio: false,
  spyDeadFinalTrio: false,
  nivel: null,
  isRanked: null,
  ...parcial,
});

/*
 * Sin apuntar, el modal no enseña el nivel ni el ranked: lo que se guarda
 * tiene que ser lo que se eligió en el paso «Mesa de la ronda» (o en la mesa).
 * Si alguien vuelve a mezclar aquí la ronda anterior o el automático, se
 * guardaría un nivel que nadie ha visto.
 */
describe("valoresParaModal", () => {
  const gameScores = [juego({ nivel: 9, isRanked: false }), juego({ nivel: 10, isRanked: true })];
  const paso = { nivel: 8, isRanked: false };

  it("sin mesa ni apuntar: los del paso, ocultos", () => {
    expect(
      valoresParaModal({ apuntada: false, gameScores, ronda: 3, nivelAutomatico: 5, mesa: null, paso })
    ).toEqual({ nivel: 8, isRanked: false, origenNivel: "paso", visibles: false });
  });

  it("con mesa y sin apuntar: los de la mesa, ocultos (no los del paso)", () => {
    expect(
      valoresParaModal({
        apuntada: false,
        gameScores,
        ronda: 3,
        nivelAutomatico: 5,
        mesa: { nivel: 11, isRanked: true },
        paso,
      })
    ).toEqual({ nivel: 11, isRanked: true, origenNivel: "mesa", visibles: false });
  });

  it("ronda apuntada (el «+»): los suyos y a la vista, aunque haya mesa o paso", () => {
    expect(
      valoresParaModal({
        apuntada: true,
        gameScores,
        ronda: 1,
        nivelAutomatico: 5,
        mesa: { nivel: 11, isRanked: true },
        paso,
      })
    ).toEqual({ nivel: 9, isRanked: false, origenNivel: "propia", visibles: true });
  });
});

describe("valoresInicialesRonda con Mesa compartida", () => {
  // La mesa se creó con un nivel y la Mesa ofreció personajes de ese nivel:
  // el modal tiene que nacer con él, no con el de la ronda anterior.
  it("la mesa manda sobre la ronda anterior y el automático", () => {
    const g = [juego({ nivel: 7, isRanked: true })];
    expect(valoresInicialesRonda(g, 2, 5, { nivel: 9, isRanked: false })).toEqual({
      nivel: 9,
      isRanked: false,
      origenNivel: "mesa",
    });
  });

  it("pero no sobre la propia ronda ya enviada", () => {
    const g = [juego({ nivel: 7, isRanked: true })];
    expect(valoresInicialesRonda(g, 1, 5, { nivel: 9, isRanked: false })).toMatchObject({
      nivel: 7,
      isRanked: true,
      origenNivel: "propia",
    });
  });
});

describe("valoresInicialesRonda", () => {
  it("una ronda ya enviada conserva sus valores", () => {
    const g = [juego({ nivel: 7, isRanked: true }), juego({ nivel: 8, isRanked: false })];
    expect(valoresInicialesRonda(g, 2, 5)).toEqual({
      nivel: 8,
      isRanked: false,
      origenNivel: "propia",
    });
  });

  it("una ronda nueva hereda de la anterior enviada más cercana", () => {
    // Ronda 1 a 7 ranked, ronda 2 subida a 8 no ranked: la 4 (con la 3 sin
    // enviar) nace en 8 no ranked, no en el automático.
    const g = [
      juego({ nivel: 7, isRanked: true }),
      juego({ nivel: 8, isRanked: false }),
      juego(),
      juego(),
    ];
    expect(valoresInicialesRonda(g, 4, 5)).toEqual({
      nivel: 8,
      isRanked: false,
      origenNivel: "anterior",
    });
  });

  it("no hereda de rondas posteriores", () => {
    const g = [juego(), juego(), juego({ nivel: 9, isRanked: false })];
    expect(valoresInicialesRonda(g, 1, 5)).toEqual({
      nivel: 5,
      isRanked: true,
      origenNivel: "automatico",
    });
  });

  it("sin nada antes: el automático y ranked", () => {
    expect(valoresInicialesRonda([], 1, 6.5)).toEqual({
      nivel: 6.5,
      isRanked: true,
      origenNivel: "automatico",
    });
  });

  it("sin automático todavía (niveles sin llegar): el mínimo", () => {
    expect(valoresInicialesRonda([], 1, null).nivel).toBe(1);
  });

  it("ignora un nivel guardado que no es una opción del desplegable", () => {
    const g = [juego({ nivel: 6.4, isRanked: true }), juego()];
    expect(valoresInicialesRonda(g, 2, 3)).toMatchObject({
      nivel: 3,
      origenNivel: "automatico",
      isRanked: true,
    });
  });

  it("resuelve nivel y ranked por separado", () => {
    // Una ronda importada de un torneo viejo puede traer is_ranked NULL.
    const g = [juego({ nivel: 4, isRanked: false }), juego({ nivel: 6, isRanked: null }), juego()];
    expect(valoresInicialesRonda(g, 3, 1)).toEqual({
      nivel: 6,
      isRanked: false,
      origenNivel: "anterior",
    });
  });
});

const nivel = (
  nombre: string,
  jugado: number | null,
  desbloqueado: number | null
): PlayerLevel => ({ nombre, nivel: jugado, nivelDesbloqueado: desbloqueado });

/** El índice como lo monta Ranking con lo que llega de la BD. */
const mapa = (...niveles: PlayerLevel[]) => indiceNiveles(niveles);

describe("nivelAutomaticoMesa", () => {
  it("el mínimo de la mesa, y quien no tiene nivel cuenta como 1", () => {
    const m = mapa(nivel("A", 7, 7), nivel("B", 9, 9));
    expect(nivelAutomaticoMesa(["A", "B"], m)).toBe(7);
    expect(nivelAutomaticoMesa(["A", "B", "Nuevo"], m)).toBe(1);
  });

  it("null mientras no han llegado los niveles", () => {
    expect(nivelAutomaticoMesa(["A"], new Map())).toBeNull();
  });

  // En la BD el nombre es citext: "arcan" ES Arcan (no sale como jugador
  // nuevo al guardar). Si aquí se buscara tal cual, contaría como nivel 1 y
  // bajaría el nivel de toda la mesa.
  it("encuentra al jugador aunque esté escrito con otras mayúsculas o espacios", () => {
    const m = mapa(nivel("Arcan", 9, 9), nivel("Miquel", 8, 8));
    expect(nivelAutomaticoMesa([" arcan ", "MIQUEL"], m)).toBe(8);
  });
});

describe("calcularAvisoNivel", () => {
  it("avisa si el que marca el nivel ya ha desbloqueado el siguiente", () => {
    const m = mapa(nivel("A", 7, 9), nivel("B", 9, 9));
    expect(calcularAvisoNivel(["A", "B"], m)).toEqual({
      jugadores: ["A"],
      nivelMesa: 7,
      desbloqueado: 9,
      siguiente: 8,
    });
  });

  it("no avisa si otro empatado en el mínimo no está listo", () => {
    const m = mapa(nivel("A", 7, 9), nivel("B", 7, 7));
    expect(calcularAvisoNivel(["A", "B"], m)).toBeNull();
  });

  it("desde el 6.5 propone el 7, no el 7.5", () => {
    const m = mapa(nivel("A", 6.5, 10));
    expect(calcularAvisoNivel(["A"], m)?.siguiente).toBe(7);
  });

  it("con datos null no afirma nada", () => {
    expect(calcularAvisoNivel(["A"], mapa(nivel("A", null, 5)))).toBeNull();
    expect(calcularAvisoNivel(["A"], mapa(nivel("A", 5, null)))).toBeNull();
  });

  it("sin distinguir mayúsculas, y nombra al jugador como está en la mesa", () => {
    const m = mapa(nivel("Arcan", 7, 9), nivel("Miquel", 9, 9));
    expect(calcularAvisoNivel(["arcan", "miquel"], m)).toEqual({
      jugadores: ["arcan"],
      nivelMesa: 7,
      desbloqueado: 9,
      siguiente: 8,
    });
  });
});

describe("listarNombres", () => {
  it("concuerda con uno, dos y tres", () => {
    expect(listarNombres(["A"])).toBe("A");
    expect(listarNombres(["A", "B"])).toBe("A y B");
    expect(listarNombres(["A", "B", "C"])).toBe("A, B y C");
  });
});
