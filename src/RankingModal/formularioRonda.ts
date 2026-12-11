import type { JsonSchema } from "@jsonforms/core";
import type { GameScore, PlayerScore } from "../Ranking/tipos";
import {
  CAMPO_DUELO_POR_ESPIA,
  CAMPO_MATADOS_POR_ESPIA,
  CAMPO_TRIO_POR_ESPIA,
  claveEspia,
  ROL_DE_ABREVIATURA,
  SIN_ESPIA,
  type DatosAdicionales,
  type JugadorRonda,
  type PuntuacionJugador,
} from "./puntos";

/*
 * Lo que el modal de ronda (RankingModal.tsx) pasa a JsonForms y lo que saca
 * de él, sin estado: los schemas de los dos formularios, los datos con que
 * nace el de jugadores y las filas que se envían con Submit.
 *
 * El modal envuelve los schemas en `useMemo` (con `players` y los jugadores
 * cuyo Alive viene de la mesa, o con los campos requeridos y los espías
 * marcados): un schema nuevo en cada render haría que JsonForms volviera a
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

const esObjetoPlano = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Si dos `data` de JsonForms dicen lo mismo. Los objetos anidados (los datos
 * de cada espía) se comparan por valor: JsonForms devuelve uno nuevo en cada
 * cambio, y comparándolos por identidad el modal entraba en un bucle de
 * renders (el data nuevo vuelve a JsonForms, que avisa con otro nuevo...).
 */
export function igualesPorValor(actual: object, siguiente: object): boolean {
  const a = actual as Record<string, unknown>;
  const b = siguiente as Record<string, unknown>;
  const claves = Object.keys({ ...a, ...b });
  return claves.every((clave) =>
    esObjetoPlano(a[clave]) && esObjetoPlano(b[clave])
      ? igualesPorValor(a[clave] as object, b[clave] as object)
      : Object.is(a[clave], b[clave])
  );
}

/**
 * Los datos adicionales con los de cada espía completos para `espias` (los
 * nombres de los dos espías marcados): una entrada por espía en el trío y en
 * los rebeldes matados (lo que ya hubiera, o no y 0), y el espía del duelo, si
 * sigue siendo uno de los dos, o `SIN_ESPIA`. Las entradas de quien ya no es
 * espía se quitan. Con otro número de espías, los datos tal cual.
 *
 * El modal lo aplica cada vez que cambian los espías: sin un valor, la casilla
 * de un espía nuevo saldría vacía y el schema (que los pide) no dejaría enviar.
 */
export function datosConEspias<T extends DatosAdicionales>(datos: T, espias: readonly string[]): T {
  if (espias.length !== 2) return datos;
  const trio: Record<string, boolean> = {};
  const matados: Record<string, number> = {};
  for (const nombre of espias) {
    const k = claveEspia(nombre);
    trio[k] = datos.trioFinalPorEspia?.[k] === true;
    const m = datos.rebeldesMatadosPorEspia?.[k];
    matados[k] = typeof m === "number" ? m : 0;
  }
  const duelo =
    typeof datos.espiaDueloFinal === "string" && espias.includes(datos.espiaDueloFinal)
      ? datos.espiaDueloFinal
      : SIN_ESPIA;
  return {
    ...datos,
    [CAMPO_DUELO_POR_ESPIA]: duelo,
    [CAMPO_TRIO_POR_ESPIA]: trio,
    [CAMPO_MATADOS_POR_ESPIA]: matados,
  };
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

/*
 * El personaje en el borrador (./borrador.ts).
 *
 * Al vaciar el campo, JsonForms QUITA la clave `X_personaje` del data (no la
 * deja en null), y `JSON.stringify` tampoco escribe una clave undefined. Al
 * reabrir, el borrador se mezcla encima de `datosInicialesJugadores`, que trae
 * el personaje de la ronda ya enviada: sin una marca, el personaje borrado
 * volvía a aparecer. La marca es un `null` explícito en el borrador.
 */

/** El data del formulario de jugadores tal como se guarda en el borrador. */
export function jugadoresParaBorrador(
  players: readonly string[],
  playersData: Record<string, unknown>
): Record<string, unknown> {
  const copia: Record<string, unknown> = { ...playersData };
  for (const player of players) {
    const clave = `${player}_personaje`;
    const valor = copia[clave];
    if (typeof valor !== "string" || valor.trim() === "") copia[clave] = null;
  }
  return copia;
}

/**
 * Los datos con que nace el formulario de jugadores con un borrador: el
 * borrador encima de los iniciales, y una clave en null (un personaje que se
 * vació) se quita en vez de dejar la de la ronda enviada. Ningún campo del
 * schema admite null, así que no hay null que conservar.
 */
export function datosConBorrador<T extends Record<string, unknown>>(
  inicial: T,
  jugadoresBorrador: Record<string, unknown> | undefined
): T {
  if (!jugadoresBorrador) return inicial;
  const mezcla: Record<string, unknown> = { ...inicial, ...jugadoresBorrador };
  for (const [clave, valor] of Object.entries(mezcla)) {
    if (valor === null) delete mezcla[clave];
  }
  return mezcla as T;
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
 *
 * `aliveDesdeMesa`: los jugadores cuyo Alive viene de la Mesa compartida
 * (script 33). Su casilla sale en sólo lectura (`options.readonly`, que
 * JsonForms convierte en deshabilitada).
 */
export function uiEsquemaJugadores(
  players: string[],
  aliveDesdeMesa: ReadonlySet<string> = new Set()
) {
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
              },
              {
                type: "Control",
                scope: `#/properties/${player}_alive`,
                // Lo que viene de la Mesa no se toca aquí: se corrige en la
                // Mesa (Gestionar) y se relee con "Actualizar desde la mesa".
                // La etiqueta es la misma con mesa y sin ella (decisión del
                // cliente: en el modal ya se sabe que viene de la mesa).
                label: "Alive?",
                ...(aliveDesdeMesa.has(player)
                  ? { options: { readonly: true } }
                  : {}),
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

/**
 * Las propiedades de los datos de cada espía, para los `espias` marcados. Sólo
 * se usan si `camposDatosAdicionales` las pide (dos espías y victoria del Rey
 * o de los rebeldes). Las claves de los dos objetos son `claveEspia`: las mismas
 * que lee `puntuarRonda`.
 *
 * `exigirMatados`: si el bando ganador pregunta los rebeldes matados. Sólo
 * entonces lleva su `required`: JsonForms valida también lo que no enseña, y
 * un campo vaciado y luego oculto (se cambió el ganador) bloqueaba Submit sin
 * nada en rojo, como pasaba con el `minimum: 0` que se quitó de estos campos.
 */
function propiedadesPorEspia(espias: readonly string[], exigirMatados: boolean) {
  return {
    [CAMPO_DUELO_POR_ESPIA]: {
      type: "string",
      title: "Which spy reached the final duel?",
      oneOf: [
        ...espias.map((nombre) => ({ const: nombre, title: nombre })),
        { const: SIN_ESPIA, title: "None" },
      ],
    },
    [CAMPO_TRIO_POR_ESPIA]: {
      type: "object",
      properties: Object.fromEntries(
        espias.map((nombre) => [
          claveEspia(nombre),
          {
            type: "boolean",
            title: `Did ${nombre} reach the final trio (king + spy + rebel, or king + spy + spy)?`,
          },
        ])
      ),
    },
    [CAMPO_MATADOS_POR_ESPIA]: {
      type: "object",
      properties: Object.fromEntries(
        espias.map((nombre) => [
          claveEspia(nombre),
          { type: "integer", title: `Rebels killed by ${nombre}` },
        ])
      ),
      // Como el `spyRebelKilled` de un solo espía: vaciar el campo no vale 0.
      ...(exigirMatados ? { required: espias.map(claveEspia) } : {}),
    },
  };
}

/** Los campos con un control por espía (el resto, uno para toda la mesa). */
const CAMPOS_CON_CONTROL_POR_ESPIA = new Set([CAMPO_TRIO_POR_ESPIA, CAMPO_MATADOS_POR_ESPIA]);

/**
 * El schema de los datos adicionales: sólo exige lo que pide el bando ganador
 * (`camposDatosAdicionales`). `espias`: los nombres de los jugadores marcados de
 * espía; con dos, se añaden las propiedades de cada uno.
 */
export function esquemaDatosAdicionales(requeridos: string[], espias: readonly string[] = []) {
  return {
    type: "object",
    properties:
      espias.length === 2
        ? {
            ...PROPIEDADES_DATOS_ADICIONALES,
            ...propiedadesPorEspia(espias, requeridos.includes(CAMPO_MATADOS_POR_ESPIA)),
          }
        : PROPIEDADES_DATOS_ADICIONALES,
    required: requeridos,
  };
}

/**
 * El uischema de los datos adicionales: sólo se ven los que pide el bando
 * ganador. El trío y los rebeldes matados de cada espía, un control por espía.
 */
export function uiEsquemaDatosAdicionales(requeridos: string[], espias: readonly string[] = []) {
  return {
    type: "VerticalLayout",
    elements: [
      {
        type: "Label",
        text: "Additional data",
      },
      ...requeridos.flatMap((requiredField) =>
        CAMPOS_CON_CONTROL_POR_ESPIA.has(requiredField)
          ? espias.map((nombre) => ({
              type: "Control",
              scope: `#/properties/${requiredField}/properties/${claveEspia(nombre)}`,
            }))
          : [
              {
                type: "Control",
                scope: `#/properties/${requiredField}`,
                // Un desplegable y no un autocompletar (el espía del duelo).
                ...(requiredField === CAMPO_DUELO_POR_ESPIA
                  ? { options: { autocomplete: false } }
                  : {}),
              },
            ]
      ),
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
