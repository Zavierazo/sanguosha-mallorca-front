/**
 * Las reglas de la mesa de Kingdom Wars, sin pantallas: qué cartas entran,
 * cómo se reparten y cómo se eligen las dos de cada jugador.
 */
import type { DinastiaKw, PersonajeKw, VarianteKw } from "./catalogoKw";

/** Sus dinastías que no están baneadas, en su orden (la principal primero). */
export const dinastiasPermitidas = (
  p: PersonajeKw,
  baneadas: readonly DinastiaKw[]
): DinastiaKw[] => p.dinastias.filter((d) => !baneadas.includes(d));

/**
 * Las cartas que se pueden repartir: de los packs elegidos y con alguna
 * dinastía no baneada (un personaje con todas baneadas no sale).
 */
export const poolKw = (
  catalogo: readonly PersonajeKw[],
  packs: readonly string[],
  baneadas: readonly DinastiaKw[]
): PersonajeKw[] =>
  catalogo.filter((p) => packs.includes(p.pack) && dinastiasPermitidas(p, baneadas).length > 0);

/**
 * La imagen y el nombre de la carta con esa dinastía: la 普将 (o la común) con
 * la principal, la 客将 con cualquier otra.
 */
export const varianteKw = (p: PersonajeKw, dinastia: DinastiaKw | null): VarianteKw =>
  dinastia !== null && dinastia !== p.dinastias[0] && p.invitado ? p.invitado : p.principal;

/** Cartas por jugador: las pedidas o, si no hay para todos, las que tocan. */
export const cartasPorJugador = (disponibles: number, jugadores: number, pedidas: number): number =>
  Math.min(pedidas, Math.floor(disponibles / jugadores));

/** Menos de esto no deja elegir dos. */
export const MINIMO_CARTAS_KW = 2;

/** La mano tiene al menos dos cartas que pueden tener la misma dinastía. */
export function tienePareja(
  mano: readonly PersonajeKw[],
  baneadas: readonly DinastiaKw[]
): boolean {
  const cuenta = new Map<DinastiaKw, number>();
  for (const p of mano) {
    for (const d of dinastiasPermitidas(p, baneadas)) {
      const n = (cuenta.get(d) ?? 0) + 1;
      if (n >= 2) return true;
      cuenta.set(d, n);
    }
  }
  return false;
}

/** Barajadas sin pareja para todos antes de rendirse. */
const INTENTOS_REPARTO = 200;

export class RepartoKwError extends Error {
  constructor(readonly motivo: "pocasCartas" | "sinPareja") {
    super(
      motivo === "pocasCartas"
        ? "No hay cartas para repartir al menos 2 a cada jugador."
        : "No se ha podido repartir una pareja de la misma dinastía a cada jugador."
    );
  }
}

/**
 * Las manos (ids) de cada jugador: todas del mismo tamaño y sin repetir carta.
 * Con 5 cartas o más siempre hay pareja (quedan 4 dinastías); con menos, se
 * vuelve a barajar hasta que cada mano tenga una.
 */
export function repartirKw(
  pool: readonly PersonajeKw[],
  jugadores: number,
  pedidas: number,
  baneadas: readonly DinastiaKw[],
  aleatorio: () => number = Math.random
): string[][] {
  const porMano = cartasPorJugador(pool.length, jugadores, pedidas);
  if (porMano < MINIMO_CARTAS_KW) throw new RepartoKwError("pocasCartas");
  for (let intento = 0; intento < INTENTOS_REPARTO; intento++) {
    const mazo = [...pool];
    // Fisher–Yates.
    for (let i = mazo.length - 1; i > 0; i--) {
      const j = Math.floor(aleatorio() * (i + 1));
      [mazo[i], mazo[j]] = [mazo[j], mazo[i]];
    }
    const manos = Array.from({ length: jugadores }, (_, k) =>
      mazo.slice(k * porMano, (k + 1) * porMano)
    );
    if (manos.every((m) => tienePareja(m, baneadas))) return manos.map((m) => m.map((p) => p.id));
    // Con pocas cartas por mano, cortar sin más casi nunca da pareja a todos
    // (10 manos de 3 con 4 dinastías: menos del 1 %). Se arma cada mano con
    // una pareja primero, sobre la misma baraja.
    const conPareja = manosConPareja(mazo, jugadores, porMano, baneadas);
    if (conPareja) return conPareja.map((m) => m.map((p) => p.id));
  }
  throw new RepartoKwError("sinPareja");
}

/**
 * Cada mano empieza con la primera carta del mazo que tenga pareja en lo que
 * queda y esa pareja; el resto, de arriba. Null si alguna no la encuentra.
 */
function manosConPareja(
  mazo: readonly PersonajeKw[],
  jugadores: number,
  porMano: number,
  baneadas: readonly DinastiaKw[]
): PersonajeKw[][] | null {
  const resto = [...mazo];
  const manos: PersonajeKw[][] = [];
  for (let k = 0; k < jugadores; k++) {
    let pareja: [number, number] | null = null;
    for (let i = 0; i < resto.length && !pareja; i++) {
      const di = dinastiasPermitidas(resto[i], baneadas);
      for (let j = i + 1; j < resto.length; j++) {
        if (dinastiasPermitidas(resto[j], baneadas).some((d) => di.includes(d))) {
          pareja = [i, j];
          break;
        }
      }
    }
    if (!pareja) return null;
    const [i, j] = pareja;
    const mano = [resto[i], resto[j]];
    resto.splice(j, 1);
    resto.splice(i, 1);
    mano.push(...resto.splice(0, porMano - 2));
    manos.push(mano);
  }
  return manos;
}

/** Dos dinastías distintas al azar (para "Randomize"). */
export function dosDinastiasAlAzar(
  dinastias: readonly DinastiaKw[],
  aleatorio: () => number = Math.random
): [DinastiaKw, DinastiaKw] {
  const i = Math.floor(aleatorio() * dinastias.length);
  let j = Math.floor(aleatorio() * (dinastias.length - 1));
  if (j >= i) j += 1;
  return [dinastias[i], dinastias[j]];
}

// ---------------------------------------------------------------------------
// La elección de las dos cartas
// ---------------------------------------------------------------------------

export interface EleccionKw {
  /** Los ids elegidos en orden: el primero va a la izquierda. */
  cartas: string[];
  /** La dinastía común; null sin cartas elegidas. */
  dinastia: DinastiaKw | null;
}

export const ELECCION_VACIA: EleccionKw = { cartas: [], dinastia: null };

/**
 * Lo que enseña una carta del carrusel: con qué dinastía sale, si se puede
 * cambiar y si se puede elegir.
 */
export interface CartaEnCarrusel {
  dinastia: DinastiaKw;
  /** Las dinastías entre las que se puede escoger ahora (una: fija). */
  opciones: DinastiaKw[];
  elegida: boolean;
  /** Se puede añadir a la elección ahora mismo. */
  elegible: boolean;
}

/**
 * `vista`: la dinastía que el jugador ha puesto en esa carta sin elegirla aún
 * (null: la primera permitida).
 */
export function cartaEnCarrusel(
  p: PersonajeKw,
  baneadas: readonly DinastiaKw[],
  eleccion: EleccionKw,
  vista: DinastiaKw | null
): CartaEnCarrusel {
  const permitidas = dinastiasPermitidas(p, baneadas);
  const elegida = eleccion.cartas.includes(p.id);
  if (elegida && eleccion.dinastia !== null) {
    return { dinastia: eleccion.dinastia, opciones: [eleccion.dinastia], elegida, elegible: false };
  }
  // Con la primera elegida, las demás sólo pueden tener su dinastía.
  if (eleccion.dinastia !== null) {
    const puede = permitidas.includes(eleccion.dinastia);
    const llena = eleccion.cartas.length >= 2;
    return puede
      ? { dinastia: eleccion.dinastia, opciones: [eleccion.dinastia], elegida, elegible: !llena }
      : { dinastia: permitidas[0], opciones: [permitidas[0]], elegida, elegible: false };
  }
  const dinastia = vista !== null && permitidas.includes(vista) ? vista : permitidas[0];
  return { dinastia, opciones: permitidas, elegida, elegible: permitidas.length > 0 };
}

/** Añade la carta con esa dinastía, si cabe. Si no, la elección sin cambios. */
export function elegirCarta(
  eleccion: EleccionKw,
  p: PersonajeKw,
  dinastia: DinastiaKw,
  baneadas: readonly DinastiaKw[]
): EleccionKw {
  if (
    eleccion.cartas.length >= 2 ||
    eleccion.cartas.includes(p.id) ||
    !dinastiasPermitidas(p, baneadas).includes(dinastia) ||
    (eleccion.dinastia !== null && eleccion.dinastia !== dinastia)
  ) {
    return eleccion;
  }
  return { cartas: [...eleccion.cartas, p.id], dinastia };
}

/** Quita la carta; sin ninguna, la dinastía queda libre otra vez. */
export function quitarCarta(eleccion: EleccionKw, id: string): EleccionKw {
  const cartas = eleccion.cartas.filter((c) => c !== id);
  return { cartas, dinastia: cartas.length === 0 ? null : eleccion.dinastia };
}

export const puedeConfirmar = (eleccion: EleccionKw): boolean =>
  eleccion.cartas.length === 2 && eleccion.dinastia !== null;
