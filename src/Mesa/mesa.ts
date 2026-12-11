import type { DinastiaLE } from "./dinastias";

/**
 * Un asiento tal como lo pinta TableroMesa. Lo construye `asientosParaPintar`
 * (estadoMesa.ts) a partir de la Mesa compartida.
 */
export interface AsientoMesa {
  jugadorId: string;
  /** La carta, si se puede ver; null si está pendiente, sin revelar o stealth. */
  excelIdPersonaje: number | null;
  estado: "pendiente" | "listo" | "stealth" | "carta";
  /** Dinastía elegida por un personaje LE, DE, WEST o híbrido, ya visible para todos. */
  dinastia: DinastiaLE | null;
  esRey: boolean;
  /**
   * Marcado como muerto: se pinta apagado, pero sigue abriendo la ficha y
   * contando para "Siguiente".
   */
  muerto: boolean;
}

/**
 * Forma sobre la que se reparten los asientos. Cada eje eleva |cos| / |sin| a un
 * exponente: 1 = elipse, menos de 1 = más "cuadrada" en ese eje (los asientos
 * de las diagonales se acercan al borde), más de 1 = más "rombo".
 */
export interface FormaMesa {
  exponenteX: number;
  exponenteY: number;
}

/**
 * Móvil en vertical: pantalla alta y estrecha, las esquinas quedaban vacías con
 * una elipse. Sólo se empujan hacia fuera los asientos en horizontal.
 */
export const FORMA_MESA_VERTICAL: FormaMesa = { exponenteX: 0.75, exponenteY: 1 };

/**
 * Móvil en horizontal: sobra ancho y falta alto, y los asientos son altos (ilustración
 * 3:4). Con 10 jugadores los dos asientos de cada lateral comparten columna, así
 * que hay que separarlos en vertical (exponenteY bajo los lleva hacia los
 * extremos); y los de las diagonales se meten un poco (exponenteX > 1) para no
 * pisar al lateral de su lado.
 */
export const FORMA_MESA_HORIZONTAL: FormaMesa = { exponenteX: 1.7, exponenteY: 0.38 };

function conExponente(valor: number, exponente: number): number {
  return Math.sign(valor) * Math.abs(valor) ** exponente;
}

/**
 * Posición de un asiento en % del tablero, para usarla así en TableroMesa:
 * `left: x%; top: y%; transform: translate(-x%, -y%)`.
 *
 * El `translate` en % se mide sobre el propio asiento, así que con x = 0 el borde
 * izquierdo del asiento toca el borde del tablero, con x = 100 lo hace el derecho,
 * y con x = 50 está centrado (igual en y). Por eso el reparto llena todo el
 * tablero sea cual sea el tamaño real del asiento, sin tener que conocerlo.
 */
export function posicionAsiento(
  indice: number,
  total: number,
  indicePerspectiva: number | null = null,
  forma: FormaMesa = FORMA_MESA_VERTICAL
): { x: number; y: number } {
  const indiceRelativo =
    indicePerspectiva === null
      ? indice
      : (indice - indicePerspectiva + total) % total;
  const angulo =
    (indicePerspectiva === null ? -Math.PI / 2 : Math.PI / 2) -
    (2 * Math.PI * indiceRelativo) / total;
  return {
    x: 50 + 50 * conExponente(Math.cos(angulo), forma.exponenteX),
    y: 50 + 50 * conExponente(Math.sin(angulo), forma.exponenteY),
  };
}

/** Añade `?ficha=<excelId>` (la ficha abierta) conservando el resto del search. */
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
 * Dada la mesa ya orientada (asientos en orden de juego) y la carta de la ficha
 * abierta, devuelve la `excelIdPersonaje` del siguiente asiento navegable en
 * orden circular, saltando los asientos sin carta visible
 * (`excelIdPersonaje === null`: pendientes, sin revelar y stealth).
 *
 * El punto de partida es el primer asiento cuyo `excelIdPersonaje` coincide con
 * `excelIdActual`. El siguiente asiento puede tener la misma carta (dos
 * jugadores con el mismo personaje): es un salto válido a otra posición de la
 * mesa. Sólo se devuelve `null` cuando no hay ningún OTRO asiento navegable al
 * que ir: la carta actual no está en la mesa, o es el único asiento con carta.
 */
export function siguienteExcelIdFicha(
  asientos: AsientoMesa[],
  excelIdActual: number
): number | null {
  return otroExcelIdFicha(asientos, excelIdActual, 1);
}

/**
 * "Anterior": lo mismo que `siguienteExcelIdFicha`, recorriendo la mesa hacia
 * atrás (desde el primer asiento, el último con carta).
 */
export function anteriorExcelIdFicha(
  asientos: AsientoMesa[],
  excelIdActual: number
): number | null {
  return otroExcelIdFicha(asientos, excelIdActual, -1);
}

function otroExcelIdFicha(
  asientos: AsientoMesa[],
  excelIdActual: number,
  sentido: 1 | -1
): number | null {
  const total = asientos.length;
  const indicePartida = asientos.findIndex(
    (asiento) => asiento.excelIdPersonaje === excelIdActual
  );
  if (indicePartida < 0) return null;

  for (let paso = 1; paso < total; paso += 1) {
    const indice = (indicePartida + sentido * paso + total) % total;
    const fila = asientos[indice].excelIdPersonaje;
    if (fila !== null) return fila;
  }
  return null;
}

/**
 * Las cartas del carrusel (mesa automática) con las que se abrió la ficha,
 * sacadas del estado de la navegación (`history.state.carrusel`), o null si no
 * hay o no tienen la forma esperada. Ese estado sobrevive a una recarga y lo
 * puede haber escrito otra versión de la web: ante cualquier duda, null, y
 * "Siguiente" recorre la mesa como siempre. Sin repetidos, en su orden.
 */
export function leerCarruselDeEstado(estado: unknown): number[] | null {
  if (typeof estado !== "object" || estado === null) return null;
  const carrusel = (estado as Record<string, unknown>).carrusel;
  if (!Array.isArray(carrusel)) return null;
  if (!carrusel.every((id) => Number.isSafeInteger(id) && (id as number) > 0)) return null;
  return Array.from(new Set(carrusel as number[]));
}

/**
 * La carta que sigue a `excelIdActual` en el carrusel, en bucle (tras la
 * última, la primera). Null si no hay otra a la que ir (una sola carta) o si
 * la actual no está en la lista: entonces "Siguiente" recorre la mesa.
 */
export function siguienteEnCarrusel(ids: readonly number[], excelIdActual: number): number | null {
  const indice = ids.indexOf(excelIdActual);
  if (indice < 0 || ids.length < 2) return null;
  return ids[(indice + 1) % ids.length];
}

/** "Anterior" en el carrusel: la carta de antes, en bucle (antes de la primera, la última). */
export function anteriorEnCarrusel(ids: readonly number[], excelIdActual: number): number | null {
  const indice = ids.indexOf(excelIdActual);
  if (indice < 0 || ids.length < 2) return null;
  return ids[(indice - 1 + ids.length) % ids.length];
}

export function quitarExcelIdFicha(search: string): string {
  const parametros = new URLSearchParams(search);
  parametros.delete("ficha");
  const resultado = parametros.toString();
  return resultado ? `?${resultado}` : "";
}
