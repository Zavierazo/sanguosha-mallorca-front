/**
 * Los filtros de /estadisticas/personajes viven en la URL:
 * `?jugador=Arcan&meses=12&minimo=5&todas=1&personaje=123`.
 *
 * Motivo: cada carta enlaza a su ficha (/mesa?ficha=…) y al volver la página
 * se monta de nuevo. Con los filtros en memoria volvían a 3 y 3 y el desglose
 * abierto se cerraba; con ellos en la URL, volver deja todo como estaba y un
 * enlace compartido enseña lo mismo. Los valores por defecto no se escriben,
 * para que la URL normal quede limpia.
 */

export const MESES_POR_DEFECTO = 3;
export const MINIMO_POR_DEFECTO = 3;
export const MESES_MIN = 1;
export const MESES_MAX = 120;
export const MINIMO_MIN = 1;
export const MINIMO_MAX = 50;

export interface FiltrosPersonajes {
  /** Tal como viene en la URL; la página lo casa con la tabla sin mayúsculas. */
  jugador: string | null;
  meses: number;
  minimo: number;
  /**
   * «Ver todas» en el desglose del jugador abierto (`todas=1`). Un solo
   * parámetro para las dos listas. Sin jugador no hay nada que desplegar, así
   * que se lee como false.
   */
  todas: boolean;
  /**
   * `excelID` de la carta elegida en el buscador, o null. Que exista en el
   * catálogo lo comprueba la página (un id que ya no está se ignora).
   */
  personaje: number | null;
}

/** Entero dentro de [min, max]; lo que no es un entero da el defecto. */
export function acotar(valor: string | null, min: number, max: number, defecto: number): number {
  if (valor === null || !/^\s*-?\d+\s*$/.test(valor)) return defecto;
  return Math.max(min, Math.min(max, parseInt(valor, 10)));
}

/** Un `excelID` válido (entero de 1 a 2.147.483.647, columna integer) o null. */
function leerExcelId(valor: string | null): number | null {
  if (valor === null || !/^\d{1,10}$/.test(valor.trim())) return null;
  const n = parseInt(valor, 10);
  return n >= 1 && n <= 2147483647 ? n : null;
}

export function leerFiltros(search: string): FiltrosPersonajes {
  const p = new URLSearchParams(search);
  const jugador = p.get("jugador")?.trim() || null;
  return {
    jugador,
    meses: acotar(p.get("meses"), MESES_MIN, MESES_MAX, MESES_POR_DEFECTO),
    minimo: acotar(p.get("minimo"), MINIMO_MIN, MINIMO_MAX, MINIMO_POR_DEFECTO),
    todas: jugador !== null && p.get("todas") === "1",
    personaje: leerExcelId(p.get("personaje")),
  };
}

/**
 * El search con los cambios aplicados. Un valor por defecto (o `jugador`
 * null) quita el parámetro; los parámetros ajenos se conservan.
 */
export function conFiltros(search: string, cambios: Partial<FiltrosPersonajes>): string {
  const p = new URLSearchParams(search);
  const poner = (clave: string, valor: string | null) => {
    if (valor === null) p.delete(clave);
    else p.set(clave, valor);
  };
  if ("jugador" in cambios) poner("jugador", cambios.jugador?.trim() || null);
  if (cambios.meses !== undefined)
    poner("meses", cambios.meses === MESES_POR_DEFECTO ? null : String(cambios.meses));
  if (cambios.minimo !== undefined)
    poner("minimo", cambios.minimo === MINIMO_POR_DEFECTO ? null : String(cambios.minimo));
  if (cambios.todas !== undefined) poner("todas", cambios.todas ? "1" : null);
  if ("personaje" in cambios)
    poner("personaje", cambios.personaje == null ? null : String(cambios.personaje));
  const texto = p.toString();
  return texto ? `?${texto}` : "";
}
