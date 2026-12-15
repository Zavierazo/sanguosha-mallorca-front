import {
  PROPIETARIOS,
  TIPOS_JUEGO,
  UIS_JUEGO,
  type Juego,
  type TipoJuego,
  type UiJuego,
} from "./juegos";

/**
 * Los filtros de /juegos y el juego abierto viven en la URL:
 * `/juegos?tipo=oficial&ui=Nueva&precio=menos20&personajes=150a300&propietario=Qtus&ocultarSuperados=1&juego=sgs-ol`.
 *
 * Así un enlace puede ser "los oficiales de menos de 20 €" o un juego
 * concreto, y recargar no pierde nada. "Todos" (null) no se escribe, y un
 * valor desconocido se lee como "Todos".
 */

// Sin tramo «Gratis» (decisión del cliente, 2026-12-16): un juego de 0 €
// entra en «Menos de 20 €», y el viejo ?precio=gratis se lee como Todos.
export const TRAMOS_PRECIO = [
  { id: "menos20", nombre: "Menos de 20 €", cumple: (p: number) => p >= 0 && p < 20 },
  { id: "20a50", nombre: "De 20 a 50 €", cumple: (p: number) => p >= 20 && p <= 50 },
  { id: "mas50", nombre: "Más de 50 €", cumple: (p: number) => p > 50 },
] as const;
export type TramoPrecio = (typeof TRAMOS_PRECIO)[number]["id"];

export const TRAMOS_PERSONAJES = [
  { id: "menos150", nombre: "Menos de 150", cumple: (n: number) => n < 150 },
  { id: "150a300", nombre: "De 150 a 300", cumple: (n: number) => n >= 150 && n <= 300 },
  { id: "300a500", nombre: "De 301 a 500", cumple: (n: number) => n > 300 && n <= 500 },
  { id: "mas500", nombre: "Más de 500", cumple: (n: number) => n > 500 },
] as const;
export type TramoPersonajes = (typeof TRAMOS_PERSONAJES)[number]["id"];

export interface FiltrosJuegos {
  tipo: TipoJuego | null;
  ui: UiJuego | null;
  precio: TramoPrecio | null;
  personajes: TramoPersonajes | null;
  /** Un nombre de PROPIETARIOS: los juegos que tiene ese jugador. */
  propietario: string | null;
  /** Casilla «Ocultar superados»: `?ocultarSuperados=1`. */
  ocultarSuperados: boolean;
  /** El juego abierto en la ventana (su id, sin comprobar que exista). */
  juego: string | null;
}

export const SIN_FILTROS: Omit<FiltrosJuegos, "juego"> = {
  tipo: null,
  ui: null,
  precio: null,
  personajes: null,
  propietario: null,
  ocultarSuperados: false,
};

const entre = <T extends string>(valores: readonly T[], v: string | null): T | null =>
  v !== null && (valores as readonly string[]).includes(v) ? (v as T) : null;

const IDS_PRECIO = TRAMOS_PRECIO.map((t) => t.id);
const IDS_PERSONAJES = TRAMOS_PERSONAJES.map((t) => t.id);

export function leerFiltros(search: string): FiltrosJuegos {
  const p = new URLSearchParams(search);
  return {
    tipo: entre(TIPOS_JUEGO, p.get("tipo")),
    ui: entre(UIS_JUEGO, p.get("ui")),
    precio: entre(IDS_PRECIO, p.get("precio")),
    personajes: entre(IDS_PERSONAJES, p.get("personajes")),
    propietario: entre(PROPIETARIOS, p.get("propietario")),
    ocultarSuperados: p.get("ocultarSuperados") === "1",
    juego: p.get("juego")?.trim() || null,
  };
}

/**
 * El search con los cambios aplicados; null (o false en una casilla) quita el
 * parámetro, true escribe "1", y los ajenos se conservan.
 */
export function conFiltros(search: string, cambios: Partial<FiltrosJuegos>): string {
  const p = new URLSearchParams(search);
  for (const [clave, valor] of Object.entries(cambios)) {
    if (valor === null || valor === undefined || valor === "" || valor === false) p.delete(clave);
    else p.set(clave, valor === true ? "1" : valor);
  }
  const texto = p.toString();
  return texto ? `?${texto}` : "";
}

export const hayFiltros = (f: FiltrosJuegos): boolean =>
  f.tipo !== null ||
  f.ui !== null ||
  f.precio !== null ||
  f.personajes !== null ||
  f.propietario !== null ||
  f.ocultarSuperados;

/**
 * Un juego sin precio (null) sólo sale con el filtro de precio en "Todos", y
 * uno sin propietarios sólo con el de propietario en "Todos".
 */
export function filtrarJuegos(juegos: readonly Juego[], f: FiltrosJuegos): Juego[] {
  const tramoPrecio = TRAMOS_PRECIO.find((t) => t.id === f.precio);
  const tramoPersonajes = TRAMOS_PERSONAJES.find((t) => t.id === f.personajes);
  return juegos.filter(
    (j) =>
      (f.tipo === null || j.tipo === f.tipo) &&
      (f.ui === null || j.ui === f.ui) &&
      (!tramoPrecio || (j.precio !== null && tramoPrecio.cumple(j.precio))) &&
      (!tramoPersonajes || tramoPersonajes.cumple(j.personajes)) &&
      (f.propietario === null || (j.propietarios ?? []).includes(f.propietario)) &&
      !(f.ocultarSuperados && j.superado)
  );
}

/**
 * El juego de antes y el de después de `id` en la lista (la rejilla con los
 * filtros puestos), sin dar la vuelta: null en los extremos. Si `id` no está
 * en la lista (un enlace a un superado con «Ocultar superados»), los dos null.
 */
export function vecinosDe(
  juegos: readonly Juego[],
  id: string | null
): { anterior: Juego | null; siguiente: Juego | null } {
  const i = id === null ? -1 : juegos.findIndex((j) => j.id === id);
  if (i < 0) return { anterior: null, siguiente: null };
  return { anterior: juegos[i - 1] ?? null, siguiente: juegos[i + 1] ?? null };
}
