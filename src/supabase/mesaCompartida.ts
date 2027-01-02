/**
 * Cliente de la Mesa compartida (BD/migration/pg/27_mesas.sql; el modo
 * automático y sus mazos, 29_mesas_reparto.sql; espías, muertos y fin de
 * partida, 33_mesas_final.sql; los roles puestos por cada jugador, la mano
 * (`leer_mano`), "Tu personaje" y el reinicio, 34_mesas_rol_offline.sql; el
 * mazo, 35_mesas_impreso.sql; el temporizador, 36_mesas_temporizador.sql).
 *
 * Todo pasa por RPC: las tablas viven en el esquema `private` y nadie de la
 * API las ve. Las funciones no piden sesión (confianza total: cualquiera con el
 * enlace de la mesa puede tocarla); el id de la mesa, un uuid que sólo va en el
 * enlace, es lo que la protege.
 *
 * Tiempo real: cada escritura emite un Broadcast público `cambio` con la
 * versión nueva en el canal `mesa:<canal>`. El mensaje no lleva datos; quien lo
 * recibe vuelve a leer la mesa (ver ../Mesa/useMesaCompartida.ts).
 */
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabase } from "./client";
import {
  parsearFinalMesa,
  parsearMano,
  parsearMesa,
  type FinalMesa,
  type ManoMesa,
  type MesaCompartida,
  type ModoMesa,
  type RolElegible,
} from "../Mesa/estadoMesa";
import type { DinastiaLE } from "../Mesa/dinastias";
import type { AccionTemporizador } from "../Mesa/temporizador";

/** Mismo tope que la capa de lectura (../data/supabaseSource.ts). */
const TIMEOUT_MS = 10_000;

interface ErrorRpc {
  message: string;
  /** El SQLSTATE de un `raise exception`, `PGRST…` de PostgREST, o "" sin red. */
  code?: string;
}

interface RespuestaRpc<T> {
  data: T | null;
  error: ErrorRpc | null;
  /** 0 cuando no hubo respuesta (fallo de `fetch`). */
  status?: number;
}

/**
 * La BD no ha respondido a tiempo: no se sabe si la escritura llegó. Distinto
 * de un rechazo de la BD (`MesaRechazoError`), para que el panel no diga "tu
 * rol no cabe" cuando lo que falla es la red.
 */
export class MesaSinRespuestaError extends Error {}

/**
 * Sin conexión: la petición no tuvo respuesta (sin cobertura, cambio de red).
 * Tampoco se sabe si la BD llegó a recibirla, así que es un caso de
 * `MesaSinRespuestaError`.
 */
export class MesaSinConexionError extends MesaSinRespuestaError {}

/** La BD ha rechazado la operación. El mensaje es el suyo (en español). */
export class MesaRechazoError extends Error {
  /** El SQLSTATE: 22023 (no cumple una regla), 23505 (ya está), P0002 (no existe)... */
  readonly codigo: string;
  constructor(mensaje: string, codigo: string) {
    super(mensaje);
    this.codigo = codigo;
  }
}

/**
 * El error que lanza una RPC de la mesa. postgrest-js no lanza: un fallo de
 * `fetch` llega como `status: 0` con `code: ""` y un mensaje en inglés
 * ("TypeError: Failed to fetch"), y un `raise exception` de la BD con su
 * SQLSTATE (5 caracteres) en `code`. El aborto por tope llega también como
 * `status: 0`, y se reconoce por la señal (ver la nota de fetchAllPages).
 */
export function errorDeRpc(
  error: ErrorRpc,
  status: number | undefined,
  abortado: boolean
): Error {
  if (abortado) {
    return new MesaSinRespuestaError(
      `La base de datos no ha respondido en ${TIMEOUT_MS / 1000} s.`
    );
  }
  if (status === 0) {
    return new MesaSinConexionError(
      "No hay conexión con la base de datos: comprueba la red y vuelve a intentarlo."
    );
  }
  if (typeof error.code === "string" && /^[0-9A-Z]{5}$/.test(error.code)) {
    return new MesaRechazoError(error.message, error.code);
  }
  return new Error(error.message);
}

/** Llama a una RPC con el tope de 10 s y los errores de `errorDeRpc` (también la usa ./mesaKw.ts). */
export async function llamar<T>(
  ejecutar: (signal: AbortSignal) => PromiseLike<RespuestaRpc<T>>
): Promise<T | null> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const { data, error, status } = await ejecutar(signal);
  if (error) throw errorDeRpc(error, status, signal.aborted);
  return data;
}

/** Lo que Ranking guarda de la mesa recién creada (el resto se lee de la mesa). */
export interface MesaCreada {
  id: string;
  /** Sólo la tiene el navegador que la creó: deja leer los stealth sin revelar. */
  claveHost: string;
}

export interface DatosNuevaMesa {
  /** En orden de asiento. */
  jugadores: string[];
  /** Índice del rey en `jugadores`. */
  rey: number;
  nivel: number;
  isRanked: boolean;
  numPartida: number | null;
  torneoId: number | null;
  /** Sin modo: la compartida. Con "automatico" hacen falta los dos mazos. */
  modo?: ModoMesa;
  /**
   * Cuántos espías hay (6 y 8 jugadores: 1 o 2). Sin él, la BD pone el
   * reparto de menos espías (script 33).
   */
  espias?: number;
  /**
   * El mazo (columna Impreso_Por), o null: "Todos". Se guarda en la mesa para que
   * los móviles de los jugadores ofrezcan las mismas cartas (script 35).
   */
  impreso: string | null;
  /** excelID ya barajados, de arriba abajo (ver ../Mesa/reparto.ts). */
  mazo?: number[];
  mazoRey?: number[];
}

export async function crearMesa(datos: DatosNuevaMesa): Promise<MesaCreada> {
  const r = await llamar((signal) =>
    getSupabase()
      .rpc("crear_mesa", {
        p_payload: {
          jugadores: datos.jugadores,
          rey: datos.rey,
          nivel: datos.nivel,
          is_ranked: datos.isRanked,
          num_partida: datos.numPartida,
          torneo_id: datos.torneoId,
          ...(datos.espias !== undefined ? { espias: datos.espias } : {}),
          ...(datos.impreso !== null ? { impreso: datos.impreso } : {}),
          ...(datos.modo === "automatico"
            ? { modo: datos.modo, mazo: datos.mazo ?? [], mazo_rey: datos.mazoRey ?? [] }
            : {}),
        },
      })
      .abortSignal(signal)
  );
  const o = (r ?? {}) as Record<string, unknown>;
  if (typeof o.id !== "string" || typeof o.clave_host !== "string") {
    throw new Error("La base de datos no ha devuelto la mesa creada.");
  }
  return { id: o.id, claveHost: o.clave_host };
}

/** La mesa enmascarada, o null si no existe o ha caducado. */
export async function leerMesa(id: string): Promise<MesaCompartida | null> {
  return parsearMesa(
    await llamar((signal) => getSupabase().rpc("leer_mesa", { p_id: id }).abortSignal(signal))
  );
}

/** La mesa completa (también los stealth sin revelar). Null si la clave no vale. */
export async function leerMesaHost(
  id: string,
  claveHost: string
): Promise<MesaCompartida | null> {
  return parsearMesa(
    await llamar((signal) =>
      getSupabase()
        .rpc("leer_mesa_host", { p_id: id, p_clave_host: claveHost })
        .abortSignal(signal)
    )
  );
}

/*
 * Las escrituras devuelven la versión en que queda la mesa (`mesa_cambiada`
 * del 27). El panel la necesita para saber qué lecturas de la mesa ya incluyen
 * su propia escritura (ver `sincronizarIdentidad` en ../Mesa/estadoMesa.ts).
 */
export function versionDe(r: unknown): number {
  if (typeof r !== "number" || !Number.isInteger(r)) {
    throw new Error("La base de datos no ha devuelto la versión de la mesa.");
  }
  return r;
}

export async function reclamarAsiento(id: string, posicion: number): Promise<number> {
  return versionDe(
    await llamar((signal) =>
      getSupabase().rpc("reclamar_asiento", { p_id: id, p_posicion: posicion }).abortSignal(signal)
    )
  );
}

export async function liberarAsiento(id: string, posicion: number): Promise<number> {
  return versionDe(
    await llamar((signal) =>
      getSupabase().rpc("liberar_asiento", { p_id: id, p_posicion: posicion }).abortSignal(signal)
    )
  );
}

/** La dinastía de mi carta LE, DE, WEST o híbrida ("Tu personaje"); también el cambio de un híbrido tras la revelación. */
export async function elegirDinastia(
  id: string,
  posicion: number,
  dinastia: DinastiaLE | null
): Promise<number> {
  return versionDe(
    await llamar((signal) =>
      getSupabase()
        .rpc("elegir_dinastia", {
          p_id: id,
          p_posicion: posicion,
          p_dinastia: dinastia as string,
        })
        .abortSignal(signal)
    )
  );
}

/**
 * La mano propia en la mesa automática (script 34): sin clave, de un asiento
 * reclamado. Null si aún no hay mano (falta el rol) o la mesa no es automática.
 */
export async function leerMano(id: string, posicion: number): Promise<ManoMesa | null> {
  return parsearMano(
    await llamar((signal) =>
      getSupabase().rpc("leer_mano", { p_id: id, p_posicion: posicion }).abortSignal(signal)
    )
  );
}

/**
 * El personaje propio ("Tu personaje"), en las dos mesas (script 34): con el
 * rol puesto, el rey primero y una sola vez, el resto hasta la revelación y,
 * en la automática, de la mano. Gestionar no asigna cartas (decisión del
 * cliente). Las correcciones de la compartida van por `corregirMiPersonaje`.
 */
export async function elegirMiPersonaje(
  id: string,
  posicion: number,
  carta: { excelId: number; esStealth: boolean; esLe: boolean }
): Promise<number> {
  return versionDe(
    await llamar((signal) =>
      getSupabase()
        .rpc("elegir_mi_personaje", {
          p_id: id,
          p_posicion: posicion,
          p_excel_id: carta.excelId,
          p_es_stealth: carta.esStealth,
          p_es_le: carta.esLe,
        })
        .abortSignal(signal)
    )
  );
}

/**
 * Corregir el personaje propio en la mesa compartida cuando
 * `elegir_mi_personaje` ya no lo deja: el rey tras elegir y todos tras la
 * revelación (decisión del cliente, 2026-12-09; ver `esCorreccion` en
 * ../Mesa/estadoMesa.ts). Usa `elegir_personaje` (script 29), que no tiene
 * reglas: cambiar la carta borra la dinastía y el revelado del asiento. No
 * usarla en la automática: se saltaría la mano.
 */
export async function corregirMiPersonaje(
  id: string,
  posicion: number,
  carta: { excelId: number; esStealth: boolean; esLe: boolean }
): Promise<number> {
  return versionDe(
    await llamar((signal) =>
      getSupabase()
        .rpc("elegir_personaje", {
          p_id: id,
          p_posicion: posicion,
          p_excel_id: carta.excelId,
          p_es_stealth: carta.esStealth,
          p_es_le: carta.esLe,
        })
        .abortSignal(signal)
    )
  );
}

/**
 * Deja la mesa como recién creada, con el mismo enlace (sólo el host, con su
 * clave; script 34). En la automática hacen falta mazos nuevos
 * (../Mesa/reparto.ts); en la compartida no se mandan.
 */
export async function reiniciarMesa(
  id: string,
  claveHost: string,
  mazos?: { mazo: number[]; mazoRey: number[] }
): Promise<number> {
  return versionDe(
    await llamar((signal) =>
      getSupabase()
        .rpc("reiniciar_mesa", {
          p_id: id,
          p_clave_host: claveHost,
          ...(mazos ? { p_mazo: mazos.mazo, p_mazo_rey: mazos.mazoRey } : {}),
        })
        .abortSignal(signal)
    )
  );
}
/** Marca (o deshace) la muerte de un jugador. Cualquiera con el enlace (script 33). */
export async function marcarMuerto(id: string, posicion: number, muerto: boolean): Promise<number> {
  return versionDe(
    await llamar((signal) =>
      getSupabase()
        .rpc("marcar_muerto", { p_id: id, p_posicion: posicion, p_muerto: muerto })
        .abortSignal(signal)
    )
  );
}

/**
 * La duración del temporizador de la mesa, en segundos (Gestionar; script 36).
 * La BD admite de 10 a 60. No toca una cuenta en marcha.
 */
export async function ponerTemporizador(id: string, segundos: number): Promise<number> {
  return versionDe(
    await llamar((signal) =>
      getSupabase()
        .rpc("poner_temporizador", { p_id: id, p_segundos: segundos })
        .abortSignal(signal)
    )
  );
}

/**
 * Mueve la cuenta del temporizador en todos los móviles (script 36).
 * "reiniciar" lleva la marca de este móvil: es el único que pitará.
 */
export async function moverTemporizador(
  id: string,
  accion: AccionTemporizador,
  marca?: string
): Promise<number> {
  return versionDe(
    await llamar((signal) =>
      getSupabase()
        .rpc("mover_temporizador", {
          p_id: id,
          p_accion: accion,
          ...(marca !== undefined ? { p_marca: marca } : {}),
        })
        .abortSignal(signal)
    )
  );
}

/**
 * El rol del jugador, en las dos mesas (scripts 33 y 34). Una vez y sin poder
 * verlo después; la BD lo rechaza si no cabe en el reparto ("Ya hay 4
 * rebeldes…"). En la automática, además, le reparte la mano de ese rol.
 */
export async function ponerRol(id: string, posicion: number, rol: RolElegible): Promise<number> {
  return versionDe(
    await llamar((signal) =>
      getSupabase()
        .rpc("poner_rol", { p_id: id, p_posicion: posicion, p_rol: rol })
        .abortSignal(signal)
    )
  );
}

/**
 * Los roles al terminar la partida (sólo el host, con su clave; script 33).
 * Null si la mesa no existe o la clave no vale.
 */
export async function leerFinalMesa(id: string, claveHost: string): Promise<FinalMesa | null> {
  return parsearFinalMesa(
    await llamar((signal) =>
      getSupabase()
        .rpc("leer_final_mesa", { p_id: id, p_clave_host: claveHost })
        .abortSignal(signal)
    )
  );
}

export async function revelarPersonaje(id: string, posicion: number): Promise<number> {
  return versionDe(
    await llamar((signal) =>
      getSupabase().rpc("revelar_personaje", { p_id: id, p_posicion: posicion }).abortSignal(signal)
    )
  );
}

/**
 * Se suscribe a los avisos de cambio de una mesa. `onEstado(true)` cuando la
 * suscripción está viva y `false` si se cae (entonces la web relee por su
 * cuenta cada pocos segundos). Devuelve la función para darse de baja.
 */
export function suscribirMesa(
  canal: string,
  onCambio: (payload: unknown) => void,
  onEstado: (conectado: boolean) => void
): () => void {
  const supabase = getSupabase();
  const nombre = `mesa:${canal}`;
  let cancelado = false;
  let ch: RealtimeChannel | null = null;

  const abrir = () => {
    if (cancelado) return;
    // Canal público (sin `private: true`): la BD emite con private => false y
    // anon tiene que poder escuchar sin sesión.
    ch = supabase
      .channel(nombre)
      .on("broadcast", { event: "cambio" }, (mensaje) => onCambio(mensaje.payload))
      .subscribe((estado) => {
        if (!cancelado) onEstado(estado === "SUBSCRIBED");
      });
  };

  /*
   * `supabase.channel(nombre)` REUTILIZA el canal si ya hay uno con ese nombre,
   * y `subscribe()` no hace nada si ese canal no está cerrado. Salir de un
   * canal ya unido es asíncrono (phoenix espera la confirmación del servidor),
   * así que justo después de darse de baja el canal sigue en la lista en
   * estado "leaving". Si en ese hueco se vuelve a suscribir (Fast Refresh de
   * Vite, o el efecto que se repite con el mismo canal), se obtenía ese canal
   * moribundo, la suscripción no llegaba a hacerse y la mesa se quedaba sin
   * tiempo real hasta recargar.
   *
   * Por eso: si queda uno viejo, se quita primero (en estado "leaving" se
   * resuelve en el acto) y se abre el nuevo después. Supone un único
   * consumidor por canal en la página, que es lo que hay (useMesaCompartida).
   */
  const previo = supabase.getChannels().find((c) => c.topic === `realtime:${nombre}`);
  if (previo) {
    void supabase.removeChannel(previo).finally(abrir);
  } else {
    abrir();
  }

  return () => {
    cancelado = true;
    onEstado(false);
    if (ch) void supabase.removeChannel(ch);
  };
}
