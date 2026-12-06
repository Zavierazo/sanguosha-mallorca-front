/**
 * La Mesa compartida de cada ronda, vista desde Ranking (lógica pura).
 *
 * El host crea una mesa por ronda (paso 3 del asistente) con el rey, el nivel
 * y el ranked; los jugadores eligen allí su personaje; y al cerrar la ronda
 * (paso 4) el modal toma de la mesa el rey, el nivel, el ranked y los
 * personajes. Ver ../Mesa/estadoMesa.ts y BD/migration/pg/27_mesas.sql.
 */
import type { MesaCompartida, ModoMesa } from "../Mesa/estadoMesa";
import type { PlayerScore } from "./tipos";

/** Lo que Ranking guarda de la mesa de una ronda (`mesasRonda-v1`). */
export interface MesaRondaGuardada {
  id: string;
  /** Sólo la tiene este navegador: deja leer los stealth sin revelar. */
  claveHost: string;
  canal: string;
  /** La mesa en el orden de asiento con que se creó. */
  jugadores: string[];
  /** Con qué se creó: el modal de la ronda nace con ellos. */
  nivel: number;
  isRanked: boolean;
  creada: string;
  /** Sin modo (guardadas antes del reparto automático): la compartida. */
  modo?: ModoMesa;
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
 * Para corregir una ronda ya apuntada está el "+" de su fila en la tabla.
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

export interface DatosDesdeMesa {
  /** La carta elegida en la mesa, por jugador (sólo los que tienen). */
  excelIds: Record<string, number>;
  /** El rey de la mesa. */
  rey: string | null;
  /** Jugadores sin carta en la mesa. */
  sinPersonaje: string[];
  /** LE que eligieron carta pero no dinastía (no impide guardar, sólo avisa). */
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
  const sinPersonaje: string[] = [];
  const sinDinastia: string[] = [];
  for (const jugador of jugadores) {
    const a = porNombre.get(normalizar(jugador));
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
  return { excelIds, rey, sinPersonaje, sinDinastia };
}

/** Los pasos del asistente de Ranking. */
export type Paso = 0 | 1 | 2 | 3 | 4;

/**
 * En qué paso arranca el asistente al abrir la página (también tras una
 * recarga, con la sesión a medias en el navegador):
 *   0 Empezar · 1 Jugadores · 2 Mesa de la ronda · 3 Cerrar la ronda · 4 Guardar
 */
export function pasoInicial(estado: {
  numJugadores: number;
  /** La siguiente ronda sin enviar, o null si están todas. */
  ronda: number | null;
  rondaTieneMesa: boolean;
  hayRondasEnviadas: boolean;
}): Paso {
  if (estado.numJugadores < 5 || estado.numJugadores > 10) return 0;
  if (estado.ronda === null) return 4;
  if (estado.rondaTieneMesa) return 3;
  return estado.hayRondasEnviadas ? 2 : 1;
}

/**
 * A dónde lleva el asistente al apuntar una ronda desde el modal:
 * "mesa" = "Siguiente ronda" (lo de `pasoTrasEnviar`); "guardar" = "Guardar
 * sesión" (al paso Guardar aunque queden rondas).
 */
export type DestinoTrasRonda = "mesa" | "guardar";

/** Tras enviar una ronda: a por la mesa de la siguiente, o a guardar. */
export function pasoTrasEnviar(rondaSiguiente: number | null): Paso {
  return rondaSiguiente === null ? 4 : 2;
}
