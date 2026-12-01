export interface AsientoMesa {
  jugadorId: string;
  excelIdPersonaje: number | null;
  /*
   * Lo que sigue sólo lo rellena la Mesa compartida (estadoMesa.ts). En los
   * enlaces viejos (estado en la URL) no existe: un asiento sin carta es
   * "pendiente" y nada más.
   */
  estado?: "pendiente" | "listo" | "stealth" | "carta";
  /** Dinastía elegida por un personaje LE, ya visible para todos. */
  dinastia?: import("./dinastias").DinastiaLE | null;
  esRey?: boolean;
  /** Posición en la mesa guardada (antes de rotar por el rey). */
  posicion?: number;
}

const MIN_JUGADORES = 5;
const MAX_JUGADORES = 10;

export function posicionAsiento(
  indice: number,
  total: number,
  anchoAsiento = 16,
  indicePerspectiva: number | null = null
): { x: number; y: number } {
  const indiceRelativo =
    indicePerspectiva === null
      ? indice
      : (indice - indicePerspectiva + total) % total;
  const angulo =
    (indicePerspectiva === null ? -Math.PI / 2 : Math.PI / 2) -
    (2 * Math.PI * indiceRelativo) / total;
  const radioHorizontal = Math.min(42, 48 - anchoAsiento / 2);
  return {
    x: 50 + radioHorizontal * Math.cos(angulo),
    y: 50 + 40 * Math.sin(angulo),
  };
}

export function crearRutaMesa(
  baseUrl: string,
  jugadores: string[],
  excelIdsPersonajes: (number | null)[],
  rey?: string | null
): string {
  const url = new URL("mesa", baseUrl);
  url.searchParams.set("jugadores", JSON.stringify(jugadores));
  url.searchParams.set("personajes", JSON.stringify(excelIdsPersonajes));
  if (rey) url.searchParams.set("rey", rey);
  return url.toString();
}

export function crearSearchFicha(search: string, excelIdPersonaje: number): string {
  const parametros = new URLSearchParams(search);
  parametros.set("ficha", String(excelIdPersonaje));
  return `?${parametros.toString()}`;
}

export function leerExcelIdFicha(search: string): number | null {
  const valor = new URLSearchParams(search).get("ficha");
  if (valor === null || !/^\d+$/.test(valor)) return null;
  const fila = Number(valor);
  return Number.isSafeInteger(fila) && fila > 0 ? fila : null;
}

/**
 * Dada la mesa ya orientada (asientos en orden de juego) y la fila de la ficha
 * abierta, devuelve la `excelIdPersonaje` del siguiente asiento navegable en orden
 * circular, saltando los asientos sin personaje (`excelIdPersonaje === null`).
 *
 * El punto de partida es el primer asiento cuyo `excelIdPersonaje` coincide con
 * `excelIdActual`. El siguiente asiento puede tener la misma fila (dos jugadores
 * con el mismo personaje): es un salto válido a otra posición de la mesa. Sólo
 * se devuelve `null` cuando no hay ningún OTRO asiento navegable al que ir: la
 * fila actual no está en la mesa, o es el único asiento con personaje.
 */
export function siguienteExcelIdFicha(
  asientos: AsientoMesa[],
  excelIdActual: number
): number | null {
  const total = asientos.length;
  const indicePartida = asientos.findIndex(
    (asiento) => asiento.excelIdPersonaje === excelIdActual
  );
  if (indicePartida < 0) return null;

  for (let paso = 1; paso <= total; paso += 1) {
    const indice = (indicePartida + paso) % total;
    if (indice === indicePartida) break;
    const fila = asientos[indice].excelIdPersonaje;
    if (fila !== null) return fila;
  }
  return null;
}

export function quitarExcelIdFicha(search: string): string {
  const parametros = new URLSearchParams(search);
  parametros.delete("ficha");
  const resultado = parametros.toString();
  return resultado ? `?${resultado}` : "";
}

export function leerAsientosMesa(search: string): AsientoMesa[] | null {
  const parametros = new URLSearchParams(search);
  const jugadoresJson = parametros.get("jugadores");
  const personajesJson = parametros.get("personajes");
  if (!jugadoresJson || !personajesJson) return null;

  try {
    const jugadores: unknown = JSON.parse(jugadoresJson);
    const excelIdsPersonajes: unknown = JSON.parse(personajesJson);
    if (
      !Array.isArray(jugadores) ||
      jugadores.length < MIN_JUGADORES ||
      jugadores.length > MAX_JUGADORES ||
      !jugadores.every((jugador) => typeof jugador === "string" && jugador.trim()) ||
      !Array.isArray(excelIdsPersonajes) ||
      excelIdsPersonajes.length !== jugadores.length ||
      !excelIdsPersonajes.every(
        (fila) => fila === null || (Number.isSafeInteger(fila) && fila > 0)
      )
    ) {
      return null;
    }

    const asientos = jugadores.map((jugador, indice) => ({
      jugadorId: jugador,
      excelIdPersonaje: excelIdsPersonajes[indice],
    }));
    const rey = parametros.get("rey");
    const indiceRey = rey === null ? -1 : jugadores.indexOf(rey);
    const reyUnico =
      rey !== null &&
      indiceRey >= 0 &&
      jugadores.indexOf(rey, indiceRey + 1) === -1;
    if (!reyUnico) {
      return asientos;
    }

    return [...asientos.slice(indiceRey), ...asientos.slice(0, indiceRey)];
  } catch {
    return null;
  }
}
