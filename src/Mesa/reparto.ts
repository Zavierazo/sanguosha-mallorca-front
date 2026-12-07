import type { Personaje } from "../data/types";
import { cartasDelMazo } from "../data/mazos";
import { rangoSugerido } from "../Ranking/personajes";

/*
 * Los mazos de la mesa con reparto automático. Los baraja el navegador del
 * host al crear la mesa (y al reiniciarla), porque la base de datos no tiene
 * el catálogo del Excel. La base de datos reparte desde arriba, bajo el
 * bloqueo de la mesa: al rey al identificarse y al resto al poner su rol
 * (BD/migration/pg/34_mesas_rol_offline.sql).
 *
 *   * Mazo general: las cartas del tramo del nivel de la partida (las mismas
 *     que el selector sugiere primero, `rangoSugerido`) del mazo de la mesa
 *     (IMPRESO) y sin nada en "Práctico offline" (../data/mazos.ts),
 *     barajadas con el peso de dinastías.
 *   * Mazo de reyes: las de ese mismo conjunto con isRuler, barajadas sin
 *     peso (decisión del cliente). También están en el mazo general, como
 *     offline, donde cada carta de rey tiene una copia en cada mazo.
 *
 * Las dinastías híbridas ("QUN&SHU", "JIN / WEI", "LE&WEI") no tienen peso
 * propio: cada una cuenta como una carta más de la de sus dos dinastías que
 * tenga MENOS cartas puras en el conjunto elegible (`resolverDinastias`), y a
 * partir de ahí sigue la regla de esa dinastía.
 */

/** Las cuatro dinastías que se igualan entre sí al repartir. */
export const DINASTIAS_IGUALADAS: readonly string[] = ["WEI", "WU", "QUN", "SHU"];

/** Un número entre 0 (incluido) y 1 (excluido), como Math.random. */
export type Aleatorio = () => number;

const claveDinastia = (d: string | null | undefined): string => (d ?? "").trim().toUpperCase();

/**
 * Las cartas que pueden salir en una partida de `nivel` con el mazo `impreso`
 * (null: "Todos"): las mismas que ofrecen los selectores de la mesa
 * (`cartasDelMazo`: del mazo y prácticas offline), sólo las del tramo sugerido.
 */
export function cartasElegibles(
  catalogo: readonly Personaje[],
  nivel: number,
  impreso: string | null
): Personaje[] {
  const { desde, hasta } = rangoSugerido(nivel);
  return cartasDelMazo(catalogo, impreso).filter((p) => p.nivel >= desde && p.nivel <= hasta);
}

/**
 * Las dos dinastías de una híbrida ("QUN&SHU", "qun & shu", "JIN / WEI"), en
 * el orden escrito y normalizadas; null si la celda no es una híbrida de
 * exactamente dos partes no vacías (entonces se trata tal cual).
 */
export function separarHibrida(dinastia: string | null | undefined): [string, string] | null {
  const partes = claveDinastia(dinastia).split(/[&/]/).map((p) => p.trim());
  if (partes.length !== 2 || partes.some((p) => p === "")) return null;
  return [partes[0], partes[1]];
}

/**
 * La dinastía con que cuenta cada carta al repartir, en el mismo orden que
 * `cartas`. Las puras, la suya. Cada híbrida, la de sus dos dinastías con
 * menos cartas PURAS en `cartas` (las híbridas no suman al decidir; una sin
 * ninguna pura cuenta 0 y se la lleva). Empate: al azar con `aleatorio`.
 * Compiten las dos sean cuales sean, también JIN o LE (decisión del cliente).
 */
export function resolverDinastias(
  cartas: readonly Pick<Personaje, "dinastia">[],
  aleatorio: Aleatorio
): string[] {
  const puras = new Map<string, number>();
  for (const c of cartas) {
    const hibrida = separarHibrida(c.dinastia);
    if (hibrida && hibrida[0] !== hibrida[1]) continue;
    const d = hibrida ? hibrida[0] : claveDinastia(c.dinastia);
    puras.set(d, (puras.get(d) ?? 0) + 1);
  }
  return cartas.map((c) => {
    const hibrida = separarHibrida(c.dinastia);
    if (!hibrida) return claveDinastia(c.dinastia);
    const [a, b] = hibrida;
    if (a === b) return a;
    const na = puras.get(a) ?? 0;
    const nb = puras.get(b) ?? 0;
    if (na !== nb) return na < nb ? a : b;
    return aleatorio() < 0.5 ? a : b;
  });
}

/**
 * La probabilidad con que debe salir cada dinastía: WEI, WU, QUN y SHU se
 * igualan a la media de sus proporciones (sólo las que haya), y el resto
 * (LE, JIN, vacía...) conserva la suya. Ejemplo del cliente: LE 4 %, QUN 23,
 * SHU 24, WEI 27, WU 22 -> LE 4 % y 24 % cada una. Espera las dinastías ya
 * resueltas (`resolverDinastias`): una híbrida sin resolver contaría como
 * una dinastía más del resto.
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

/**
 * Los dos mazos de una mesa con reparto automático de `nivel` con las cartas
 * impresas de `impreso` (null: "Todos").
 */
export function mazosParaMesa(
  catalogo: readonly Personaje[],
  nivel: number,
  impreso: string | null,
  aleatorio: Aleatorio = Math.random
): MazosMesa {
  const elegibles = cartasElegibles(catalogo, nivel, impreso);
  // Las híbridas ya asignadas a una de sus dos dinastías.
  const efectivas = resolverDinastias(elegibles, aleatorio);
  const conDinastia = elegibles.map((c, i) => ({ c, d: efectivas[i] }));
  const probabilidades = probabilidadesDinastia(efectivas.map((d) => ({ dinastia: d })));
  const cuenta = new Map<string, number>();
  for (const d of efectivas) cuenta.set(d, (cuenta.get(d) ?? 0) + 1);
  // El peso de cada carta: la probabilidad de su dinastía repartida entre las
  // cartas de esa dinastía.
  const mazo = barajarPonderado(
    conDinastia,
    ({ d }) => (probabilidades.get(d) ?? 0) / (cuenta.get(d) ?? 1),
    aleatorio
  ).map(({ c }) => c.excelId);
  const mazoRey = barajar(
    elegibles.filter((c) => c.esRuler),
    aleatorio
  ).map((c) => c.excelId);
  return { mazo, mazoRey };
}
