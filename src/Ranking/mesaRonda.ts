/**
 * La Mesa compartida de cada ronda, vista desde Ranking (lógica pura).
 *
 * El host crea una mesa por ronda (paso «Mesa de la ronda» del asistente) con
 * el rey, el nivel y el ranked; los jugadores ponen allí su rol y su
 * personaje; y al cerrar la ronda (botón «Cerrar la ronda» del mismo paso) el
 * modal toma de la mesa el rey, el nivel, el ranked, los personajes, quién
 * murió y, con la partida terminada, los roles y el ganador. Ver ../Mesa/estadoMesa.ts y
 * BD/migration/pg/27_mesas.sql, 33_mesas_final.sql y 34_mesas_rol_offline.sql.
 */
import type { FinalMesa, MesaCompartida } from "../Mesa/estadoMesa";
import { ROL_DE_ABREVIATURA } from "../RankingModal/puntos";
import type { ReglasSistema } from "../RankingModal/sistemas";
import { esNivelPartida } from "./niveles";
import type { PlayerScore } from "./tipos";

/**
 * Lo que Ranking guarda de la mesa de una ronda (`mesasRonda-v2`; la v1, sin
 * `impreso`, se abandona sin convertir).
 */
export interface MesaRondaGuardada {
  id: string;
  /** Sólo la tiene este navegador: deja leer los stealth sin revelar. */
  claveHost: string;
  /** La mesa en el orden de asiento con que se creó. */
  jugadores: string[];
  /**
   * Con qué se creó: el modal de la ronda nace con ellos. El resto (modo,
   * espías, canal) se lee de la propia mesa, en vivo.
   */
  nivel: number;
  isRanked: boolean;
  /**
   * El mazo (columna Impreso_Por) con que se creó, o null ("Todos"): el modal de
   * la ronda ofrece las mismas cartas que la mesa (../data/mazos.ts).
   */
  impreso: string | null;
}

export type MesasPorRonda = Record<string, MesaRondaGuardada>;

const normalizar = (j: string) => j.trim().toLowerCase();

/**
 * ¿Sigue valiendo la mesa para estos jugadores? Tiene que ser la misma mesa en
 * el mismo orden: la posición de cada asiento es la que lleva su personaje, y
 * si alguien reordena (Randomize, Continue Tournament) los personajes
 * acabarían en el jugador equivocado.
 */
export function mesaVigente(
  mesa: MesaRondaGuardada | null | undefined,
  jugadores: readonly string[]
): mesa is MesaRondaGuardada {
  return (
    !!mesa &&
    mesa.jugadores.length === jugadores.length &&
    mesa.jugadores.every((j, i) => normalizar(j) === normalizar(jugadores[i]))
  );
}

/** El rey por defecto de la ronda: el jugador de esa ronda, como el modal. */
export function reyPorDefecto(ronda: number, numJugadores: number): number {
  return numJugadores > 0 ? (((ronda - 1) % numJugadores) + numJugadores) % numJugadores : 0;
}

/**
 * La ronda que toca jugar: la siguiente a la ÚLTIMA con puntuación (1 si no
 * hay ninguna), o null si ya están todas (hay tantas rondas como jugadores).
 *
 * No es "la primera vacía": un Raw Data de continuación que sólo trae la ronda
 * 2 deja la 1 vacía a propósito (ver importarRawData), y lo que toca es la 3.
 * Para corregir una ronda ya apuntada está el "+" de su fila en la tabla,
 * salvo si ya está guardada en la base de datos (`rondaGuardada`): ésa no se
 * puede corregir desde la web.
 */
export function siguienteRondaSinEnviar(
  playerScores: readonly (PlayerScore[] | undefined)[],
  numJugadores: number
): number | null {
  let ultima = 0;
  for (let r = 1; r <= playerScores.length; r += 1) {
    if (playerScores[r - 1]?.some((p) => p?.role)) ultima = r;
  }
  return ultima >= numJugadores ? null : ultima + 1;
}

/**
 * Si, al apuntar la ronda `ronda`, ya no queda ninguna por jugar: es cuando
 * `pasoTrasEnviar` manda a guardar, y el modal sólo ofrece "Guardar sesión".
 * Cuenta las rondas posteriores ya apuntadas (corregir la 2 con la 5 ya
 * apuntada también es la última), con la misma regla que
 * `siguienteRondaSinEnviar`.
 */
export function esUltimaRonda(
  playerScores: readonly (PlayerScore[] | undefined)[],
  ronda: number,
  numJugadores: number
): boolean {
  const siguiente = siguienteRondaSinEnviar(playerScores, numJugadores);
  const ultimaApuntada = siguiente === null ? numJugadores : siguiente - 1;
  return Math.max(ultimaApuntada, ronda) >= numJugadores;
}

/**
 * Cuántos espías se pueden elegir al crear la mesa, o null si el tamaño sólo
 * tiene un reparto. Son los tamaños con dos filas en `role_distributions` de
 * la BD (6 y 8); con 9 sólo cabe 1 y con 10 sólo 2. El primero es el de por
 * defecto. Lo que se elija tiene que poder puntuarse en el modal con el
 * sistema de la partida (`minSpy` / `maxSpy` de su tabla): las tablas de 2021
 * son de un espía, y entonces no hay nada que elegir. Lo vigila un test.
 */
export function opcionesEspias(
  numJugadores: number,
  reglas: ReglasSistema
): readonly number[] | null {
  const tabla = reglas.tabla[numJugadores];
  if (!tabla || (numJugadores !== 6 && numJugadores !== 8) || tabla.maxSpy < 2) return null;
  return [1, 2];
}

export interface DatosDesdeMesa {
  /** La carta elegida en la mesa, por jugador (sólo los que tienen). */
  excelIds: Record<string, number>;
  /** Si sigue vivo según la mesa (script 33), por jugador: todos los que están en ella. */
  vivos: Record<string, boolean>;
  /** El rey de la mesa. */
  rey: string | null;
  /** Jugadores sin carta en la mesa. */
  sinPersonaje: string[];
  /** Cartas que eligen dinastía (LE, DE, WEST, híbridas) con carta pero sin dinastía (no impide guardar, sólo avisa). */
  sinDinastia: string[];
}

/**
 * Lo que el modal de la ronda toma de la mesa (vista del host, sin
 * enmascarar). Se empareja por NOMBRE y no por posición, así que reordenar no
 * cruza personajes; un jugador que no está en la mesa queda fuera.
 */
export function datosDesdeMesa(
  mesa: MesaCompartida,
  jugadores: readonly string[]
): DatosDesdeMesa {
  const porNombre = new Map(mesa.asientos.map((a) => [normalizar(a.jugador), a]));
  const excelIds: Record<string, number> = {};
  const vivos: Record<string, boolean> = {};
  const sinPersonaje: string[] = [];
  const sinDinastia: string[] = [];
  for (const jugador of jugadores) {
    const a = porNombre.get(normalizar(jugador));
    if (a) vivos[jugador] = !a.muerto;
    if (a?.excelId != null) {
      excelIds[jugador] = a.excelId;
      if (a.esLe && a.dinastia === null) sinDinastia.push(jugador);
    } else {
      sinPersonaje.push(jugador);
    }
  }
  const asientoRey = mesa.asientos.find((a) => a.posicion === mesa.rey);
  const rey = asientoRey
    ? jugadores.find((j) => normalizar(j) === normalizar(asientoRey.jugador)) ?? null
    : null;
  return { excelIds, vivos, rey, sinPersonaje, sinDinastia };
}

/** Un bando ganador, con los nombres del formulario del modal. */
export type GanadorRonda = "King" | "Rebel" | "Spy";

export interface DatosFinalesDesdeMesa {
  /** El rol de cada jugador que lo tiene en la mesa (King, Loyalist, Rebel, Spy). */
  roles: Record<string, string>;
  /** El bando ganador, si se puede deducir. */
  ganador: GanadorRonda | null;
  /** Por qué no se ha podido deducir el ganador, si hay que decirlo. */
  avisoGanador: string | null;
}

/**
 * Los roles y el ganador que el modal toma de la mesa al terminar la partida.
 * Con la partida sin terminar (o sin respuesta de leer_final_mesa), nada.
 *
 * El ganador sale de quién queda vivo, como en el juego:
 *   - el Rey vivo (la BD sólo da la partida por terminada así si no queda
 *     ningún rebelde ni espía vivo): gana el Rey;
 *   - el Rey muerto y un único vivo que es espía: gana el espía;
 *   - el Rey muerto en cualquier otro caso: ganan los rebeldes;
 *   - el Rey muerto y un único vivo sin rol en la mesa: no se sabe (puede
 *     ser el espía) y se avisa.
 * Se empareja por nombre, como `datosDesdeMesa`.
 */
export function datosFinalesDesdeMesa(
  mesa: MesaCompartida,
  final: FinalMesa | null,
  jugadores: readonly string[]
): DatosFinalesDesdeMesa {
  const nada: DatosFinalesDesdeMesa = { roles: {}, ganador: null, avisoGanador: null };
  if (!final?.terminada) return nada;
  const nombreDe = (a: { jugador: string }) =>
    jugadores.find((j) => normalizar(j) === normalizar(a.jugador)) ?? null;
  const rolDe = new Map(final.roles.map((r) => [r.posicion, r.rol] as const));
  const roles: Record<string, string> = {};
  for (const a of mesa.asientos) {
    const nombre = nombreDe(a);
    const rol = rolDe.get(a.posicion);
    if (nombre && rol) roles[nombre] = ROL_DE_ABREVIATURA[rol];
  }
  const rey = mesa.asientos.find((a) => a.posicion === mesa.rey);
  const vivos = mesa.asientos.filter((a) => !a.muerto);
  if (rey && !rey.muerto) return { roles, ganador: "King", avisoGanador: null };
  if (vivos.length === 0) {
    return { roles, ganador: null, avisoGanador: "En la mesa no queda nadie vivo: revisa los muertos." };
  }
  if (vivos.length > 1) return { roles, ganador: "Rebel", avisoGanador: null };
  const ultimo = rolDe.get(vivos[0].posicion);
  if (ultimo === "A") return { roles, ganador: "Spy", avisoGanador: null };
  if (ultimo) return { roles, ganador: "Rebel", avisoGanador: null };
  return {
    roles,
    ganador: null,
    avisoGanador:
      `${nombreDe(vivos[0]) ?? vivos[0].jugador} es el único vivo y no tiene rol en la mesa: ` +
      "no se sabe si ganan los rebeldes o el espía. Márcalo tú.",
  };
}

/**
 * Lo que el host elige en el paso «Mesa de la ronda» para la ronda en curso:
 * el rey (índice de asiento), el nivel y el ranked. Con mesa compartida van a
 * la mesa al crearla; sin ella, el modal de la ronda los toma de aquí sin
 * enseñarlos (ver `valoresParaModal` en ./datosRonda.ts).
 */
export interface EleccionMesa {
  rey: number;
  nivel: number;
  isRanked: boolean;
}

/**
 * Lo que se guarda de esa elección en el navegador (`eleccionMesa-v1`): el
 * modal no enseña el nivel, así que al recargar tiene que salir de aquí y no
 * de otro cálculo. null en un campo: nadie lo ha tocado, y sigue al valor por
 * defecto (el nivel, al automático cuando llegan los niveles de la BD).
 *
 * `clave` es la de `claveEleccion`: si cambia la ronda o la mesa (jugadores u
 * orden de asiento), lo guardado ya no vale.
 */
export interface EleccionMesaGuardada {
  clave: string;
  rey: number | null;
  nivel: number | null;
  isRanked: boolean | null;
}

/** De qué ronda y qué mesa (en orden de asiento) es una elección del paso. */
export function claveEleccion(ronda: number, jugadores: readonly string[]): string {
  return [String(ronda), ...jugadores.map(normalizar)].join("\u0000");
}

/**
 * Lee una elección guardada (viene de localStorage: puede ser cualquier cosa).
 * null si no tiene la forma de `EleccionMesaGuardada`.
 */
export function leerEleccionGuardada(valor: unknown): EleccionMesaGuardada | null {
  if (typeof valor !== "object" || valor === null) return null;
  const { clave, rey, nivel, isRanked } = valor as Record<string, unknown>;
  if (typeof clave !== "string") return null;
  return {
    clave,
    rey: typeof rey === "number" && Number.isInteger(rey) ? rey : null,
    nivel: typeof nivel === "number" && esNivelPartida(nivel) ? nivel : null,
    isRanked: typeof isRanked === "boolean" ? isRanked : null,
  };
}

/**
 * La elección del paso para una ronda y una mesa: lo guardado si es de esa
 * ronda y esa mesa, campo a campo; si no, `defectos`. Un rey fuera de la mesa
 * vuelve al de por defecto.
 *
 * La usan el paso (lo que enseña) y el modal (lo que guarda): las dos tienen
 * que salir de aquí para que lo guardado sea lo que se vio.
 */
export function eleccionDelPaso(
  guardada: unknown,
  clave: string,
  defectos: EleccionMesa,
  numJugadores: number
): EleccionMesa {
  const g = leerEleccionGuardada(guardada);
  if (!g || g.clave !== clave) return defectos;
  return {
    rey: g.rey !== null && g.rey >= 0 && g.rey < numJugadores ? g.rey : defectos.rey,
    nivel: g.nivel ?? defectos.nivel,
    isRanked: g.isRanked ?? defectos.isRanked,
  };
}

/** Los pasos del asistente de Ranking. */
export type Paso = 0 | 1 | 2 | 3;

/**
 * En qué paso arranca el asistente al abrir la página (también tras una
 * recarga, con la sesión a medias en el navegador):
 *   0 Empezar · 1 Jugadores · 2 Mesa de la ronda (y cerrarla) · 3 Guardar
 */
export function pasoInicial(estado: {
  numJugadores: number;
  /** La siguiente ronda sin enviar, o null si están todas. */
  ronda: number | null;
  rondaTieneMesa: boolean;
  hayRondasEnviadas: boolean;
}): Paso {
  if (estado.numJugadores < 5 || estado.numJugadores > 10) return 0;
  if (estado.ronda === null) return 3;
  return estado.rondaTieneMesa || estado.hayRondasEnviadas ? 2 : 1;
}

/**
 * A dónde lleva el asistente al apuntar una ronda desde el modal:
 * "mesa" = "Siguiente ronda" (lo de `pasoTrasEnviar`); "guardar" = "Guardar
 * sesión" (al paso Guardar aunque queden rondas).
 */
export type DestinoTrasRonda = "mesa" | "guardar";

/** Tras enviar una ronda: a por la mesa de la siguiente, o a guardar. */
export function pasoTrasEnviar(rondaSiguiente: number | null): Paso {
  return rondaSiguiente === null ? 3 : 2;
}

/** El paso Guardar. */
export const PASO_GUARDAR: Paso = 3;
