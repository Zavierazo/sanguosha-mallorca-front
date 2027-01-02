import type { Personaje } from "./types";

/*
 * El mazo de la mesa: qué cartas tiene impresas quien organiza (columna
 * Impreso_Por del Excel). Decide las cartas que se ofrecen en los tres sitios donde
 * se elige personaje, que tienen que coincidir (decisión del cliente):
 *
 *   * el modal de la ronda (RankingModal, campo Personaje);
 *   * "Tu personaje" de la Mesa compartida (PanelMesaCompartida);
 *   * las manos de la mesa con reparto automático (../Mesa/reparto.ts), que
 *     además se quedan en el tramo del nivel de la partida.
 *
 * En los dos selectores sigue habiendo "Otros niveles" (un jugador puede tener
 * la carta impresa con otro wgt que el del Excel), pero sólo con cartas de este
 * conjunto. Las no prácticas offline no salen nunca, tampoco con "Todos".
 *
 * Sólo importa tipos: lo usa el navegador, y ./personajes.ts (el lector del
 * Excel) arrastraría read-excel-file.
 */

export type CartaDeMazo = Pick<Personaje, "practicoOffline" | "impreso">;

/** Como el citext de la BD: sin espacios a los lados y sin mayúsculas. */
const clave = (nombre: string): string => nombre.trim().toLowerCase();

/** Se pide en cada render (desplegable, mazoEfectivo): una vez por catálogo. */
const cacheNombres = new WeakMap<readonly CartaDeMazo[], string[]>();

/**
 * Los mazos que hay en el catálogo, para el desplegable: cada nombre con la
 * grafía de la primera carta en que aparece, en orden alfabético.
 */
export function nombresDeMazos(catalogo: readonly CartaDeMazo[]): string[] {
  let nombres = cacheNombres.get(catalogo);
  if (!nombres) {
    nombres = calcularNombres(catalogo);
    cacheNombres.set(catalogo, nombres);
  }
  return nombres;
}

function calcularNombres(catalogo: readonly CartaDeMazo[]): string[] {
  const porClave = new Map<string, string>();
  for (const carta of catalogo) {
    for (const nombre of carta.impreso ?? []) {
      const k = clave(nombre);
      if (k && !porClave.has(k)) porClave.set(k, nombre.trim());
    }
  }
  return [...porClave.values()].sort((a, b) => a.localeCompare(b, "es"));
}

/** La carta se ofrece con el mazo `mazo` (null: "Todos"). */
export function cartaEnMazo(carta: CartaDeMazo, mazo: string | null): boolean {
  if (carta.practicoOffline) return false;
  if (mazo === null) return true;
  const k = clave(mazo);
  return (carta.impreso ?? []).some((nombre) => clave(nombre) === k);
}

/*
 * Por la identidad del catálogo y por mazo: el selector guarda sus sugerencias
 * en caché por la identidad del array que recibe
 * (sugerenciasPersonajeCompartidas), así que el mismo mazo tiene que dar
 * siempre el mismo array. Un `filter` en cada render las volvería a ordenar.
 */
const cache = new WeakMap<readonly CartaDeMazo[], Map<string, readonly CartaDeMazo[]>>();
/** La clave de caché de "Todos": no puede chocar con un nombre (se recortan). */
const TODOS = " todos";

/** Las cartas que se ofrecen con el mazo `mazo` (null: "Todos"), siempre el mismo array. */
export function cartasDelMazo<T extends CartaDeMazo>(
  catalogo: readonly T[],
  mazo: string | null
): T[] {
  let porMazo = cache.get(catalogo);
  if (!porMazo) {
    porMazo = new Map();
    cache.set(catalogo, porMazo);
  }
  const k = mazo === null ? TODOS : clave(mazo);
  let cartas = porMazo.get(k) as T[] | undefined;
  if (!cartas) {
    cartas = catalogo.filter((carta) => cartaEnMazo(carta, mazo));
    porMazo.set(k, cartas);
  }
  return cartas;
}

export interface MazoEfectivo {
  /** El mazo con la grafía del catálogo, o null ("Todos"). */
  mazo: string | null;
  /**
   * Se pidió un mazo que este catálogo no tiene (se quitó del Excel, o el móvil
   * tiene una lista vieja): se usa "Todos".
   */
  desconocido: boolean;
}

/**
 * El mazo que se usa de verdad. Sin catálogo no se puede comprobar y se deja
 * tal cual (los selectores están deshabilitados hasta que llega).
 */
export function mazoEfectivo(
  catalogo: readonly CartaDeMazo[] | null,
  mazo: string | null
): MazoEfectivo {
  if (mazo === null || !mazo.trim()) return { mazo: null, desconocido: false };
  if (catalogo === null) return { mazo: mazo.trim(), desconocido: false };
  const k = clave(mazo);
  const encontrado = nombresDeMazos(catalogo).find((nombre) => clave(nombre) === k);
  return encontrado ? { mazo: encontrado, desconocido: false } : { mazo: null, desconocido: true };
}
