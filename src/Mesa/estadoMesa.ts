/**
 * Lógica pura de la Mesa compartida (`/mesa?m=<id>`, BD/migration/pg/27).
 *
 * La base de datos decide QUÉ se puede ver (leer_mesa devuelve la mesa ya
 * enmascarada); aquí sólo se interpreta esa respuesta: se valida, se traduce a
 * lo que pinta cada asiento y se decide qué controles tiene el jugador.
 */
import { esDinastiaLEValida, type DinastiaLE } from "./dinastias";
import type { AsientoMesa } from "./mesa";

export type FaseMesa = "eligiendo" | "revelada";

export interface AsientoCompartido {
  posicion: number;
  jugador: string;
  reclamado: boolean;
  /** Tiene carta y, si es LE, dinastía. No dice cuál ni si es stealth. */
  listo: boolean;
  /** La carta, si se puede ver. */
  excelId: number | null;
  /** Stealth sin revelar, en un momento en que la carta se vería. */
  oculto: boolean;
  /** La dinastía elegida por un LE, si se puede ver. */
  dinastia: DinastiaLE | null;
  revelado: boolean;
  /** Sólo en la vista del host (leer_mesa_host). */
  esStealth?: boolean;
  esLe?: boolean;
}

export interface MesaCompartida {
  id: string;
  canal: string;
  version: number;
  nivel: number;
  isRanked: boolean;
  numPartida: number | null;
  torneoId: number | null;
  /** Posición del rey en `asientos`. */
  rey: number;
  expira: string;
  fase: FaseMesa;
  asientos: AsientoCompartido[];
}

const esUuid = (v: unknown): v is string =>
  typeof v === "string" &&
  /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(v);

/** El id de la mesa en `?m=`, o null si no es un uuid. */
export function leerIdMesa(search: string): string | null {
  const id = new URLSearchParams(search).get("m");
  return esUuid(id) ? id.toLowerCase() : null;
}

export function crearRutaMesaCompartida(baseUrl: string, id: string): string {
  const url = new URL("mesa", baseUrl);
  url.searchParams.set("m", id);
  return url.toString();
}

const entero = (v: unknown): number | null =>
  typeof v === "number" && Number.isSafeInteger(v) ? v : null;

/**
 * Valida la respuesta de leer_mesa / leer_mesa_host. Null si la mesa no existe,
 * ha caducado o la respuesta no tiene la forma esperada (otra versión del
 * servidor): ante la duda no se pinta nada a medias.
 */
export function parsearMesa(json: unknown): MesaCompartida | null {
  if (typeof json !== "object" || json === null || Array.isArray(json)) return null;
  const m = json as Record<string, unknown>;
  const nivel = typeof m.nivel === "number" ? m.nivel : Number(m.nivel);
  const rey = entero(m.rey);
  const version = entero(m.version);
  if (
    !esUuid(m.id) ||
    !esUuid(m.canal) ||
    version === null ||
    !Number.isFinite(nivel) ||
    rey === null ||
    (m.fase !== "eligiendo" && m.fase !== "revelada") ||
    !Array.isArray(m.asientos)
  ) {
    return null;
  }
  const asientos: AsientoCompartido[] = [];
  for (const crudo of m.asientos) {
    if (typeof crudo !== "object" || crudo === null) return null;
    const a = crudo as Record<string, unknown>;
    const posicion = entero(a.posicion);
    if (posicion === null || typeof a.jugador !== "string") return null;
    const excelId = entero(a.excel_id);
    asientos.push({
      posicion,
      jugador: a.jugador,
      reclamado: a.reclamado === true,
      listo: a.listo === true,
      excelId: excelId !== null && excelId > 0 ? excelId : null,
      oculto: a.oculto === true,
      dinastia: esDinastiaLEValida(a.dinastia) ? a.dinastia : null,
      revelado: a.revelado === true,
      ...(typeof a.es_stealth === "boolean" ? { esStealth: a.es_stealth } : {}),
      ...(typeof a.es_le === "boolean" ? { esLe: a.es_le } : {}),
    });
  }
  asientos.sort((x, y) => x.posicion - y.posicion);
  if (asientos.length < 5 || asientos.length > 10 || rey >= asientos.length) return null;
  return {
    id: m.id.toLowerCase(),
    canal: m.canal.toLowerCase(),
    version,
    nivel,
    isRanked: m.is_ranked !== false,
    numPartida: entero(m.num_partida),
    torneoId: entero(m.torneo_id),
    rey,
    expira: typeof m.expira === "string" ? m.expira : "",
    fase: m.fase,
    asientos,
  };
}

/** Qué pinta un asiento. */
export type EstadoAsiento =
  /** Sin elegir todavía. */
  | "pendiente"
  /** Ya ha elegido, pero aún no se enseña (esperando al resto). */
  | "listo"
  /** Stealth sin revelar: hidden_image.jpg y "Stealth". */
  | "stealth"
  /** La carta, visible. */
  | "carta";

export function estadoAsiento(a: AsientoCompartido): EstadoAsiento {
  if (a.oculto) return "stealth";
  if (a.excelId !== null) return "carta";
  return a.listo ? "listo" : "pendiente";
}

/**
 * La mesa compartida en el formato que pinta MesaPage (el de los enlaces
 * viejos), con el rey primero, como hace leerAsientosMesa con `?rey=`.
 */
export function asientosParaPintar(mesa: MesaCompartida): AsientoMesa[] {
  const asientos: AsientoMesa[] = mesa.asientos.map((a) => ({
    jugadorId: a.jugador,
    excelIdPersonaje: a.excelId,
    estado: estadoAsiento(a),
    dinastia: a.dinastia,
    esRey: a.posicion === mesa.rey,
    posicion: a.posicion,
  }));
  return [...asientos.slice(mesa.rey), ...asientos.slice(0, mesa.rey)];
}

/**
 * ¿Hay que volver a leer? Sólo si el aviso trae una versión más nueva que la
 * que se tiene (los avisos pueden llegar repetidos o desordenados), o si el
 * aviso no trae versión legible (por si acaso, se relee).
 */
export function debeReleer(versionActual: number | null, payload: unknown): boolean {
  if (versionActual === null) return true;
  const version =
    typeof payload === "object" && payload !== null
      ? entero((payload as Record<string, unknown>).version)
      : null;
  return version === null || version > versionActual;
}

/** Los asientos que aún puede elegir quien entra (los reclamados no salen). */
export function asientosLibres(mesa: MesaCompartida): AsientoCompartido[] {
  return mesa.asientos.filter((a) => !a.reclamado);
}

/**
 * Lo que este dispositivo recuerda de su asiento en una mesa: la mesa
 * enmascarada no devuelve la carta propia mientras no se revela (ni la de un
 * stealth), así que el panel "Tu personaje" la saca de aquí.
 */
export interface MiAsiento {
  posicion: number;
  excelId: number | null;
  dinastia: DinastiaLE | null;
}

/** Qué enseña el panel "Tu personaje". */
export interface ControlesJugador {
  /** Pedir la dinastía (la carta elegida es LE). */
  pedirDinastia: boolean;
  /** Recordar que los demás no ven la carta (stealth). */
  avisoStealth: boolean;
  /** Botón "Revelar mi personaje". */
  puedeRevelar: boolean;
}

export function controlesJugador(
  carta: { esStealth?: boolean; esLe: boolean } | null,
  asiento: AsientoCompartido | undefined,
): ControlesJugador {
  const stealthSinRevelar =
    carta?.esStealth === true && asiento !== undefined && !asiento.revelado;
  return {
    pedirDinastia: carta?.esLe === true,
    avisoStealth: stealthSinRevelar,
    // Revelar tiene sentido cuando la carta se vería si no fuera stealth: en
    // la fase revelada (o siendo el rey, cuya carta se ve desde el principio).
    // La BD marca `oculto` justo en ese momento.
    puedeRevelar: stealthSinRevelar && asiento?.oculto === true,
  };
}

const CLAVE_IDENTIDAD = "mesaIdentidad-v1";

type Identidades = Record<string, MiAsiento & { fecha: string }>;

function leerIdentidades(): Identidades {
  try {
    const crudo = JSON.parse(window.localStorage.getItem(CLAVE_IDENTIDAD) ?? "{}");
    return typeof crudo === "object" && crudo !== null && !Array.isArray(crudo)
      ? (crudo as Identidades)
      : {};
  } catch {
    return {};
  }
}

export function leerMiAsiento(mesaId: string): MiAsiento | null {
  const a = leerIdentidades()[mesaId];
  if (!a || entero(a.posicion) === null) return null;
  return {
    posicion: a.posicion,
    excelId: entero(a.excelId),
    dinastia: esDinastiaLEValida(a.dinastia) ? a.dinastia : null,
  };
}

/** Guarda (o borra, con null) el asiento propio. Las de más de 15 días se tiran. */
export function guardarMiAsiento(mesaId: string, asiento: MiAsiento | null): void {
  try {
    const limite = Date.now() - 15 * 24 * 3600 * 1000;
    const todas = Object.fromEntries(
      Object.entries(leerIdentidades()).filter(
        ([id, a]) => id !== mesaId && Date.parse(a.fecha) > limite
      )
    ) as Identidades;
    if (asiento) todas[mesaId] = { ...asiento, fecha: new Date().toISOString() };
    window.localStorage.setItem(CLAVE_IDENTIDAD, JSON.stringify(todas));
  } catch {
    // Sin almacenamiento: el asiento dura lo que la pestaña.
  }
}
