import type { Personaje } from "../data";
import { conPrefijo } from "../data/nombrePersonaje";
import { sueloDelTramo } from "./niveles";

export type PersonajeCatalogo = Pick<
  Personaje,
  "nombre" | "nivel" | "dinastia" | "excelId" | "prefijoEn"
>;

/** Una opción representa una fila y una variante concretas del catálogo. */
export interface OpcionPersonaje {
  /**
   * Name_EN sin prefijo: es el valor que se guarda y con el que se empareja
   * (clave(), opcionDelValor, isOptionEqualToValue). No meterle el prefijo.
   */
  nombre: string;
  /** `Prefijo_EN` de la carta ("SP"), sólo para la etiqueta; null si no tiene. */
  prefijo: string | null;
  nivel: number;
  dinastia: string | null;
  excelId: number | null;
  /** true si esta variante pertenece al tramo sugerido para la partida. */
  delNivel: boolean;
}

export const GRUPO_OTROS = "Otros niveles";

/**
 * Lo que se sugiere primero para una partida de `nivel`: del inicio de su
 * tramo hasta ese nivel. Partida de 9 -> 7..9; de 5 -> 1..5; de 13 -> 13..13.
 */
export function rangoSugerido(nivel: number): { desde: number; hasta: number } {
  return { desde: sueloDelTramo(nivel), hasta: Number(nivel) };
}

/** "Nivel 7" / "Niveles 7 a 9". */
export const grupoDelNivel = (nivel: number): string => {
  const { desde, hasta } = rangoSugerido(nivel);
  return desde === hasta ? `Nivel ${desde}` : `Niveles ${desde} a ${hasta}`;
};

/**
 * Misma regla que el citext de la base de datos: `lower()`. No `localeCompare`
 * con sensitivity "base", que además ignoraría las tildes y declararía iguales
 * a "Diao Chan" y "Diāo Chán", que en el catálogo son personajes distintos.
 */
const clave = (nombre: string): string => nombre.trim().toLowerCase();

const alfabetico = (a: OpcionPersonaje, b: OpcionPersonaje) =>
  a.nombre.localeCompare(b.nombre, "es") || a.nivel - b.nivel;

/** El nombre que se enseña de una opción: con su prefijo ("SP Cao Cao"). */
export function nombreOpcionPersonaje(opcion: OpcionPersonaje): string {
  return conPrefijo(opcion.prefijo, opcion.nombre);
}

/**
 * Lo que se ve en el campo y por lo que se busca (createFilterOptions):
 * escribir "SP" filtra las SP. El orden sigue siendo por `nombre`.
 */
export function etiquetaOpcionPersonaje(opcion: OpcionPersonaje): string {
  const dinastia = opcion.dinastia ? `, ${opcion.dinastia}` : "";
  return `${nombreOpcionPersonaje(opcion)}  wgt ${opcion.nivel}${dinastia}`;
}

export function claveOpcionPersonaje(opcion: OpcionPersonaje): string {
  return opcion.excelId !== null
    ? `id-${opcion.excelId}`
    : `${opcion.nombre.trim().toLowerCase()}-${opcion.nivel}-${opcion.dinastia ?? ""}`;
}

/** Las filas del catálogo con nombre, como opciones; `delNivel` según el tramo. */
function aOpciones(
  personajes: readonly PersonajeCatalogo[],
  delNivel: (nivel: number) => boolean
): OpcionPersonaje[] {
  return personajes
    .filter((personaje) => clave(personaje.nombre))
    .map((personaje) => ({
      nombre: personaje.nombre.trim(),
      prefijo: personaje.prefijoEn?.trim() || null,
      nivel: Number(personaje.nivel),
      dinastia: personaje.dinastia?.trim() || null,
      excelId: personaje.excelId,
      delNivel: delNivel(Number(personaje.nivel)),
    }));
}

/**
 * Las opciones del autocompletado para una partida de `nivel`.
 *
 * Cada fila del catálogo aparece como una opción independiente. Primero se
 * muestran las variantes del tramo de la partida, después el resto.
 */
export function sugerenciasPersonaje(
  personajes: readonly PersonajeCatalogo[],
  nivel: number
): OpcionPersonaje[] {
  const { desde, hasta } = rangoSugerido(nivel);
  const opciones = aOpciones(
    personajes,
    (n) => n >= desde && n <= hasta
  );

  return [
    ...opciones.filter((o) => o.delNivel).sort(alfabetico),
    ...opciones.filter((o) => !o.delNivel).sort(alfabetico),
  ];
}

/*
 * Por la identidad del array del catálogo: Ranking, el modal y la Mesa pasan
 * el mismo (el de cargarPersonajes, uno por pestaña), así que ordenar ~1600
 * cartas se hace una vez por nivel. Una copia del catálogo (un `map`) no
 * acertaría nunca.
 */
const cacheSugerencias = new WeakMap<
  readonly PersonajeCatalogo[],
  Map<number, OpcionPersonaje[]>
>();

export function sugerenciasPersonajeCompartidas(
  personajes: readonly PersonajeCatalogo[],
  nivel: number
): OpcionPersonaje[] {
  let porNivel = cacheSugerencias.get(personajes);
  if (!porNivel) {
    porNivel = new Map<number, OpcionPersonaje[]>();
    cacheSugerencias.set(personajes, porNivel);
  }
  let opciones = porNivel.get(nivel);
  if (!opciones) {
    opciones = sugerenciasPersonaje(personajes, nivel);
    porNivel.set(nivel, opciones);
  }
  return opciones;
}

const cacheSinTramo = new WeakMap<readonly PersonajeCatalogo[], OpcionPersonaje[]>();

/**
 * Todo el catálogo en orden alfabético, sin tramo sugerido (`delNivel` false):
 * el buscador de Estadísticas › Personajes, donde no hay nivel de partida.
 * Cacheado por la identidad del array, como `sugerenciasPersonajeCompartidas`.
 */
export function opcionesPersonajeSinTramo(
  personajes: readonly PersonajeCatalogo[]
): OpcionPersonaje[] {
  let opciones = cacheSinTramo.get(personajes);
  if (!opciones) {
    opciones = aOpciones(personajes, () => false).sort(alfabetico);
    cacheSinTramo.set(personajes, opciones);
  }
  return opciones;
}

/**
 * La carta que se propone para un nombre cuya carta no se conoce: no hay
 * `excelId` guardado, o el guardado ya no casa con el nombre (el Excel cambió
 * entre apuntarlo y reabrir la ronda).
 *
 * El mismo nombre está en varios niveles: se prefiere la fila del nivel
 * exacto; si no existe, la del nivel más alto por debajo, o la más baja si
 * todas son superiores.
 */
export function excelIdPersonajePorNivel(
  personajes: readonly PersonajeCatalogo[],
  nombre: string | null | undefined,
  nivel: number
): number | null {
  const k = clave(nombre ?? "");
  if (!k) return null;

  const candidatos = personajes.filter((personaje) => clave(personaje.nombre) === k);
  const exacto = candidatos.find((personaje) => personaje.nivel === nivel);
  if (exacto?.excelId) return exacto.excelId;

  const anteriores = candidatos
    .filter((personaje) => personaje.nivel <= nivel)
    .sort((a, b) => b.nivel - a.nivel);
  const seleccionado = anteriores[0] ?? candidatos.sort((a, b) => a.nivel - b.nivel)[0];
  return seleccionado?.excelId ?? null;
}

/**
 * La opción del valor que ya tiene el campo, resuelta contra el catálogo
 * ENTERO (no contra las cartas que se ofrecen, que pueden ser sólo las de un
 * mazo: ../data/mazos.ts). Una carta apuntada fuera del mazo (de un Raw Data,
 * de otro mazo) es válida y tiene que verse como tal, no en rojo.
 *
 * La carta es la de `excelId` si casa con el nombre; si no, la del nombre por
 * nivel. `excelId: null` sólo si el nombre no está en el catálogo (o no hay
 * catálogo): eso es lo que el selector pinta en rojo.
 */
export function opcionDelValor(
  catalogo: readonly PersonajeCatalogo[] | null,
  valor: string,
  excelId: number | null | undefined,
  nivel: number
): OpcionPersonaje {
  const k = clave(valor);
  const cartas = catalogo ?? [];
  const porId =
    typeof excelId === "number"
      ? cartas.find((p) => p.excelId === excelId && clave(p.nombre) === k)
      : undefined;
  const carta =
    porId ??
    (() => {
      const id = excelIdPersonajePorNivel(cartas, valor, nivel);
      return id === null ? undefined : cartas.find((p) => p.excelId === id);
    })();
  return {
    nombre: valor.trim(),
    prefijo: carta?.prefijoEn?.trim() || null,
    nivel: carta ? Number(carta.nivel) : nivel,
    dinastia: carta?.dinastia?.trim() || null,
    excelId: carta?.excelId ?? null,
    delNivel: false,
  };
}

/**
 * La carta con la que nace el campo Personaje del modal de ronda.
 *
 * `guardado` es la del borrador o la de la ronda ya enviada. Se respeta si
 * casa con el nombre; si no, se resuelve por nivel. **Sin catálogo se conserva
 * tal cual**: al recargar con el modal abierto, el modal se monta antes de que
 * llegue el catálogo, y descartarla haría que luego se eligiera otra versión
 * del mismo nombre. Cuando llega el catálogo, `reconciliarExcelIdPersonaje` la
 * comprueba.
 */
export function excelIdInicialPersonaje(
  personajes: readonly PersonajeCatalogo[] | null,
  nombre: string | null | undefined,
  guardado: number | null | undefined,
  nivel: number
): number | null {
  if (typeof nombre !== "string" || !nombre.trim()) return null;
  if (personajes === null) return guardado ?? null;
  const k = clave(nombre);
  const casa = personajes.some(
    (personaje) => personaje.excelId === guardado && clave(personaje.nombre) === k
  );
  return casa ? guardado ?? null : excelIdPersonajePorNivel(personajes, nombre, nivel);
}

/**
 * Mantiene una selección reciente mientras JsonForms actualiza el nombre
 * asociado en su propio ciclo de estado; en el resto de casos reconcilia con
 * el catálogo y, si la carta no casa con el nombre, la busca por nivel
 * (`excelIdPersonajePorNivel`).
 */
export function reconciliarExcelIdPersonaje(
  personajes: readonly PersonajeCatalogo[],
  nombre: string | null | undefined,
  excelIdActual: number | null | undefined,
  filaElegidaRecientemente: number | null | undefined,
  nivel: number
): number | null {
  if (!nombre?.trim()) {
    return filaElegidaRecientemente === excelIdActual ? excelIdActual ?? null : null;
  }

  const nombreNormalizado = clave(nombre);
  const filaCoincide =
    typeof excelIdActual === "number" &&
    personajes.some(
      (personaje) =>
        personaje.excelId === excelIdActual &&
        clave(personaje.nombre) === nombreNormalizado
    );
  if (filaCoincide || excelIdActual === filaElegidaRecientemente) {
    return excelIdActual ?? null;
  }

  return excelIdPersonajePorNivel(personajes, nombre, nivel);
}
