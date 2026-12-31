/**
 * La mesa de Kingdom Wars tal como llega de la BD (script 46), lo que guarda
 * el móvil y los mensajes de error en el idioma de la mesa. Sin pantallas.
 */
import {
  MesaRechazoError,
  MesaSinConexionError,
  MesaSinRespuestaError,
} from "../supabase/mesaCompartida";
import { esDinastiaKw, type DinastiaKw } from "./catalogoKw";
import { RepartoKwError } from "./reglasKw";
import { esIdiomaKw, type IdiomaKw, type TextosKw } from "./textosKw";

export interface AsientoKw {
  /** 0..N-1; en pantalla, #posicion+1. */
  posicion: number;
  /** Hay un móvil dentro. */
  ocupado: boolean;
  /** Alguien entró alguna vez y puso contraseña. */
  conClave: boolean;
  confirmado: boolean;
}

export interface MesaKw {
  id: string;
  canal: string;
  version: number;
  idioma: IdiomaKw;
  jugadores: number;
  cartasPedidas: number;
  cartas: number;
  baneadas: DinastiaKw[];
  packs: string[];
  asientos: AsientoKw[];
}

export interface MiAsientoKw {
  mano: string[];
  /** Izquierda y derecha, o null hasta confirmar. */
  elegidas: [string, string] | null;
  dinastia: DinastiaKw | null;
}

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const entero = (v: unknown): number | null =>
  typeof v === "number" && Number.isInteger(v) ? v : null;
const textos = (v: unknown): string[] | null =>
  Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]) : null;

const INVALIDA = "La base de datos ha devuelto una mesa que esta página no entiende: recarga la página.";

/** La mesa de `leer_mesa_kw`, o null si no existe. Lanza si la forma no cuadra. */
export function parsearMesaKw(crudo: unknown): MesaKw | null {
  if (crudo === null || crudo === undefined) return null;
  if (!esObjeto(crudo)) throw new Error(INVALIDA);
  const version = entero(crudo.version);
  const jugadores = entero(crudo.jugadores);
  const cartasPedidas = entero(crudo.cartas_pedidas);
  const cartas = entero(crudo.cartas);
  const baneadas = textos(crudo.baneadas);
  const packs = textos(crudo.packs);
  if (
    typeof crudo.id !== "string" ||
    typeof crudo.canal !== "string" ||
    version === null ||
    !esIdiomaKw(crudo.idioma) ||
    jugadores === null ||
    cartasPedidas === null ||
    cartas === null ||
    !baneadas ||
    !baneadas.every(esDinastiaKw) ||
    !packs ||
    !Array.isArray(crudo.asientos)
  ) {
    throw new Error(INVALIDA);
  }
  const asientos = crudo.asientos.map((a): AsientoKw => {
    const posicion = esObjeto(a) ? entero(a.posicion) : null;
    if (
      !esObjeto(a) ||
      posicion === null ||
      typeof a.ocupado !== "boolean" ||
      typeof a.con_clave !== "boolean" ||
      typeof a.confirmado !== "boolean"
    ) {
      throw new Error(INVALIDA);
    }
    return { posicion, ocupado: a.ocupado, conClave: a.con_clave, confirmado: a.confirmado };
  });
  if (asientos.length !== jugadores || asientos.some((a, i) => a.posicion !== i)) {
    throw new Error(INVALIDA);
  }
  return {
    id: crudo.id,
    canal: crudo.canal,
    version,
    idioma: crudo.idioma,
    jugadores,
    cartasPedidas,
    cartas,
    baneadas,
    packs,
    asientos,
  };
}

/** Lo de `leer_mi_asiento_kw`, o null si el token ya no vale. */
export function parsearMiAsientoKw(crudo: unknown): MiAsientoKw | null {
  if (crudo === null || crudo === undefined) return null;
  const mano = esObjeto(crudo) ? textos(crudo.mano) : null;
  if (!esObjeto(crudo) || !mano) throw new Error(INVALIDA);
  if (crudo.elegidas === null && crudo.dinastia === null) {
    return { mano, elegidas: null, dinastia: null };
  }
  const elegidas = textos(crudo.elegidas);
  if (!elegidas || elegidas.length !== 2 || !esDinastiaKw(crudo.dinastia)) {
    throw new Error(INVALIDA);
  }
  return { mano, elegidas: [elegidas[0], elegidas[1]], dinastia: crudo.dinastia };
}

/** La respuesta de `entrar_asiento_kw`. */
export function parsearEntradaKw(crudo: unknown): { version: number; token: string } {
  const version = esObjeto(crudo) ? entero(crudo.version) : null;
  if (!esObjeto(crudo) || version === null || typeof crudo.token !== "string") {
    throw new Error("La base de datos no ha devuelto la entrada en el asiento.");
  }
  return { version, token: crudo.token };
}

// ---------------------------------------------------------------------------
// Lo que guarda el móvil, por mesa (15 días)
// ---------------------------------------------------------------------------

const DURACION_MS = 15 * 24 * 3600 * 1000;

type PorMesa = Record<string, { valor: unknown; fecha: number }>;

function leerTodo(clave: string): PorMesa {
  try {
    const crudo: unknown = JSON.parse(window.localStorage.getItem(clave) ?? "{}");
    return esObjeto(crudo) ? (crudo as PorMesa) : {};
  } catch {
    return {};
  }
}

function leerDeMesa<T>(clave: string, mesaId: string, validar: (v: unknown) => T | null): T | null {
  const guardado = leerTodo(clave)[mesaId];
  if (!esObjeto(guardado) || typeof guardado.fecha !== "number") return null;
  if (guardado.fecha < Date.now() - DURACION_MS) return null;
  return validar(guardado.valor);
}

function guardarDeMesa(clave: string, mesaId: string, valor: unknown | null): void {
  try {
    const limite = Date.now() - DURACION_MS;
    const todo = Object.fromEntries(
      Object.entries(leerTodo(clave)).filter(
        ([id, g]) => id !== mesaId && esObjeto(g) && typeof g.fecha === "number" && g.fecha > limite
      )
    ) as PorMesa;
    if (valor !== null) todo[mesaId] = { valor, fecha: Date.now() };
    window.localStorage.setItem(clave, JSON.stringify(todo));
  } catch {
    // Sin almacenamiento: dura lo que la pestaña.
  }
}

/** Quién soy en la mesa: el asiento y el token que dio la BD al entrar. */
export interface IdentidadKw {
  posicion: number;
  token: string;
}

const CLAVE_IDENTIDAD = "mesaKwIdentidad-v1";

export const leerIdentidadKw = (mesaId: string): IdentidadKw | null =>
  leerDeMesa(CLAVE_IDENTIDAD, mesaId, (v) => {
    const posicion = esObjeto(v) ? entero(v.posicion) : null;
    return esObjeto(v) && posicion !== null && typeof v.token === "string"
      ? { posicion, token: v.token }
      : null;
  });

export const guardarIdentidadKw = (mesaId: string, identidad: IdentidadKw | null): void =>
  guardarDeMesa(CLAVE_IDENTIDAD, mesaId, identidad);

/** Lo que enseña este móvil de sus dos cartas (no lo ve nadie más). */
export interface VistaKw {
  izquierda: boolean;
  derecha: boolean;
  flip: boolean;
  chain: boolean;
}

export const VISTA_INICIAL: VistaKw = { izquierda: false, derecha: false, flip: false, chain: false };

const CLAVE_VISTA = "kwVista-v1";

export const leerVistaKw = (mesaId: string): VistaKw =>
  leerDeMesa(CLAVE_VISTA, mesaId, (v) =>
    esObjeto(v) &&
    typeof v.izquierda === "boolean" &&
    typeof v.derecha === "boolean" &&
    typeof v.flip === "boolean" &&
    typeof v.chain === "boolean"
      ? { izquierda: v.izquierda, derecha: v.derecha, flip: v.flip, chain: v.chain }
      : null
  ) ?? VISTA_INICIAL;

export const guardarVistaKw = (mesaId: string, vista: VistaKw): void =>
  guardarDeMesa(CLAVE_VISTA, mesaId, vista);

const CLAVE_IDIOMA = "kwIdioma-v1";

export function leerIdiomaRecordado(): IdiomaKw | null {
  try {
    const v = window.localStorage.getItem(CLAVE_IDIOMA);
    return esIdiomaKw(v) ? v : null;
  } catch {
    return null;
  }
}

export function recordarIdioma(idioma: IdiomaKw): void {
  try {
    window.localStorage.setItem(CLAVE_IDIOMA, idioma);
  } catch {
    // Sin almacenamiento: se elige cada vez.
  }
}

// ---------------------------------------------------------------------------
// Errores en el idioma de la mesa
// ---------------------------------------------------------------------------

/** Qué se estaba haciendo: el mismo SQLSTATE quiere decir cosas distintas. */
export type AccionKw = "crear" | "leer" | "entrar" | "confirmar" | "liberar";

/**
 * El mensaje para el jugador. La BD responde en español; con la mesa en otro
 * idioma se traduce por SQLSTATE. Un rechazo sin traducción (22023) lleva el
 * texto de la BD, que sólo sale si la web y la BD no van a la par.
 */
export function mensajeErrorKw(error: unknown, t: TextosKw, accion: AccionKw): string {
  if (error instanceof RepartoKwError) {
    return error.motivo === "pocasCartas" ? t.pocasCartas : t.sinPareja;
  }
  // Primero la subclase: sin conexión también es "sin respuesta".
  if (error instanceof MesaSinConexionError) return t.errSinConexion;
  if (error instanceof MesaSinRespuestaError) return t.errSinRespuesta;
  if (error instanceof MesaRechazoError) {
    switch (error.codigo) {
      case "23505":
        return accion === "confirmar" ? t.errYaConfirmado : t.errAsientoOcupado;
      case "28P01":
        return t.errClave;
      case "42501":
        return t.errFueraDelAsiento;
      case "P0002":
        return t.noExiste;
      case "54000":
        return t.errDemasiadas;
      default:
        return t.errRechazo(error.message);
    }
  }
  return t.errGenerico(error instanceof Error ? error.message : String(error));
}

/** La ruta de la mesa, para el enlace que se comparte. */
export function crearRutaMesaKw(base: string, id: string): string {
  const url = new URL("kw/mesa", base);
  url.searchParams.set("m", id);
  return url.toString();
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** El id de la mesa del enlace, o null si no es un uuid. */
export const idMesaDelEnlace = (m: string | null): string | null =>
  m !== null && UUID.test(m) ? m.toLowerCase() : null;
