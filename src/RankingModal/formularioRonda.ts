import type { JsonSchema } from "@jsonforms/core";
import type { GameScore, PlayerScore } from "../Ranking/tipos";
import {
  ROL_DE_ABREVIATURA,
  type JugadorRonda,
  type PuntuacionJugador,
} from "./puntos";

/*
 * Lo que el modal de ronda (RankingModal.tsx) pasa a JsonForms y lo que saca
 * de él, sin estado: los schemas de los dos formularios, los datos con que
 * nace el de jugadores y las filas que se envían con Submit.
 *
 * El modal envuelve los schemas en `useMemo` (con `players` o con los campos
 * requeridos): un schema nuevo en cada render haría que JsonForms volviera a
 * procesarlo, y el Autocomplete del personaje perdería el foco.
 */

/*
 * Lo estable del formulario de datos adicionales, fuera del componente. Antes
 * el schema, el uischema y el config se creaban en cada render, y cada
 * pulsación en el formulario de jugadores le daba al segundo JsonForms un
 * schema "nuevo" que volvía a procesar.
 */
export const CONFIG_DATOS_ADICIONALES = { generateId: true };
export const SIN_REQUERIDOS: string[] = [];
export const PROPIEDADES_DATOS_ADICIONALES = {
  loyalDeathOnLastRebelDeath: {
    type: "integer",
    title: "How many loyalists were dead when the last rebel died?",
  },
  spyRebelKilled: {
    type: "integer",
    title: "Number of rebels killed by spy",
  },
  spyFinalDuel: {
    type: "boolean",
    title: "Spy reached the final duel?",
  },
  spyFinalTrio: {
    type: "boolean",
    title: "Spy reached the final trio (king + spy + rebel)?",
  },
  // Sólo con dos espías y victoria del espía (camposDatosAdicionales).
  spyDeadFinalTrio: {
    type: "boolean",
    title: "Dead spy reached the final trio (king + spy + spy)?",
  },
};

export function igualesPorValor(
  actual: Record<string, unknown>,
  siguiente: Record<string, unknown>
): boolean {
  const claves = Object.keys({ ...actual, ...siguiente });
  return claves.every((clave) =>
    Object.is(actual[clave], siguiente[clave])
  );
}

/**
 * Los datos con que nace el formulario de jugadores: lo que la ronda tenía
 * guardado o, si no, el jugador de la ronda como Rey y el resto rebeldes, y
 * King como ganador.
 */
export function datosInicialesJugadores(
  players: string[],
  previousPoints: PlayerScore[] | undefined,
  previousScore: GameScore | undefined,
  currentRound: number
) {
  return {
    ...players.reduce(
      (acc, player) => {
        const playerIndex = players.indexOf(player);
        const playerScoreRole = previousPoints?.[playerIndex]?.role;
        const playerRole =
          (playerScoreRole && ROL_DE_ABREVIATURA[playerScoreRole]) ||
          (playerIndex + 1 === currentRound ? "King" : "Rebel");
        const playerAlive = previousPoints?.[playerIndex]?.alive;
        const playerPersonaje = previousPoints?.[playerIndex]?.personaje;
        return {
          ...acc,
          [`${player}_role`]: playerRole,
          [`${player}_alive`]: playerAlive ?? true,
          // undefined y no null cuando está vacío: el schema dice "string" y
          // un null haría fallar la validación de JsonForms.
          ...(playerPersonaje ? { [`${player}_personaje`]: playerPersonaje } : {}),
        };
      },
      {
        winner: previousScore?.winner ?? "King",
      }
    ),
  };
}

/** El schema del formulario de jugadores: ganador, y rol, vivo y personaje de cada uno. */
export function esquemaJugadores(players: string[]): JsonSchema {
  return {
    type: "object",
    properties: players.reduce(
      (acc, player) => {
        return {
          ...acc,
          [`${player}_role`]: {
            type: "string",
            enum: ["King", "Loyalist", "Rebel", "Spy"],
          },
          [`${player}_alive`]: {
            type: "boolean",
            default: true,
          },
          // Opcional: no va en `required`.
          [`${player}_personaje`]: {
            type: "string",
          },
        };
      },
      {
        winner: {
          type: "string",
          enum: ["King", "Rebel", "Spy"],
        },
      }
    ),
    required: players.map((player) => `${player}_role`),
  } as JsonSchema;
}

/**
 * El uischema del formulario de jugadores.
 *
 * El orden Role, Alive, Personaje de cada fila no es libre: en el móvil,
 * RankingModal.css pone a ancho completo el TERCER control de la fila para que
 * Personaje baje a su propia línea. Si se cambia el orden o se añade un
 * control, hay que revisar esa regla (y el test de formularioRonda.test.ts).
 */
export function uiEsquemaJugadores(players: string[]) {
  return {
    type: "VerticalLayout",
    elements: [
      {
        type: "Control",
        scope: `#/properties/winner`,
        label: "Winner?",
        options: {
         autocomplete: false,
        },
        style: {
          maxWidth: "120px",
          minWidth: "100px",
        },
      },
      ...players
        .map((player) => [
          {
            type: "Label",
            text: player,
          },
          {
            type: "HorizontalLayout",
            elements: [
              {
                type: "Control",
                scope: `#/properties/${player}_role`,
                label: "Role",
                options: {
                 autocomplete: false,
                },
                style: {
                  maxWidth: "120px",
                  minWidth: "100px",
                },
              },
              {
                type: "Control",
                scope: `#/properties/${player}_alive`,
                label: "Alive?",
              },
              {
                type: "Control",
                scope: `#/properties/${player}_personaje`,
                label: "Personaje",
                // Lo recoge personajeControlTester.
                options: { personaje: true, jugador: player },
              },
            ],
          },
        ])
        .flat(),
    ],
  };
}

/** El schema de los datos adicionales: sólo exige lo que pide el bando ganador. */
export function esquemaDatosAdicionales(requeridos: string[]) {
  return {
    type: "object",
    properties: PROPIEDADES_DATOS_ADICIONALES,
    required: requeridos,
  };
}

/** El uischema de los datos adicionales: sólo se ven los que pide el bando ganador. */
export function uiEsquemaDatosAdicionales(requeridos: string[]) {
  return {
    type: "VerticalLayout",
    elements: [
      {
        type: "Label",
        text: "Additional data",
      },
      ...requeridos.map((requiredField) => ({
        type: "Control",
        scope: `#/properties/${requiredField}`,
      })),
    ],
  };
}

/**
 * Las celdas de la ronda que se envían con Submit, en orden de asiento: rol,
 * puntos y ganador de `puntuarRonda`, y el personaje del formulario.
 */
export function filasEnviadas(
  players: string[],
  playersData: Record<string, unknown>,
  jugadores: readonly JugadorRonda[],
  puntuaciones: readonly PuntuacionJugador[],
  excelIdsPersonaje: Record<string, number | null>
): PlayerScore[] {
  return players.map((player, indice) => {
    const personaje = playersData[`${player}_personaje`];
    const conPersonaje = typeof personaje === "string" && personaje.trim() !== "";
    return {
      role: puntuaciones[indice].rol,
      score: puntuaciones[indice].puntos,
      alive: jugadores[indice].vivo,
      personaje: conPersonaje ? personaje.trim() : null,
      // El excelID es lo que identifica la carta al guardar
      // (buildFilas la traduce a la carta: la clave y su excel_id).
      excelIdPersonaje: conPersonaje ? excelIdsPersonaje[player] ?? null : null,
      winner: puntuaciones[indice].ganador,
      imported: false,
    };
  });
}
