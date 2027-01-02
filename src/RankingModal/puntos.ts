import {
  FASE_DUELO,
  FASE_TRIO_REBELDE,
  SIN_FASE,
  type DatosJugadorPuntos,
  type PointsData,
  type RoleConfig,
} from "./config";
import type { ReglasSistema } from "./sistemas";

/**
 * El cálculo de puntos y la validación del modal de ronda, fuera del
 * componente para poder probarlos. Las fórmulas son las del sistema de
 * puntuación del torneo (`reglas`, ver ./sistemas.ts): las de 2024 están en
 * ./config.ts y las de 2021 en ./config2021.ts.
 *
 * Los roles van con los nombres del formulario (King, Loyalist, Rebel, Spy) y
 * el ganador es un bando (King, Rebel, Spy). Lo que se guarda es el rol
 * abreviado de la base de datos: R, L, V y A.
 */

/** Lo que el formulario sabe de cada jugador. */
export interface JugadorRonda {
  rol: string | null | undefined;
  vivo: boolean;
  /**
   * El nombre, para los datos de cada espía cuando hay dos (van por nombre y
   * no por asiento: Randomize reordena las columnas de las rondas apuntadas).
   */
  nombre?: string;
  /**
   * Los enemigos que mató (campo "Kills" del formulario). Sólo en los sistemas
   * con `killsPorJugador` (2011); sin él no se pregunta y cuenta 0.
   */
  kills?: number;
}

/** Los "datos adicionales" del formulario. */
export interface DatosAdicionales {
  loyalDeathOnLastRebelDeath: number;
  spyRebelKilled: number;
  spyFinalDuel: boolean;
  spyFinalTrio: boolean;
  /**
   * Con dos espías y victoria del espía: si el espía muerto llegó al trío
   * final (rey + espía + espía).
   */
  spyDeadFinalTrio: boolean;
  /*
   * Con dos espías y victoria del Rey o de los rebeldes, los bonus de cada
   * espía (sustituyen a `spyFinalDuel`, `spyFinalTrio` y `spyRebelKilled`, que
   * son de la mesa). Por nombre del espía. Opcionales porque sólo existen con
   * dos espías marcados: los completa `datosConEspias` (./formularioRonda.ts).
   */
  /** El nombre del espía que llegó al duelo final, o `SIN_ESPIA`. Sólo cabe uno. */
  espiaDueloFinal?: string | null;
  /**
   * Si cada espía llegó al trío final: uno (rey + espía + rebelde) o los dos
   * (rey + espía + espía). Por `claveEspia`.
   */
  trioFinalPorEspia?: Record<string, boolean>;
  /** Los rebeldes que mató cada espía. Por `claveEspia`. */
  rebeldesMatadosPorEspia?: Record<string, number>;
  /*
   * Sistema 2026 (./config2026.ts), uno para la mesa: ver `PointsData`.
   * Opcionales: los demás sistemas no los preguntan.
   */
  firstRoundWin?: boolean;
  spyFinalStage?: string | null;
  loyalDeathOnSpyDeath?: number;
  rebelDeathOnSpyDeath?: number;
  spyLastFourLoyalDead?: boolean;
  /*
   * 2026 con dos espías y victoria del Rey o de los rebeldes: los de arriba,
   * por espía (`claveEspia`). Sustituyen a los de la mesa (`POR_ESPIA`).
   */
  /** La fase a la que llegó cada espía, o `SIN_FASE`. */
  faseFinalPorEspia?: Record<string, string>;
  /** Los leales muertos cuando murió cada espía. */
  lealesMuertosPorEspia?: Record<string, number>;
  /** Los rebeldes muertos cuando murió cada espía (ignorado si vive). */
  rebeldesMuertosPorEspia?: Record<string, number>;
  /** Si cada espía llegó a los últimos cuatro con algún leal muerto. */
  ultimosCuatroPorEspia?: Record<string, boolean>;
  /**
   * En los sistemas con kills por jugador (2011) y victoria rebelde: el nombre
   * del rebelde que mató al Rey (+2), o `SIN_ASESINO`. Opcional: sólo existe
   * en esos sistemas.
   */
  quienMatoAlRey?: string | null;
}

/** Lo que se apunta de cada jugador al enviar la ronda. */
export interface PuntuacionJugador {
  /** R, L, V o A; "?" si el rol no se reconoce (la validación lo impide). */
  rol: string;
  puntos: number;
  ganador: boolean;
}

const ABREVIATURA: Record<string, string> = {
  King: "R",
  Loyalist: "L",
  Rebel: "V",
  Spy: "A",
};

/** El rol del formulario a partir del que guarda la base de datos. */
export const ROL_DE_ABREVIATURA: Record<string, string> = {
  R: "King",
  L: "Loyalist",
  V: "Rebel",
  A: "Spy",
};

/**
 * Los puntos del espía muerto cuando gana el otro espía (`espiaNoGanador` del
 * sistema). 0 en las mesas sin fila.
 */
export function puntosEspiaNoGanador(
  reglas: ReglasSistema,
  numJugadores: number,
  trio: boolean
): number {
  const fila = reglas.espiaNoGanador[numJugadores];
  if (!fila) return 0;
  return fila.base + (trio ? fila.trio : 0);
}

/** La pregunta extra de las mesas con dos espías y victoria del espía. */
export const CAMPO_TRIO_ESPIA_MUERTO = "spyDeadFinalTrio";

/*
 * Las preguntas por espía de las mesas con dos espías y victoria del Rey o de
 * los rebeldes, y el campo de la mesa (config.ts) al que sustituye cada una.
 */
export const CAMPO_DUELO_POR_ESPIA = "espiaDueloFinal";
export const CAMPO_TRIO_POR_ESPIA = "trioFinalPorEspia";
export const CAMPO_MATADOS_POR_ESPIA = "rebeldesMatadosPorEspia";
// 2026.
export const CAMPO_FASE_POR_ESPIA = "faseFinalPorEspia";
export const CAMPO_LEALES_POR_ESPIA = "lealesMuertosPorEspia";
export const CAMPO_REBELDES_POR_ESPIA = "rebeldesMuertosPorEspia";
export const CAMPO_CUATRO_POR_ESPIA = "ultimosCuatroPorEspia";
const POR_ESPIA: Readonly<Record<string, string>> = {
  spyFinalDuel: CAMPO_DUELO_POR_ESPIA,
  spyFinalTrio: CAMPO_TRIO_POR_ESPIA,
  spyRebelKilled: CAMPO_MATADOS_POR_ESPIA,
  spyFinalStage: CAMPO_FASE_POR_ESPIA,
  loyalDeathOnSpyDeath: CAMPO_LEALES_POR_ESPIA,
  rebelDeathOnSpyDeath: CAMPO_REBELDES_POR_ESPIA,
  spyLastFourLoyalDead: CAMPO_CUATRO_POR_ESPIA,
};

const SIN_FASES: readonly string[] = [];

/**
 * Las opciones de "How far did the spy get?" de la mesa y el bando ganador
 * (sin `SIN_FASE`), o una lista vacía si no se pregunta. Siempre el mismo
 * array para la misma tabla: el modal memoriza el schema por él.
 */
export function fasesEspiaDeRonda(
  reglas: ReglasSistema,
  numJugadores: number,
  ganador: string | null | undefined
): readonly string[] {
  return configDeRonda(reglas, numJugadores, ganador)?.fasesEspia ?? SIN_FASES;
}

/**
 * "Ningún espía llegó al duelo final". No vacío a propósito: index.css oculta
 * las opciones de valor "" de los desplegables de MUI.
 */
export const SIN_ESPIA = "None";

/**
 * "Who killed the King?" (sistemas con kills por jugador, victoria rebelde):
 * el campo, y el valor de "no fue un rebelde". No vacío, por lo mismo que
 * `SIN_ESPIA`.
 */
export const CAMPO_QUIEN_MATO_AL_REY = "quienMatoAlRey";
export const SIN_ASESINO = "None";

/** Los nombres de los jugadores marcados de rebelde, en orden de asiento. */
export function nombresRebeldes(jugadores: readonly JugadorRonda[]): string[] {
  return jugadores.filter((j) => j.rol === "Rebel").map((j) => j.nombre ?? "");
}

/*
 * Una lista derivada por cada lista base de las tablas (cada sistema tiene
 * las suyas), siempre la misma: el modal memoriza el schema por identidad del
 * array, y una lista nueva en cada render lo rehace en cada pulsación.
 */
const conTrioEspiaMuerto = new WeakMap<readonly string[], string[]>();
const conDatosPorEspia = new WeakMap<readonly string[], string[]>();
const conEspiaVivo = new WeakMap<readonly string[], string[]>();

/** Exactamente dos jugadores marcados de espía: entonces hay datos por espía. */
export function hayDosEspias(jugadores: readonly JugadorRonda[]): boolean {
  return contar(jugadores, ["Spy"]) === 2;
}

/**
 * Las preguntas de "Additional data" que tocan: las que pide el bando ganador
 * en la tabla del sistema y, con dos espías marcados, las suyas: si gana el
 * espía, la del trío final del espía muerto (si el sistema le da puntos por
 * él, `espiaNoGanador`); si gana el Rey o los rebeldes, las de cada espía en
 * lugar de las de la mesa. Sin cambios devuelve el array de la tabla tal cual.
 */
export function camposDatosAdicionales(
  reglas: ReglasSistema,
  jugadores: readonly JugadorRonda[],
  ganador: string | null | undefined,
  sinCampos: string[] = []
): string[] {
  const base = configDeRonda(reglas, jugadores.length, ganador)?.required ?? sinCampos;
  if (!hayDosEspias(jugadores)) {
    // 2026: con el espía vivo cuentan los rebeldes muertos del final (ya se
    // saben por Alive?), así que no se pregunta. Con dos espías, el control
    // del vivo se oculta en el formulario (uiEsquemaDatosAdicionales).
    const espiaVivo = jugadores.some((j) => j.rol === "Spy" && j.vivo);
    if (!espiaVivo || !base.includes("rebelDeathOnSpyDeath")) return base;
    let sinMuertos = conEspiaVivo.get(base);
    if (!sinMuertos) {
      sinMuertos = base.filter((campo) => campo !== "rebelDeathOnSpyDeath");
      conEspiaVivo.set(base, sinMuertos);
    }
    return sinMuertos;
  }
  if (ganador === "Spy" && !reglas.espiaNoGanador[jugadores.length]) return base;
  const cache = ganador === "Spy" ? conTrioEspiaMuerto : conDatosPorEspia;
  let derivada = cache.get(base);
  if (!derivada) {
    derivada =
      ganador === "Spy"
        ? [...base, CAMPO_TRIO_ESPIA_MUERTO]
        : base.map((campo) => POR_ESPIA[campo] ?? campo);
    cache.set(base, derivada);
  }
  return derivada;
}

/**
 * Cuándo "Spy reached the last four players with a loyalist already dead?" se
 * marca sola y no se puede desmarcar (`RoleConfig.ultimosCuatroImplicito`), o
 * undefined si nunca (otros sistemas, mesas de 5 y 6, victoria del espía).
 * El mismo objeto para la misma tabla: el modal memoriza el uischema por él.
 */
export function ultimosCuatroImplicitoDeRonda(
  reglas: ReglasSistema,
  numJugadores: number,
  ganador: string | null | undefined
): RoleConfig["ultimosCuatroImplicito"] {
  return configDeRonda(reglas, numJugadores, ganador)?.ultimosCuatroImplicito;
}

/** Los nombres de los jugadores marcados de espía, en orden de asiento. */
export function nombresEspias(jugadores: readonly JugadorRonda[]): string[] {
  return jugadores.filter((j) => j.rol === "Spy").map((j) => j.nombre ?? "");
}

/**
 * La clave de un espía en `trioFinalPorEspia` y `rebeldesMatadosPorEspia`: su
 * nombre con lo que no sea letra o número escapado. Son campos de JsonForms, y
 * JsonForms separa las rutas de datos por "." y el scope por "/": un nombre
 * con un punto ("Dr. X") rompería el campo de ese espía.
 */
export function claveEspia(nombre: string): string {
  return nombre.replace(/[^\p{L}\p{N}]/gu, (c) => `_${c.codePointAt(0)?.toString(16)}_`);
}

/** Un recuento del formulario: lo que no sea un entero cuenta como 0. */
const entero = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) ? v : 0);

/**
 * Hasta cuánto puede valer cada recuento del formulario, según los roles y
 * Alive? marcados: los leales muertos (sin el Rey: cuando se pregunta, vivía o
 * no cuenta), los rebeldes muertos y los espías muertos. De aquí salen las
 * opciones de los desplegables (formularioRonda.ts) y los topes de
 * `validarRonda`: si divergieran, un valor del desplegable no dejaría enviar.
 */
export interface MaximosRonda {
  leales: number;
  rebeldes: number;
  espias: number;
}

export function maximosRonda(jugadores: readonly JugadorRonda[]): MaximosRonda {
  return {
    leales: contar(jugadores, ["Loyalist"], false),
    rebeldes: contar(jugadores, ["Rebel"], false),
    espias: contar(jugadores, ["Spy"], false),
  };
}

/** Los recuentos de los datos adicionales y qué muertos cuentan (de la mesa o por espía). */
const RECUENTOS: Readonly<Record<string, "leales" | "rebeldes">> = {
  loyalDeathOnLastRebelDeath: "leales",
  spyRebelKilled: "rebeldes",
  loyalDeathOnSpyDeath: "leales",
  rebelDeathOnSpyDeath: "rebeldes",
  [CAMPO_MATADOS_POR_ESPIA]: "rebeldes",
  [CAMPO_LEALES_POR_ESPIA]: "leales",
  [CAMPO_REBELDES_POR_ESPIA]: "rebeldes",
};

/** Los campos que son recuentos por espía (objeto por `claveEspia`). */
const RECUENTOS_POR_ESPIA = new Set([CAMPO_MATADOS_POR_ESPIA, CAMPO_LEALES_POR_ESPIA, CAMPO_REBELDES_POR_ESPIA]);

/** El máximo de un recuento de los datos adicionales, o undefined si `campo` no lo es. */
export function maximoRecuento(campo: string, m: MaximosRonda): number | undefined {
  const tipo = RECUENTOS[campo];
  return tipo === undefined ? undefined : m[tipo];
}

/**
 * Las kills que puede tener un jugador (2011) según su rol: el bando del Rey
 * mata rebeldes y espías; un rebelde, leales (el Rey va con "Who killed the
 * King?") y espías; el espía no cobra kills. La suma de un bando se sigue
 * comprobando al enviar (`erroresKills`).
 */
export function maximoKills(rol: string | null | undefined, m: MaximosRonda): number {
  if (rol === "King" || rol === "Loyalist") return m.rebeldes + m.espias;
  if (rol === "Rebel") return m.leales + m.espias;
  return 0;
}

/**
 * Los datos adicionales con cada recuento bajado a su máximo (de la mesa y de
 * cada espía): al revivir a alguien o cambiar un rol, un valor elegido puede
 * dejar de ser una opción del desplegable. Los mismos datos si no cambia nada
 * (el modal lo aplica en un efecto).
 */
export function datosAcotados<T extends DatosAdicionales>(datos: T, m: MaximosRonda): T {
  let siguiente: T = datos;
  const registro = datos as unknown as Record<string, unknown>;
  for (const campo of Object.keys(RECUENTOS)) {
    const max = maximoRecuento(campo, m)!;
    const valor = registro[campo];
    if (RECUENTOS_POR_ESPIA.has(campo)) {
      if (typeof valor !== "object" || valor === null) continue;
      const porEspia = valor as Record<string, unknown>;
      if (!Object.values(porEspia).some((v) => typeof v === "number" && v > max)) continue;
      const recortado = Object.fromEntries(
        Object.entries(porEspia).map(([k, v]) => [k, typeof v === "number" && v > max ? max : v])
      );
      siguiente = { ...siguiente, [campo]: recortado };
    } else if (typeof valor === "number" && valor > max) {
      siguiente = { ...siguiente, [campo]: max };
    }
  }
  return siguiente;
}

/**
 * Las fórmulas del bando ganador. Sin ganador marcado se usa la del espía,
 * como hacía el formulario. undefined fuera de 5 a 10 jugadores.
 */
export function configDeRonda(
  reglas: ReglasSistema,
  numJugadores: number,
  ganador: string | null | undefined
): RoleConfig | undefined {
  const tabla = reglas.tabla[numJugadores];
  if (!tabla) return undefined;
  if (ganador === "King") return tabla.king;
  if (ganador === "Rebel") return tabla.rebel;
  return tabla.spy;
}

function contar(jugadores: readonly JugadorRonda[], roles: string[], vivo?: boolean): number {
  return jugadores.filter(
    (j) => j.rol != null && roles.includes(j.rol) && (vivo === undefined || j.vivo === vivo)
  ).length;
}

/**
 * Los recuentos de la mesa más los datos adicionales. Ojo: `loyalist`,
 * `loyalistAlive` y `loyalistDeath` cuentan también al Rey (es como lo usan
 * las fórmulas de ./config.ts).
 */
export function datosPuntos(
  jugadores: readonly JugadorRonda[],
  adicionales: DatosAdicionales
): PointsData {
  return {
    king: contar(jugadores, ["King"]),
    kingAlive: contar(jugadores, ["King"], true),
    loyalist: contar(jugadores, ["King", "Loyalist"]),
    loyalistAlive: contar(jugadores, ["King", "Loyalist"], true),
    loyalistDeath: contar(jugadores, ["King", "Loyalist"], false),
    rebel: contar(jugadores, ["Rebel"]),
    rebelAlive: contar(jugadores, ["Rebel"], true),
    rebelDeath: contar(jugadores, ["Rebel"], false),
    spy: contar(jugadores, ["Spy"]),
    spyAlive: contar(jugadores, ["Spy"], true),
    spyDeath: contar(jugadores, ["Spy"], false),
    ...adicionales,
  };
}

/**
 * Las kills de los sistemas que las preguntan (2011): no negativas, y no más
 * de las muertes que pudo causar cada bando. Las del espía no cuentan (no
 * cobra kills y su campo no se ve).
 *
 * El bando del Rey mata rebeldes y espías; los rebeldes, leales y espías (el
 * Rey va aparte, con "Who killed the King?"). Los mismos topes usa el
 * análisis de las partidas guardadas (BD\migration\analisis_2011).
 */
function erroresKills(jugadores: readonly JugadorRonda[], d: PointsData): string[] {
  const conKills = jugadores.filter((j) => j.rol !== "Spy");
  if (conKills.some((j) => entero(j.kills) < 0)) return ["Kills can't be negative"];
  const suma = (roles: string[]) =>
    conKills.filter((j) => j.rol != null && roles.includes(j.rol)).reduce((a, j) => a + entero(j.kills), 0);
  const ladoRey = suma(["King", "Loyalist"]);
  const rebeldes = suma(["Rebel"]);
  const lealesMuertos = contar(jugadores, ["Loyalist"], false);
  const errores: string[] = [];
  if (ladoRey > d.rebelDeath + d.spyDeath) {
    errores.push(
      `The King and loyalists have ${ladoRey} kills, more than the dead rebels and spies (${d.rebelDeath + d.spyDeath})`
    );
  }
  if (rebeldes > lealesMuertos + d.spyDeath) {
    errores.push(
      `The rebels have ${rebeldes} kills, more than the dead loyalists and spies (${lealesMuertos + d.spyDeath}, the King doesn't count)`
    );
  }
  const muertos = d.rebelDeath + d.spyDeath + lealesMuertos;
  if (errores.length === 0 && ladoRey + rebeldes > muertos) {
    errores.push(`There are ${ladoRey + rebeldes} kills and only ${muertos} dead players (the King doesn't count)`);
  }
  return errores;
}

/**
 * Los datos del espía del sistema 2026, de la mesa o de cada espía, sólo los
 * que se preguntan (`pide`):
 *
 * - Los leales muertos cuando murió el espía: entre 0 y los leales muertos (sin
 *   el Rey: si gana, vive). Con el duelo o el trío Rey + espía + rebelde,
 *   todos: cuando murió, los leales ya habían caído.
 * - Los rebeldes muertos cuando murió: entre 0 y los rebeldes muertos. De un
 *   espía vivo no se miran (cuentan los del final).
 * - Los últimos cuatro con un leal muerto: hace falta algún leal muerto.
 * - La fase: una de las de la mesa; el duelo, sin leales vivos; y con dos
 *   espías, sólo uno puede haber llegado a una (las fases son de tres o dos
 *   jugadores con el Rey: no caben los dos espías).
 */
function errores2026(
  reglas: ReglasSistema,
  jugadores: readonly JugadorRonda[],
  ganador: string | null | undefined,
  a: DatosAdicionales,
  pide: readonly string[],
  d: PointsData
): string[] {
  const errores: string[] = [];
  const maximos = maximosRonda(jugadores);
  const lealesMuertos = maximos.leales;
  const leales = contar(jugadores, ["Loyalist"]);
  const fases = fasesEspiaDeRonda(reglas, jugadores.length, ganador);
  const espias = jugadores.filter((j) => j.rol === "Spy");
  const porEspia = (campo: string) => pide.includes(POR_ESPIA[campo]);
  /** Los datos de un espía ("the spy" con uno, su nombre con dos); undefined: no se pregunta. */
  const comprobar = (
    quien: string,
    vivo: boolean,
    valores: { fase?: string; leales?: number; rebeldes?: number; cuatro?: boolean }
  ) => {
    const { fase, leales: lealesAlMorir, rebeldes, cuatro } = valores;
    if (lealesAlMorir !== undefined) {
      if (lealesAlMorir < 0) {
        errores.push(`Loyalists dead when ${quien} died can't be negative`);
      } else if (lealesAlMorir > lealesMuertos) {
        errores.push(
          `Loyalists dead when ${quien} died can't be more than the dead loyalists (${lealesMuertos}, the King doesn't count)`
        );
      } else if (
        (fase === FASE_DUELO || fase === FASE_TRIO_REBELDE) &&
        lealesAlMorir !== leales
      ) {
        errores.push(
          `If ${quien} reached the final duel or the trio king + spy + rebel, all the loyalists (${leales}) were dead when ${quien} died`
        );
      }
    }
    if (rebeldes !== undefined && !vivo) {
      if (rebeldes < 0) {
        errores.push(`Rebels dead when ${quien} died can't be negative`);
      } else if (rebeldes > maximos.rebeldes) {
        errores.push(`Rebels dead when ${quien} died can't be more than the dead rebels (${d.rebelDeath})`);
      }
    }
    if (cuatro && lealesMuertos === 0) {
      errores.push(`No loyalist is dead, so ${quien} can't have reached the last four with a loyalist dead`);
    }
    if (fase !== undefined && fase !== SIN_FASE) {
      if (!fases.includes(fase)) {
        errores.push(`That final stage of ${quien} doesn't exist with ${jugadores.length} players`);
      } else if (fase === FASE_DUELO && d.loyalistAlive - d.kingAlive > 0) {
        errores.push(`If ${quien} reached the final duel, no loyalist can be alive`);
      }
    }
  };

  if (pide.some((c) => c === "spyFinalStage" || c === "loyalDeathOnSpyDeath" || c === "rebelDeathOnSpyDeath" || c === "spyLastFourLoyalDead")) {
    comprobar("the spy", espias.some((j) => j.vivo), {
      ...(pide.includes("spyFinalStage") ? { fase: a.spyFinalStage ?? SIN_FASE } : {}),
      ...(pide.includes("loyalDeathOnSpyDeath") ? { leales: entero(a.loyalDeathOnSpyDeath) } : {}),
      ...(pide.includes("rebelDeathOnSpyDeath") ? { rebeldes: entero(a.rebelDeathOnSpyDeath) } : {}),
      ...(pide.includes("spyLastFourLoyalDead") ? { cuatro: a.spyLastFourLoyalDead === true } : {}),
    });
  }
  if (["spyFinalStage", "loyalDeathOnSpyDeath", "rebelDeathOnSpyDeath", "spyLastFourLoyalDead"].some(porEspia)) {
    let conFase = 0;
    for (const espia of espias) {
      const nombre = espia.nombre ?? "";
      const clave = claveEspia(nombre);
      const fase = porEspia("spyFinalStage") ? (a.faseFinalPorEspia?.[clave] ?? SIN_FASE) : undefined;
      if (fase !== undefined && fase !== SIN_FASE) conFase += 1;
      comprobar(nombre, espia.vivo, {
        ...(fase !== undefined ? { fase } : {}),
        ...(porEspia("loyalDeathOnSpyDeath") ? { leales: entero(a.lealesMuertosPorEspia?.[clave]) } : {}),
        ...(porEspia("rebelDeathOnSpyDeath") ? { rebeldes: entero(a.rebeldesMuertosPorEspia?.[clave]) } : {}),
        ...(porEspia("spyLastFourLoyalDead") ? { cuatro: a.ultimosCuatroPorEspia?.[clave] === true } : {}),
      });
    }
    if (conFase > 1) errores.push("Only one spy can reach the final duel or a final trio");
  }
  return errores;
}

/** Los errores que impiden enviar la ronda. Vacío: se puede enviar. */
export function validarRonda(
  reglas: ReglasSistema,
  jugadores: readonly JugadorRonda[],
  ganador: string | null | undefined,
  adicionales: DatosAdicionales
): string[] {
  const tabla = reglas.tabla[jugadores.length];
  if (!tabla) return [];
  const d = datosPuntos(jugadores, adicionales);
  const errors: string[] = [];
  if (d.king === 0) errors.push("King must be selected");
  if (d.spy === 0) errors.push("Spy must be selected");
  if (d.rebel === 0) errors.push("Rebel must be selected");
  // Sin "Loyalist must be selected": `loyalist` incluye al Rey, así que sólo
  // era 0 sin Rey (ya lo dice "King must be selected"), y la falta de leales
  // la cubre "Loyalist must be between..." de más abajo.
  if (d.king > 1) errors.push("Only one king allowed");

  // Los datos adicionales sólo se comprueban si se preguntan (los pide el
  // bando ganador, o son los de cada espía con dos espías): si no, ni se ven
  // ni entran en los puntos, y un valor que quedó en el formulario de antes no
  // debe impedir enviar.
  const pide = camposDatosAdicionales(reglas, jugadores, ganador);
  // Los mismos topes que las opciones de los desplegables.
  const maximos = maximosRonda(jugadores);
  const espias = nombresEspias(jugadores);
  if (pide.includes(CAMPO_DUELO_POR_ESPIA)) {
    const elegido = adicionales.espiaDueloFinal ?? SIN_ESPIA;
    if (elegido !== SIN_ESPIA && !espias.includes(elegido)) {
      errors.push("The spy who reached the final duel must be one of the two spies");
    }
  }
  if (pide.includes(CAMPO_MATADOS_POR_ESPIA)) {
    const matados = espias.map((n) =>
      entero(adicionales.rebeldesMatadosPorEspia?.[claveEspia(n)])
    );
    if (matados.some((m) => m < 0)) {
      errors.push("Rebels killed by a spy can't be negative");
    } else if (matados.reduce((a, b) => a + b, 0) > maximos.rebeldes) {
      errors.push("The spies killed more rebels than rebels dead");
    }
  }
  if (pide.includes("spyRebelKilled")) {
    if (d.spyRebelKilled < 0) {
      errors.push("Rebels killed by the spy can't be negative");
    } else if (d.spyRebelKilled > maximos.rebeldes) {
      errors.push("Spy killed more rebels than rebels dead");
    }
  }
  if (pide.includes("loyalDeathOnLastRebelDeath")) {
    // Sin el Rey: cuando murió el último rebelde el Rey seguía vivo (si no,
    // habrían ganado los rebeldes). Contarlo dejaría apuntar un leal de más,
    // y cada uno vale entre 5 y 9 puntos para cada rebelde.
    const lealesMuertos = maximos.leales;
    if (d.loyalDeathOnLastRebelDeath < 0) {
      errors.push("Loyalists dead when the last rebel died can't be negative");
    } else if (d.loyalDeathOnLastRebelDeath > lealesMuertos) {
      errors.push(
        `Loyalists dead when the last rebel died can't be more than the dead loyalists (${lealesMuertos}, the King doesn't count)`
      );
    }
  }
  errors.push(...errores2026(reglas, jugadores, ganador, adicionales, pide, d));
  if (reglas.killsPorJugador) {
    errors.push(...erroresKills(jugadores, d));
    // El duelo final es el Rey contra el espía solos: no queda ningún leal.
    // En 2011 importa porque el Rey cobra por leales vivos.
    const duelo = pide.includes(CAMPO_DUELO_POR_ESPIA)
      ? (adicionales.espiaDueloFinal ?? SIN_ESPIA) !== SIN_ESPIA
      : pide.includes("spyFinalDuel") && adicionales.spyFinalDuel;
    if (ganador === "King" && duelo && d.loyalistAlive - d.kingAlive > 0) {
      errors.push("If the spy reached the final duel, no loyalist can be alive");
    }
  }
  if (pide.includes(CAMPO_QUIEN_MATO_AL_REY)) {
    const asesino = adicionales.quienMatoAlRey ?? SIN_ASESINO;
    if (asesino !== SIN_ASESINO && !nombresRebeldes(jugadores).includes(asesino)) {
      errors.push("The player who killed the King must be one of the rebels");
    }
  }
  if (d.rebel < tabla.minRebel || d.rebel > tabla.maxRebel) {
    errors.push(`Rebel must be between ${tabla.minRebel} and ${tabla.maxRebel}`);
  }
  // `loyalist` incluye al Rey.
  if (d.loyalist < tabla.minLoyal + 1 || d.loyalist > tabla.maxLoyal + 1) {
    errors.push(`Loyalist must be between ${tabla.minLoyal} and ${tabla.maxLoyal}`);
  }
  if (d.spy < tabla.minSpy || d.spy > tabla.maxSpy) {
    errors.push(`Spy must be between ${tabla.minSpy} and ${tabla.maxSpy}`);
  }
  if (d.loyalistAlive === 0 && d.rebelAlive === 0 && d.spyAlive === 0) {
    errors.push("At least one player must be alive");
  }
  if (ganador === "King") {
    if (d.kingAlive === 0) errors.push("If King is the winner, he must be alive");
    if (d.rebelAlive > 0 || d.spyAlive > 0) {
      errors.push("If King is the winner, no rebel or spy must be alive");
    }
  }
  if (ganador === "Rebel" && d.kingAlive > 0) {
    errors.push("If Rebel is the winner, no king must be alive");
  }
  // El Rey muerto y un espía como único vivo es victoria del espía: la misma
  // regla con la que datosFinalesDesdeMesa (../Ranking/mesaRonda.ts) deduce
  // el ganador de la mesa. `loyalistAlive` incluye al Rey.
  if (
    ganador === "Rebel" &&
    d.kingAlive === 0 &&
    d.spyAlive === 1 &&
    d.rebelAlive === 0 &&
    d.loyalistAlive === 0
  ) {
    errors.push("If the spy is the only one alive, the Spy is the winner");
  }
  if (ganador === "Spy") {
    // Con dos espías gana sólo el que queda vivo (ver puntuarRonda).
    if (d.spyAlive !== 1) {
      errors.push("If Spy is the winner, exactly one spy must be alive");
    }
    if (d.kingAlive > 0 || d.rebelAlive > 0 || d.loyalistAlive > 0) {
      errors.push("If Spy is the winner, no king, rebel or loyalist must be alive");
    }
  }
  return errors;
}

/**
 * Los puntos de cada jugador, en el mismo orden que `jugadores`. Se llama
 * después de `validarRonda`: con una ronda inválida el resultado no significa
 * nada. El Leal cobra lo mismo que el Rey (la tabla es "Rey/Leal"), salvo
 * que el sistema le dé fórmula propia (`loyalist`, 2011).
 *
 * Victoria del espía con dos espías: gana el vivo (la validación exige que
 * quede exactamente uno) y el muerto cobra `puntosEspiaNoGanador`.
 */
export function puntuarRonda(
  reglas: ReglasSistema,
  jugadores: readonly JugadorRonda[],
  ganador: string | null | undefined,
  adicionales: DatosAdicionales
): PuntuacionJugador[] {
  const config = configDeRonda(reglas, jugadores.length, ganador);
  const d = datosPuntos(jugadores, adicionales);
  // Con dos espías y victoria del Rey o rebelde, cada espía con SUS bonus.
  const bonusPorEspia = ganador !== "Spy" && hayDosEspias(jugadores);
  // Lo que se resta a cada ganador; 0 sin la casilla o en otros sistemas.
  const primeraRonda = adicionales.firstRoundWin === true ? (reglas.proteccionPrimeraRonda ?? 0) : 0;
  return jugadores.map(({ rol, vivo, nombre, kills }) => {
    const abreviatura = (rol && ABREVIATURA[rol]) ?? "?";
    if (ganador === "Spy" && rol === "Spy" && !vivo) {
      return {
        rol: abreviatura,
        puntos: puntosEspiaNoGanador(reglas, jugadores.length, adicionales.spyDeadFinalTrio),
        ganador: false,
      };
    }
    // Lo del propio jugador: sólo lo miran las fórmulas de 2011.
    const jugador: DatosJugadorPuntos = {
      vivo,
      kills: reglas.killsPorJugador ? Math.max(0, entero(kills)) : 0,
      matoAlRey:
        reglas.killsPorJugador === true &&
        nombre !== undefined &&
        (adicionales.quienMatoAlRey ?? SIN_ASESINO) === nombre,
    };
    let puntos = 0;
    if (config) {
      if (rol === "King") puntos = config.king.points(d, jugador);
      else if (rol === "Loyalist") puntos = (config.loyalist ?? config.king).points(d, jugador);
      else if (rol === "Rebel") puntos = config.rebel.points(d, jugador);
      else if (rol === "Spy" && bonusPorEspia) {
        const clave = claveEspia(nombre ?? "");
        puntos = config.spy.points(
          {
            ...d,
            spyFinalDuel: nombre !== undefined && adicionales.espiaDueloFinal === nombre,
            spyFinalTrio: adicionales.trioFinalPorEspia?.[clave] === true,
            spyRebelKilled: entero(adicionales.rebeldesMatadosPorEspia?.[clave]),
            // 2026: los de cada espía (los demás sistemas no los leen).
            spyFinalStage: adicionales.faseFinalPorEspia?.[clave] ?? SIN_FASE,
            loyalDeathOnSpyDeath: entero(adicionales.lealesMuertosPorEspia?.[clave]),
            rebelDeathOnSpyDeath: entero(adicionales.rebeldesMuertosPorEspia?.[clave]),
            spyLastFourLoyalDead: adicionales.ultimosCuatroPorEspia?.[clave] === true,
          },
          jugador
        );
      } else if (rol === "Spy") puntos = config.spy.points(d, jugador);
    }
    const gana = ganador === rol || (ganador === "King" && rol === "Loyalist");
    return {
      rol: abreviatura,
      // Protección de la primera ronda (2026): cada ganador, también los leales
      // muertos; con dos espías, sólo el que gana (el otro ya salió arriba).
      puntos: gana && primeraRonda ? puntos - primeraRonda : puntos,
      ganador: gana,
    };
  });
}
