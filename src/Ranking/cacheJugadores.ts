import players from "./players.json";
import type { PlayerActivity } from "../data";

/*
 * De dónde sale la lista del selector de jugadores de Ranking: la base de
 * datos, la última lista que sí vino de ella (guardada en el navegador) y, si
 * no hay ninguna, la semilla del bundle. Ver front-web.md, "De dónde sale la
 * lista del selector".
 */

/**
 * Semilla del selector: la lista incluida en el bundle.
 *
 * Es la **tercera** línea de defensa, y sólo se ve en un caso: navegador nuevo (o
 * sin datos guardados) y base de datos que no responde. Lo normal es la lista de
 * la base de datos, y si no responde, la de la última conexión guardada en el
 * navegador (ver CACHE_JUGADORES).
 *
 * Duplica `v_jugadores` y por tanto envejece, pero desde que existe la copia del
 * navegador eso ya no tiene consecuencias. Regenerarla, si alguna vez hace falta,
 * con esta consulta (quien haya jugado en el último año):
 *
 *   select json_agg(json_build_object('name', jugador) order by jugador)
 *   from public.v_jugadores_actividad
 *   where ultima_partida > ((now() at time zone 'Europe/Madrid')::date
 *                           - interval '12 months');
 *
 * Al 2026-09-01 son 37 nombres. La anterior llevaba tiempo desviada: le faltaban
 * cinco jugadores activos y tenía un nombre, "Erik", que no existe en
 * `jugadores`, o sea que ofrecía crear un jugador fantasma.
 */
const semillaJugadores: string[] = players.map((player) => player.name);

/** Clave del navegador donde se guarda la última lista leída de la BD. */
const CACHE_JUGADORES = "jugadoresCache-v1";

/**
 * La lista de jugadores tal y como vino de la base de datos, con la fecha.
 *
 * Se guarda la actividad completa y no sólo los nombres para que el filtro de
 * meses siga funcionando sin conexión: filtrar necesita `ultimaPartida`.
 *
 * **Sólo se guardan los jugadores.** Los niveles y los torneos no, a propósito:
 * un nombre viejo es inofensivo (lo caza el aviso de jugadores no registrados, y
 * en último término la clave ajena), pero un nivel viejo propondría un nivel de
 * partida equivocado, que entraría tal cual en `partidas.nivel` sin que nada
 * chille. Cuando no hay conexión, el nivel se comprueba a mano en cada ronda y
 * la pantalla lo dice.
 */
export interface CacheJugadores {
  /** ISO del momento en que se leyó. */
  fecha: string;
  jugadores: PlayerActivity[];
}

/** Una opción del selector de jugadores (react-select). */
export interface OpcionJugador {
  value: string;
  label: string;
}

/**
 * Lee la copia guardada, o null.
 *
 * Defensiva de más a propósito: en modo incógnito `localStorage` puede lanzar, y
 * un JSON de una versión anterior del formato no debe tumbar la pantalla. Ante
 * cualquier duda se devuelve null y se cae en la semilla.
 */
export function leerCacheJugadores(): CacheJugadores | null {
  try {
    const crudo = window.localStorage.getItem(CACHE_JUGADORES);
    if (!crudo) return null;
    const cache = JSON.parse(crudo) as CacheJugadores;
    if (typeof cache?.fecha !== "string" || !Array.isArray(cache?.jugadores)) {
      return null;
    }
    return cache.jugadores.length > 0 ? cache : null;
  } catch {
    return null;
  }
}

export function escribirCacheJugadores(cache: CacheJugadores): void {
  try {
    window.localStorage.setItem(CACHE_JUGADORES, JSON.stringify(cache));
  } catch {
    // Sin sitio o sin permiso: la copia dura lo que dure la pestaña. Aceptable.
  }
}

/** Fecha de la copia en formato corto, para contarla en el aviso de error. */
export function formatearFechaCache(iso: string): string {
  const fecha = new Date(iso);
  return Number.isNaN(fecha.getTime())
    ? iso
    : fecha.toLocaleString("es-ES", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
}

/**
 * Meses de actividad con que el selector filtra por defecto. La casilla
 * "Mostrar todos los jugadores" de PasoJugadores quita el filtro.
 */
export const MESES_ACTIVIDAD = 3;

/**
 * Las opciones del selector.
 *
 * Derivadas, no estado: el filtro se aplica aquí sobre los datos ya cargados
 * (la lectura trae a todos los jugadores con su última partida), así que
 * marcar "Mostrar todos los jugadores" no consulta la base de datos.
 *
 * `meses` a null = todos, sin filtrar.
 *
 * **La semilla no se filtra por meses.** Sus nombres no llevan fecha, y si se
 * les pusiera la del día en que se generó el fichero irían cayendo del filtro
 * hasta dejar el selector vacío, que es justo lo contrario de lo que hace falta
 * cuando no hay conexión.
 *
 * `hoy` es un parámetro sólo para los tests; la pantalla usa el de por defecto.
 */
export function opcionesJugadores(
  cacheJugadores: CacheJugadores | null,
  meses: number | null,
  hoy: Date = new Date()
): OpcionJugador[] {
  if (cacheJugadores === null) {
    return semillaJugadores.map((nombre) => ({
      value: nombre,
      label: nombre,
    }));
  }

  // Se compara contra "hoy hace N meses" sin tocar la hora, y un jugador sin
  // fecha entra siempre.
  const corte = new Date(hoy);
  if (meses !== null) corte.setMonth(corte.getMonth() - meses);

  return cacheJugadores.jugadores
    .filter(({ ultimaPartida }) => {
      if (meses === null || !ultimaPartida) return true;
      const [year, month, day] = ultimaPartida.split("-").map(Number);
      return new Date(year, month - 1, day) >= corte;
    })
    .map(({ nombre }) => ({ value: nombre, label: nombre }));
}
