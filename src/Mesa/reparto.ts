import type { Personaje } from "../data/types";
import { rangoSugerido } from "../Ranking/personajes";

/*
 * Los mazos de la mesa con reparto automático. Los baraja el navegador del
 * host al crear la mesa (la base de datos no tiene el catálogo del Excel) y
 * la base de datos reparte desde arriba, bajo el bloqueo de la mesa, a medida
 * que cada jugador se identifica (BD/migration/pg/29_mesas_reparto.sql).
 *
 *   * Mazo general: las cartas del tramo del nivel de la partida (las mismas
 *     que el selector sugiere primero, `rangoSugerido`) sin nada en
 *     "Práctico offline", barajadas con el peso de dinastías.
 *   * Mazo de reyes: las de ese mismo conjunto con isRuler, barajadas sin
 *     peso (decisión del cliente). También están en el mazo general, como
 *     offline, donde cada carta de rey tiene una copia en cada mazo.
 */

/** Las cuatro dinastías que se igualan entre sí al repartir. */
export const DINASTIAS_IGUALADAS: readonly string[] = ["WEI", "WU", "QUN", "SHU"];

/** Un número entre 0 (incluido) y 1 (excluido), como Math.random. */
export type Aleatorio = () => number;

const claveDinastia = (d: string | null | undefined): string => (d ?? "").trim().toUpperCase();

/**
 * Las cartas que pueden salir en una partida de `nivel`: del tramo sugerido,
 * con excelID y con "Práctico offline" vacío.
 */
export function cartasElegibles(catalogo: readonly Personaje[], nivel: number): Personaje[] {
  const { desde, hasta } = rangoSugerido(nivel);
  return catalogo.filter(
    (p) =>
      typeof p.excelId === "number" &&
      p.nivel >= desde &&
      p.nivel <= hasta &&
      !p.practicoOffline
  );
}

/**
 * La probabilidad con que debe salir cada dinastía: WEI, WU, QUN y SHU se
 * igualan a la media de sus proporciones (sólo las que haya), y el resto
 * (LE, JIN, las mixtas como "JIN / WEI"...) conserva la suya. Ejemplo del
 * cliente: LE 4 %, QUN 23, SHU 24, WEI 27, WU 22 -> LE 4 % y 24 % cada una.
 */
export function probabilidadesDinastia(
  cartas: readonly Pick<Personaje, "dinastia">[]
): Map<string, number> {
  const cuenta = new Map<string, number>();
  for (const c of cartas) {
    const d = claveDinastia(c.dinastia);
    cuenta.set(d, (cuenta.get(d) ?? 0) + 1);
  }
  const total = cartas.length;
  const probabilidades = new Map<string, number>();
  if (total === 0) return probabilidades;
  const igualadas = DINASTIAS_IGUALADAS.filter((d) => cuenta.has(d));
  const media =
    igualadas.reduce((suma, d) => suma + (cuenta.get(d) ?? 0), 0) / total / (igualadas.length || 1);
  cuenta.forEach((n, d) => {
    probabilidades.set(d, igualadas.includes(d) ? media : n / total);
  });
  return probabilidades;
}

/** Fisher–Yates. */
export function barajar<T>(elementos: readonly T[], aleatorio: Aleatorio): T[] {
  const copia = [...elementos];
  for (let i = copia.length - 1; i > 0; i -= 1) {
    const j = Math.floor(aleatorio() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

/**
 * Barajado ponderado (Efraimidis–Spirakis): cada elemento recibe la clave
 * u^(1/peso) y se ordena de mayor a menor. Robar desde arriba equivale a
 * sacar sin reemplazo con probabilidad proporcional al peso.
 */
export function barajarPonderado<T>(
  elementos: readonly T[],
  peso: (e: T) => number,
  aleatorio: Aleatorio
): T[] {
  return elementos
    .map((e) => {
      const w = peso(e);
      // 1 - u para que u = 0 (posible en Math.random) no dé clave 0 con todo.
      const u = 1 - aleatorio();
      return { e, clave: w > 0 ? Math.log(u) / w : Number.NEGATIVE_INFINITY };
    })
    .sort((a, b) => b.clave - a.clave)
    .map((x) => x.e);
}

export interface MazosMesa {
  /** excelID, de arriba abajo. */
  mazo: number[];
  mazoRey: number[];
}

/** Los dos mazos de una mesa con reparto automático de `nivel`. */
export function mazosParaMesa(
  catalogo: readonly Personaje[],
  nivel: number,
  aleatorio: Aleatorio = Math.random
): MazosMesa {
  const elegibles = cartasElegibles(catalogo, nivel);
  const probabilidades = probabilidadesDinastia(elegibles);
  const cuenta = new Map<string, number>();
  for (const c of elegibles) {
    const d = claveDinastia(c.dinastia);
    cuenta.set(d, (cuenta.get(d) ?? 0) + 1);
  }
  // El peso de cada carta: la probabilidad de su dinastía repartida entre las
  // cartas de esa dinastía.
  const mazo = barajarPonderado(
    elegibles,
    (c) => {
      const d = claveDinastia(c.dinastia);
      return (probabilidades.get(d) ?? 0) / (cuenta.get(d) ?? 1);
    },
    aleatorio
  ).map((c) => c.excelId as number);
  const mazoRey = barajar(
    elegibles.filter((c) => c.esRuler),
    aleatorio
  ).map((c) => c.excelId as number);
  return { mazo, mazoRey };
}
