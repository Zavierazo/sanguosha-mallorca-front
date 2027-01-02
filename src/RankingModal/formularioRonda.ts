import type { JsonSchema } from "@jsonforms/core";
import type { GameScore, PlayerScore } from "../Ranking/tipos";
import { FASE_DUELO, FASE_TRIO_LEAL, FASE_TRIO_REBELDE, SIN_FASE } from "./config";
import {
  CAMPO_CUATRO_POR_ESPIA,
  CAMPO_DUELO_POR_ESPIA,
  CAMPO_FASE_POR_ESPIA,
  CAMPO_LEALES_POR_ESPIA,
  CAMPO_MATADOS_POR_ESPIA,
  CAMPO_QUIEN_MATO_AL_REY,
  CAMPO_REBELDES_POR_ESPIA,
  CAMPO_TRIO_POR_ESPIA,
  claveEspia,
  ROL_DE_ABREVIATURA,
  SIN_ASESINO,
  SIN_ESPIA,
  maximoKills,
  maximoRecuento,
  type DatosAdicionales,
  type JugadorRonda,
  type MaximosRonda,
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
  // Sistema 2026 (config2026.ts). La fase (`spyFinalStage`) va aparte: sus
  // opciones dependen de la mesa (esquemaDatosAdicionales).
  loyalDeathOnSpyDeath: {
    type: "integer",
    title: "How many loyalists were dead when the spy died?",
  },
  rebelDeathOnSpyDeath: {
    type: "integer",
    title: "How many rebels were dead when the spy died?",
  },
  spyLastFourLoyalDead: {
    type: "boolean",
    title: "Spy reached the last four players with a loyalist already dead?",
  },
  firstRoundWin: {
    type: "boolean",
    title: "Game ended in the first round?",
  },
};

/** Cómo se lee cada fase del espía en los desplegables. */
const TITULO_FASE: Readonly<Record<string, string>> = {
  [SIN_FASE]: "None",
  [FASE_DUELO]: "Final duel (king + spy)",
  [FASE_TRIO_LEAL]: "Final trio king + loyalist + spy",
  [FASE_TRIO_REBELDE]: "Final trio king + spy + rebel",
};

/** Las opciones del desplegable de la fase: las de la mesa y "None" al final. */
const opcionesFase = (fases: readonly string[]) => [
  ...fases.map((fase) => ({ const: fase, title: TITULO_FASE[fase] ?? fase })),
  { const: SIN_FASE, title: TITULO_FASE[SIN_FASE] },
];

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
  // Los de 2026 (en los demás sistemas no se preguntan y no cuentan).
  const fase: Record<string, string> = {};
  const leales: Record<string, number> = {};
  const rebeldes: Record<string, number> = {};
  const cuatro: Record<string, boolean> = {};
  const numero = (v: unknown) => (typeof v === "number" ? v : 0);
  for (const nombre of espias) {
    const k = claveEspia(nombre);
    trio[k] = datos.trioFinalPorEspia?.[k] === true;
    matados[k] = numero(datos.rebeldesMatadosPorEspia?.[k]);
    const f = datos.faseFinalPorEspia?.[k];
    fase[k] = typeof f === "string" ? f : SIN_FASE;
    leales[k] = numero(datos.lealesMuertosPorEspia?.[k]);
    rebeldes[k] = numero(datos.rebeldesMuertosPorEspia?.[k]);
    cuatro[k] = datos.ultimosCuatroPorEspia?.[k] === true;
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
    [CAMPO_FASE_POR_ESPIA]: fase,
    [CAMPO_LEALES_POR_ESPIA]: leales,
    [CAMPO_REBELDES_POR_ESPIA]: rebeldes,
    [CAMPO_CUATRO_POR_ESPIA]: cuatro,
  };
}

type UltimosCuatroImplicito = { fases: readonly string[]; conTrio: boolean } | undefined;

/**
 * Los datos con "últimos cuatro con un leal muerto" marcado allí donde la fase
 * lo implica (`ultimosCuatroImplicito` de la tabla): la casilla de la mesa y,
 * con dos espías (`espias`), la de cada espía según SU fase y SU trío. Los
 * mismos datos si no cambia nada. Nunca desmarca: al cambiar de fase la
 * casilla vuelve a poderse tocar, con lo que tuviera.
 */
export function datosConUltimosCuatro<T extends DatosAdicionales>(
  implicito: UltimosCuatroImplicito,
  datos: T,
  espias: readonly string[] = []
): T {
  if (!implicito) return datos;
  const implica = (fase: unknown, trio: unknown) =>
    (typeof fase === "string" && implicito.fases.includes(fase)) || (implicito.conTrio && trio === true);
  let siguiente = datos;
  if (implica(datos.spyFinalStage, datos.spyFinalTrio) && datos.spyLastFourLoyalDead !== true) {
    siguiente = { ...siguiente, spyLastFourLoyalDead: true };
  }
  if (espias.length === 2) {
    const cuatro = { ...(datos.ultimosCuatroPorEspia ?? {}) };
    let cambia = false;
    for (const nombre of espias) {
      const k = claveEspia(nombre);
      if (implica(datos.faseFinalPorEspia?.[k], datos.trioFinalPorEspia?.[k]) && cuatro[k] !== true) {
        cuatro[k] = true;
        cambia = true;
      }
    }
    if (cambia) siguiente = { ...siguiente, [CAMPO_CUATRO_POR_ESPIA]: cuatro };
  }
  return siguiente;
}

/**
 * La regla de JsonForms que bloquea la casilla de los últimos cuatro mientras
 * la fase (o el trío) la implique: `faseScope` y `trioScope`, los de la mesa o
 * los del espía.
 */
function reglaUltimosCuatro(implicito: UltimosCuatroImplicito, faseScope: string, trioScope: string) {
  if (!implicito) return {};
  const condiciones = [
    ...(implicito.fases.length > 0
      ? [{ scope: faseScope, schema: { enum: [...implicito.fases] }, failWhenUndefined: true }]
      : []),
    ...(implicito.conTrio ? [{ scope: trioScope, schema: { const: true }, failWhenUndefined: true }] : []),
  ];
  if (condiciones.length === 0) return {};
  return {
    rule: {
      effect: "DISABLE",
      // Con una sola condición, la condición tal cual; con dos, cualquiera de ellas.
      condition: condiciones.length === 1 ? condiciones[0] : { type: "OR", conditions: condiciones },
    },
  };
}

/**
 * Los datos de "Who killed the King?" con un valor válido para los `rebeldes`
 * marcados ahora: el elegido si sigue siendo rebelde y, si no (o no había),
 * `SIN_ASESINO`. Los mismos datos si ya estaba bien.
 *
 * El modal lo aplica cada vez que cambian los rebeldes en un sistema con kills
 * por jugador: el campo se exige cuando ganan los rebeldes, y sin valor
 * Submit diría "Hay campos vacíos".
 */
export function datosConAsesino<T extends DatosAdicionales>(datos: T, rebeldes: readonly string[]): T {
  const actual = datos.quienMatoAlRey;
  if (actual === SIN_ASESINO || (typeof actual === "string" && rebeldes.includes(actual))) return datos;
  return { ...datos, [CAMPO_QUIEN_MATO_AL_REY]: SIN_ASESINO };
}

/** Las kills que puede tener cada jugador (2011), por nombre, según su rol y los muertos. */
export function killsMaximasDe(
  players: readonly string[],
  jugadores: readonly JugadorRonda[],
  maximos: MaximosRonda
): Record<string, number> {
  return Object.fromEntries(players.map((p, i) => [p, maximoKills(jugadores[i]?.rol, maximos)]));
}

/**
 * El formulario de jugadores con las kills de cada uno bajadas a su máximo
 * (`killsMaximasDe`): al cambiar un rol o Alive?, un valor elegido puede dejar
 * de ser una opción. Los mismos datos si no cambia nada.
 */
export function killsAcotadas<T extends Record<string, unknown>>(
  players: readonly string[],
  datos: T,
  killsMaximas: Readonly<Record<string, number>>
): T {
  let siguiente: T = datos;
  for (const p of players) {
    const clave = claveKills(p);
    const valor = datos[clave];
    const max = killsMaximas[p] ?? 0;
    if (typeof valor === "number" && valor > max) siguiente = { ...siguiente, [clave]: max };
  }
  return siguiente;
}

/** La clave de las kills de un jugador en el formulario de jugadores. */
export const claveKills = (player: string) => `${player}_kills`;

/**
 * Las kills de cada jugador del formulario, por nombre (lo que se guarda en
 * `GameScore.killsPorJugador`). Vacío o no entero cuenta 0.
 */
export function killsDelFormulario(
  players: readonly string[],
  playersData: Record<string, unknown>
): Record<string, number> {
  return Object.fromEntries(
    players.map((p) => {
      const v = playersData[claveKills(p)];
      return [p, typeof v === "number" && Number.isInteger(v) ? v : 0];
    })
  );
}

/**
 * Los datos con que nace el formulario de jugadores: lo que la ronda tenía
 * guardado o, si no, el jugador de la ronda como Rey y el resto rebeldes, y
 * King como ganador. Con `conKills` (2011), las kills de la ronda enviada, o 0.
 */
export function datosInicialesJugadores(
  players: string[],
  previousPoints: PlayerScore[] | undefined,
  previousScore: GameScore | undefined,
  currentRound: number,
  conKills = false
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
          ...(conKills
            ? { [claveKills(player)]: previousScore?.killsPorJugador?.[player] ?? 0 }
            : {}),
        };
      },
      {
        winner: previousScore?.winner ?? "King",
      }
    ),
  };
}

/**
 * El formulario de jugadores con `rey` de Rey: pasa a King, y cualquier otro
 * King a Rebel (sólo puede haber uno). El resto de roles no se toca. Un `rey`
 * que no está en la mesa no cambia nada.
 *
 * Lo usan el rey de la mesa compartida y, sin mesa, el elegido en el paso
 * «Mesa de la ronda».
 */
export function conRey<T extends Record<string, unknown>>(
  datos: T,
  players: readonly string[],
  rey: string
): T {
  if (!players.includes(rey)) return datos;
  const siguiente: Record<string, unknown> = { ...datos };
  for (const jugador of players) {
    const clave = `${jugador}_role`;
    if (jugador === rey) siguiente[clave] = "King";
    else if (siguiente[clave] === "King") siguiente[clave] = "Rebel";
  }
  return siguiente as T;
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

/**
 * El data del formulario de jugadores tal como se guarda en el borrador. Con
 * `conKills`, unas kills vaciadas llevan la misma marca que el personaje: si
 * no, al reabrir volverían las de la ronda enviada.
 */
export function jugadoresParaBorrador(
  players: readonly string[],
  playersData: Record<string, unknown>,
  conKills = false
): Record<string, unknown> {
  const copia: Record<string, unknown> = { ...playersData };
  for (const player of players) {
    const clave = `${player}_personaje`;
    const valor = copia[clave];
    if (typeof valor !== "string" || valor.trim() === "") copia[clave] = null;
    if (conKills && typeof copia[claveKills(player)] !== "number") copia[claveKills(player)] = null;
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

/**
 * El schema del formulario de jugadores: ganador, y rol, vivo y personaje de
 * cada uno; con `conKills` (2011), también sus kills.
 */
export function esquemaJugadores(
  players: string[],
  conKills = false,
  /** Las kills que puede tener cada jugador: con ellas, Kills es un desplegable. */
  killsMaximas?: Readonly<Record<string, number>>
): JsonSchema {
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
          // Sin `minimum`: un negativo lo dice validarRonda en el pie (con
          // `minimum`, JsonForms lo marcaría en rojo aunque el campo esté
          // oculto, el del espía).
          ...(conKills
            ? {
                [claveKills(player)]: {
                  type: "integer",
                  ...(killsMaximas ? { oneOf: opcionesRecuento(killsMaximas[player] ?? 0) } : {}),
                },
              }
            : {}),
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
 * El orden de cada fila no es libre: Role, Alive, (Kills,) Personaje. En el
 * móvil, RankingModal.css pone a ancho completo el ÚLTIMO control de la fila
 * para que Personaje baje a su propia línea. Si se cambia el orden o se añade
 * un control detrás de Personaje, hay que revisar esa regla (y el test de
 * formularioRonda.test.ts).
 *
 * `aliveDesdeMesa`: los jugadores cuyo Alive viene de la Mesa compartida
 * (script 33). Su casilla sale en sólo lectura (`options.readonly`, que
 * JsonForms convierte en deshabilitada).
 *
 * `conKills` (2011): un campo "Kills" entre Alive y Personaje, oculto si el
 * jugador es espía (el espía no cobra kills).
 */
export function uiEsquemaJugadores(
  players: string[],
  aliveDesdeMesa: ReadonlySet<string> = new Set(),
  conKills = false,
  /**
   * Las kills que puede tener cada jugador: Kills es un desplegable y, con
   * máximo 0 (el espía, o sin muertos que pudiera causar), no se enseña.
   */
  killsMaximas?: Readonly<Record<string, number>>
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
              ...(conKills && (!killsMaximas || (killsMaximas[player] ?? 0) > 0)
                ? [
                    {
                      type: "Control",
                      scope: `#/properties/${claveKills(player)}`,
                      label: "Kills",
                      ...(killsMaximas ? { options: { autocomplete: false } } : {}),
                      rule: {
                        effect: "HIDE",
                        condition: {
                          scope: `#/properties/${player}_role`,
                          schema: { const: "Spy" },
                        },
                      },
                    },
                  ]
                : []),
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
function propiedadesPorEspia(
  espias: readonly string[],
  requeridos: readonly string[],
  fases: readonly string[],
  espiasVivos: readonly string[]
) {
  const porEspia = (titulo: (nombre: string) => string, tipo: "integer" | "boolean") =>
    Object.fromEntries(espias.map((nombre) => [claveEspia(nombre), { type: tipo, title: titulo(nombre) }]));
  // Los recuentos, como el `spyRebelKilled` de un solo espía: vaciar el campo
  // no vale 0. Sólo exigidos cuando se preguntan (ver arriba).
  const exigir = (campo: string) =>
    requeridos.includes(campo) ? { required: espias.map(claveEspia) } : {};
  return {
    // 2026 (config2026.ts).
    [CAMPO_FASE_POR_ESPIA]: {
      type: "object",
      properties: Object.fromEntries(
        espias.map((nombre) => [
          claveEspia(nombre),
          { type: "string", title: `How far did ${nombre} get?`, oneOf: opcionesFase(fases) },
        ])
      ),
    },
    [CAMPO_LEALES_POR_ESPIA]: {
      type: "object",
      properties: porEspia((n) => `Loyalists dead when ${n} died`, "integer"),
      ...exigir(CAMPO_LEALES_POR_ESPIA),
    },
    [CAMPO_REBELDES_POR_ESPIA]: {
      type: "object",
      properties: porEspia((n) => `Rebels dead when ${n} died`, "integer"),
      // Sólo los de los espías muertos: el del vivo no se enseña ni cuenta.
      ...(requeridos.includes(CAMPO_REBELDES_POR_ESPIA)
        ? { required: espias.filter((n) => !espiasVivos.includes(n)).map(claveEspia) }
        : {}),
    },
    [CAMPO_CUATRO_POR_ESPIA]: {
      type: "object",
      properties: porEspia((n) => `Did ${n} reach the last four players with a loyalist already dead?`, "boolean"),
    },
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
      ...exigir(CAMPO_MATADOS_POR_ESPIA),
    },
  };
}

/** Los campos con un control por espía (el resto, uno para toda la mesa). */
const CAMPOS_CON_CONTROL_POR_ESPIA = new Set([
  CAMPO_TRIO_POR_ESPIA,
  CAMPO_MATADOS_POR_ESPIA,
  CAMPO_FASE_POR_ESPIA,
  CAMPO_LEALES_POR_ESPIA,
  CAMPO_REBELDES_POR_ESPIA,
  CAMPO_CUATRO_POR_ESPIA,
]);

/** Los campos que son desplegables y no autocompletar. */
const CAMPOS_DESPLEGABLE = new Set([
  CAMPO_DUELO_POR_ESPIA,
  CAMPO_QUIEN_MATO_AL_REY,
  CAMPO_FASE_POR_ESPIA,
  "spyFinalStage",
]);

/**
 * El schema de los datos adicionales: sólo exige lo que pide el bando ganador
 * (`camposDatosAdicionales`). `espias`: los nombres de los jugadores marcados de
 * espía; con dos, se añaden las propiedades de cada uno.
 */
export function esquemaDatosAdicionales(
  requeridos: string[],
  espias: readonly string[] = [],
  rebeldes: readonly string[] = [],
  fases: readonly string[] = [],
  /** 2026: los espías vivos (sin "Rebels dead when X died"). */
  espiasVivos: readonly string[] = [],
  /** Los máximos de la mesa: con ellos, los recuentos son desplegables. */
  maximos?: MaximosRonda
) {
  const conEspias =
    espias.length === 2
      ? {
          ...PROPIEDADES_DATOS_ADICIONALES,
          ...propiedadesPorEspia(espias, requeridos, fases, espiasVivos),
        }
      : PROPIEDADES_DATOS_ADICIONALES;
  // "How far did the spy get?" (2026, gana el Rey): las fases de la mesa.
  const base = requeridos.includes("spyFinalStage")
    ? {
        ...conEspias,
        spyFinalStage: { type: "string", title: "How far did the spy get?", oneOf: opcionesFase(fases) },
      }
    : conEspias;
  // "Who killed the King?" (2011, victoria rebelde): los rebeldes marcados.
  const properties = requeridos.includes(CAMPO_QUIEN_MATO_AL_REY)
    ? {
        ...base,
        [CAMPO_QUIEN_MATO_AL_REY]: {
          type: "string",
          title: "Who killed the King?",
          oneOf: [
            ...rebeldes.map((nombre) => ({ const: nombre, title: nombre })),
            { const: SIN_ASESINO, title: "None (not a rebel)" },
          ],
        },
      }
    : base;
  return {
    type: "object",
    properties: maximos ? conDesplegables(properties, maximos) : properties,
    required: requeridos,
  };
}

/** Las opciones de un recuento: de 0 a `max`. */
export const opcionesRecuento = (max: number) =>
  Array.from({ length: Math.max(0, max) + 1 }, (_, n) => ({ const: n, title: String(n) }));

/**
 * Las propiedades con cada recuento (de la mesa y de cada espía) convertido en
 * desplegable de 0 a su máximo (`maximoRecuento`): sin teclado en el móvil y
 * sin números imposibles (decisión del cliente).
 */
function conDesplegables<P extends Record<string, unknown>>(properties: P, m: MaximosRonda): P {
  const salida: Record<string, unknown> = { ...properties };
  for (const [campo, prop] of Object.entries(properties)) {
    const max = maximoRecuento(campo, m);
    if (max === undefined) continue;
    const p = prop as { type?: string; properties?: Record<string, object> };
    salida[campo] =
      p.type === "object" && p.properties
        ? {
            ...p,
            properties: Object.fromEntries(
              Object.entries(p.properties).map(([k, v]) => [k, { ...v, oneOf: opcionesRecuento(max) }])
            ),
          }
        : { ...p, oneOf: opcionesRecuento(max) };
  }
  return salida as P;
}

/**
 * El uischema de los datos adicionales: sólo se ven los que pide el bando
 * ganador. El trío y los rebeldes matados de cada espía, un control por espía.
 */
export function uiEsquemaDatosAdicionales(
  requeridos: string[],
  espias: readonly string[] = [],
  /** 2026: cuándo la casilla de los últimos cuatro se bloquea (marcada). */
  ultimosCuatro: UltimosCuatroImplicito = undefined,
  /**
   * 2026: los espías vivos. Su "Rebels dead when X died" no se enseña: con el
   * espía vivo cuentan los rebeldes muertos del final, que ya da Alive?.
   */
  espiasVivos: readonly string[] = [],
  /**
   * Los máximos de la mesa: los recuentos son desplegables y, con máximo 0,
   * no se enseñan (valen 0; decisión del cliente).
   */
  maximos?: MaximosRonda
) {
  const visible = (campo: string) => !maximos || maximoRecuento(campo, maximos) !== 0;
  const desplegable = (campo: string) =>
    CAMPOS_DESPLEGABLE.has(campo) || (maximos !== undefined && maximoRecuento(campo, maximos) !== undefined);
  // La casilla de los últimos cuatro, bloqueada mientras la fase o el trío la
  // impliquen (`datosConUltimosCuatro` la marca): la de la mesa y la de cada espía.
  const regla = (campo: string, clave?: string) => {
    if (campo === "spyLastFourLoyalDead") {
      return reglaUltimosCuatro(ultimosCuatro, "#/properties/spyFinalStage", "#/properties/spyFinalTrio");
    }
    if (campo === CAMPO_CUATRO_POR_ESPIA && clave !== undefined) {
      return reglaUltimosCuatro(
        ultimosCuatro,
        `#/properties/${CAMPO_FASE_POR_ESPIA}/properties/${clave}`,
        `#/properties/${CAMPO_TRIO_POR_ESPIA}/properties/${clave}`
      );
    }
    return {};
  };
  return {
    type: "VerticalLayout",
    elements: [
      {
        type: "Label",
        text: "Additional data",
      },
      ...requeridos.filter(visible).flatMap((requiredField) =>
        CAMPOS_CON_CONTROL_POR_ESPIA.has(requiredField)
          ? espias
              .filter((nombre) => !(requiredField === CAMPO_REBELDES_POR_ESPIA && espiasVivos.includes(nombre)))
              .map((nombre) => ({
              type: "Control",
              scope: `#/properties/${requiredField}/properties/${claveEspia(nombre)}`,
              ...(desplegable(requiredField) ? { options: { autocomplete: false } } : {}),
              ...regla(requiredField, claveEspia(nombre)),
            }))
          : [
              {
                type: "Control",
                scope: `#/properties/${requiredField}`,
                // Un desplegable y no un autocompletar (el espía del duelo,
                // quién mató al Rey, la fase del espía).
                ...(desplegable(requiredField)
                  ? { options: { autocomplete: false } }
                  : {}),
                ...regla(requiredField),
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
