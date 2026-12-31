import type { Personaje } from "../../data";

/**
 * Agregación de /estadisticas/personajes.
 *
 * La base de datos (`fn_personajes_por_jugador`, BD/migration/pg/30) devuelve
 * una fila por jugador, carta y rol; aquí se suma. Decisiones del cliente:
 *
 * - Se agrupa por CARTA (`personaje_id`, una fila de `personajes`), no por
 *   nombre: dos expansiones de la misma figura van por separado.
 * - Win-rate = ganadas / partidas con esa carta. El mínimo de partidas (campo
 *   de la página) se aplica al total de la carta, no a cada rol: las columnas
 *   de rol se enseñan siempre, con su recuento al lado.
 * - Orden del top y del "mejor win-rate": win-rate, luego más partidas, luego
 *   nombre. Se corta en N aunque haya empate en el último puesto.
 * - "Más jugado": más partidas, luego más ganadas, luego nombre.
 * - La tabla por jugador sólo lleva a los activos; el top, a todos.
 * - El desglose de un jugador (`desgloseJugador`) repite los dos criterios de
 *   la tabla con 10 cartas por lista (o todas, con «Ver todas») y el mismo
 *   mínimo: «todas» en el win-rate son las que llegan al mínimo.
 */

export type Rol = "R" | "L" | "V" | "A";
export const ROLES: readonly Rol[] = ["R", "L", "V", "A"];

/** Una fila de `fn_personajes_por_jugador`. */
export interface FilaPersonajeJugador {
  jugador: string;
  personaje_id: number;
  excel_id: number | null;
  nombre: string;
  servidor: string | null;
  expansion: string | null;
  version: string | null;
  rol: string;
  partidas: number;
  ganadas: number;
  activo: boolean;
}

export interface Recuento {
  partidas: number;
  ganadas: number;
}

export interface EstadisticaCarta extends Recuento {
  personajeId: number;
  excelId: number | null;
  nombre: string;
  servidor: string | null;
  expansion: string | null;
  version: string | null;
  /** Null = esa carta nunca se ha jugado con ese rol. */
  porRol: Record<Rol, Recuento | null>;
}

export interface EstadisticaJugador {
  jugador: string;
  masJugado: EstadisticaCarta;
  /** Null si ninguna de sus cartas llega al mínimo de partidas. */
  mejorWinrate: EstadisticaCarta | null;
}

const esRol = (rol: string): rol is Rol => (ROLES as readonly string[]).includes(rol);

const porNombre = (a: EstadisticaCarta, b: EstadisticaCarta) =>
  a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" }) ||
  a.personajeId - b.personajeId;

/**
 * Mayor win-rate primero. Se compara en cruz (g1·p2 frente a g2·p1) para no
 * depender de la coma flotante: 1/3 y 2/6 tienen que empatar.
 */
const porWinrate = (a: EstadisticaCarta, b: EstadisticaCarta) =>
  b.ganadas * a.partidas - a.ganadas * b.partidas ||
  b.partidas - a.partidas ||
  porNombre(a, b);

const porMasJugado = (a: EstadisticaCarta, b: EstadisticaCarta) =>
  b.partidas - a.partidas || b.ganadas - a.ganadas || porNombre(a, b);

/** Suma las filas (de uno o varios jugadores) por carta, con su desglose por rol. */
function sumarPorCarta(filas: readonly FilaPersonajeJugador[]): EstadisticaCarta[] {
  const cartas = new Map<number, EstadisticaCarta>();
  for (const f of filas) {
    let c = cartas.get(f.personaje_id);
    if (!c) {
      c = {
        personajeId: f.personaje_id,
        excelId: f.excel_id,
        nombre: f.nombre,
        servidor: f.servidor,
        expansion: f.expansion,
        version: f.version,
        partidas: 0,
        ganadas: 0,
        porRol: { R: null, L: null, V: null, A: null },
      };
      cartas.set(f.personaje_id, c);
    }
    c.partidas += f.partidas;
    c.ganadas += f.ganadas;
    // Un rol desconocido cuenta en el total pero no tiene columna. La BD sólo
    // tiene R/V/L/A (lo comprueba BD/test/ensayo_30_personajes_stats.sql).
    if (esRol(f.rol)) {
      const r = c.porRol[f.rol] ?? { partidas: 0, ganadas: 0 };
      r.partidas += f.partidas;
      r.ganadas += f.ganadas;
      c.porRol[f.rol] = r;
    }
  }
  return Array.from(cartas.values());
}

/** Las `n` cartas con mejor win-rate entre las que llegan a `minimo` partidas. */
export function topWinrate(
  filas: readonly FilaPersonajeJugador[],
  minimo: number,
  n = 10
): EstadisticaCarta[] {
  return sumarPorCarta(filas)
    .filter((c) => c.partidas >= minimo)
    .sort(porWinrate)
    .slice(0, n);
}

export interface CartaBuscada {
  /** Null si nadie ha jugado esta carta. */
  carta: EstadisticaCarta | null;
  /** Su puesto (desde 1) en el ranking de win-rate; null si no llega al mínimo. */
  puesto: number | null;
  /** Cuántas cartas entran en el ranking (llegan al mínimo), contándola a ella. */
  total: number;
}

/**
 * La carta que se busca en la página, por su `excelID` del Excel.
 *
 * El top agrupa por `personaje_id` (la fila de `personajes`), pero varias
 * filas pueden compartir `excel_id`: si el Excel cambia un campo de la clave,
 * la siguiente partida crea otra fila (BD, script 28). Lo que se elige en el
 * buscador es la carta del Excel, así que aquí se suman todas; los datos que
 * se enseñan (expansión, versión) son los de la fila más reciente.
 *
 * El puesto se cuenta en el ranking de `topWinrate` (mismo mínimo y mismo
 * orden), con esta carta ya sumada en lugar de sus filas sueltas.
 */
export function estadisticaDeCarta(
  filas: readonly FilaPersonajeJugador[],
  excelId: number,
  minimo: number
): CartaBuscada {
  const suyas = filas.filter((f) => f.excel_id === excelId);
  const resto = sumarPorCarta(filas.filter((f) => f.excel_id !== excelId));
  let carta: EstadisticaCarta | null = null;
  if (suyas.length > 0) {
    const reciente = suyas.reduce((a, b) => (b.personaje_id > a.personaje_id ? b : a));
    [carta] = sumarPorCarta(
      suyas.map((f) => ({
        ...f,
        personaje_id: reciente.personaje_id,
        nombre: reciente.nombre,
        servidor: reciente.servidor,
        expansion: reciente.expansion,
        version: reciente.version,
      }))
    );
  }
  const ranking = (carta ? [...resto, carta] : resto)
    .filter((c) => c.partidas >= minimo)
    .sort(porWinrate);
  const indice = carta ? ranking.indexOf(carta) : -1;
  return { carta, puesto: indice >= 0 ? indice + 1 : null, total: ranking.length };
}

/** Para cada jugador activo, su carta más jugada y la de mejor win-rate. */
export function porJugador(
  filas: readonly FilaPersonajeJugador[],
  minimo: number
): EstadisticaJugador[] {
  const porJ = new Map<string, FilaPersonajeJugador[]>();
  for (const f of filas) {
    if (!f.activo) continue;
    const lista = porJ.get(f.jugador);
    if (lista) lista.push(f);
    else porJ.set(f.jugador, [f]);
  }
  return Array.from(porJ.entries())
    .map(([jugador, suyas]) => {
      const cartas = sumarPorCarta(suyas);
      const masJugado = [...cartas].sort(porMasJugado)[0];
      const validas = cartas.filter((c) => c.partidas >= minimo).sort(porWinrate);
      return { jugador, masJugado, mejorWinrate: validas[0] ?? null };
    })
    .sort((a, b) => a.jugador.localeCompare(b.jugador, "es", { sensitivity: "base" }));
}

export interface DesgloseJugador {
  /** Por partidas, con el criterio de la columna «Más jugado». */
  masJugadas: EstadisticaCarta[];
  /** Sólo cartas con al menos `minimo` partidas, con el criterio de «Mejor win-rate». */
  mejorWinrate: EstadisticaCarta[];
  /** Cuántas cartas tendría `masJugadas` sin cortar: todas las que ha jugado. */
  totalMasJugadas: number;
  /** Cuántas tendría `mejorWinrate` sin cortar: las que llegan al mínimo. */
  totalMejorWinrate: number;
}

/**
 * El desglose de un jugador: sus `n` cartas más jugadas y sus `n` de mejor
 * win-rate (`n = Infinity` para todas; el botón «Ver todas» de la página).
 * Usa los mismos criterios de orden que `porJugador`, así que la primera de
 * cada lista es la que la tabla enseña para ese jugador, y el orden no
 * depende de `n`. El nombre se compara tal cual: sale de las propias filas
 * (ver `buscarJugador`).
 */
export function desgloseJugador(
  filas: readonly FilaPersonajeJugador[],
  jugador: string,
  minimo: number,
  n = 10
): DesgloseJugador {
  const cartas = sumarPorCarta(filas.filter((f) => f.jugador === jugador));
  const masJugadas = [...cartas].sort(porMasJugado);
  const mejorWinrate = cartas.filter((c) => c.partidas >= minimo).sort(porWinrate);
  return {
    masJugadas: masJugadas.slice(0, n),
    mejorWinrate: mejorWinrate.slice(0, n),
    totalMasJugadas: masJugadas.length,
    totalMejorWinrate: mejorWinrate.length,
  };
}

/**
 * El nombre, tal como sale en la tabla, del jugador que pide la URL. Sin
 * distinguir mayúsculas, como `jugadores.nombre` (citext). Null si no está.
 */
export function buscarJugador(
  jugadores: readonly Pick<EstadisticaJugador, "jugador">[],
  pedido: string | null
): string | null {
  if (pedido === null) return null;
  const clave = pedido.trim().toLowerCase();
  return jugadores.find((j) => j.jugador.toLowerCase() === clave)?.jugador ?? null;
}

/** Índice del catálogo del Excel para encontrar la carta de una estadística. */
export interface IndiceCatalogo {
  porExcelId: Map<number, Personaje>;
  /** Nombre en minúsculas -> primera carta del Excel con ese nombre. */
  porNombre: Map<string, Personaje>;
}

export function indexarCatalogo(catalogo: readonly Personaje[]): IndiceCatalogo {
  const porExcelId = new Map<number, Personaje>();
  const porNombre = new Map<string, Personaje>();
  for (const p of catalogo) {
    porExcelId.set(p.excelId, p);
    const clave = p.nombre.trim().toLowerCase();
    if (!porNombre.has(clave)) porNombre.set(clave, p);
  }
  return { porExcelId, porNombre };
}

/**
 * La carta del Excel de una estadística, para la imagen y el enlace a la ficha.
 * Por `excel_id`; si es NULL o ya no está en el Excel (29 de 189 cartas
 * guardadas al aplicar el script 28 no casaban), la primera del Excel con el
 * mismo nombre, sin distinguir mayúsculas. Null si tampoco.
 */
export function resolverCarta(
  carta: Pick<EstadisticaCarta, "excelId" | "nombre">,
  indice: IndiceCatalogo
): Personaje | null {
  if (carta.excelId !== null) {
    const exacta = indice.porExcelId.get(carta.excelId);
    if (exacta) return exacta;
  }
  return indice.porNombre.get(carta.nombre.trim().toLowerCase()) ?? null;
}

/** "60 %"; redondeado al entero. */
export function fmtPorcentaje(r: Recuento): string {
  return r.partidas === 0 ? "—" : `${Math.round((100 * r.ganadas) / r.partidas)} %`;
}
