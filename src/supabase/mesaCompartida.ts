/**
 * Cliente de la Mesa compartida (BD/migration/pg/27_mesas.sql y, para el
 * reparto automático, 29_mesas_reparto.sql).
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
  parsearMesa,
  parsearMiReparto,
  type MesaCompartida,
  type MiReparto,
  type ModoMesa,
} from "../Mesa/estadoMesa";
import type { DinastiaLE } from "../Mesa/dinastias";

/** Mismo tope que la capa de lectura (../data/supabaseSource.ts). */
const TIMEOUT_MS = 10_000;

interface RespuestaRpc<T> {
  data: T | null;
  error: { message: string } | null;
}

async function llamar<T>(
  ejecutar: (signal: AbortSignal) => PromiseLike<RespuestaRpc<T>>
): Promise<T | null> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const { data, error } = await ejecutar(signal);
  if (error) {
    // El aborto por tope no lanza: llega como error. Se reconoce por la señal
    // (ver la nota de fetchAllPages).
    if (signal.aborted) {
      throw new Error(`La base de datos no ha respondido en ${TIMEOUT_MS / 1000} s.`);
    }
    throw new Error(error.message);
  }
  return data;
}

export interface MesaCreada {
  id: string;
  claveHost: string;
  canal: string;
  modo: ModoMesa;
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
          ...(datos.modo === "automatico"
            ? { modo: datos.modo, mazo: datos.mazo ?? [], mazo_rey: datos.mazoRey ?? [] }
            : {}),
        },
      })
      .abortSignal(signal)
  );
  const o = (r ?? {}) as Record<string, unknown>;
  if (typeof o.id !== "string" || typeof o.clave_host !== "string" || typeof o.canal !== "string") {
    throw new Error("La base de datos no ha devuelto la mesa creada.");
  }
  const modo: ModoMesa = o.modo === "automatico" ? "automatico" : "compartida";
  // Un servidor sin el script 29 ignora el modo y crea una compartida: mejor
  // decirlo que dejar al host creyendo que hay reparto.
  if ((datos.modo ?? "compartida") !== modo) {
    throw new Error(
      "La base de datos todavía no admite el reparto automático (se ha creado una mesa compartida normal)."
    );
  }
  return { id: o.id, claveHost: o.clave_host, canal: o.canal, modo };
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
function versionDe(r: unknown): number {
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

/** excelId null: quita el personaje. Cambiar de carta borra la dinastía y el revelado. */
export async function elegirPersonaje(
  id: string,
  posicion: number,
  carta: { excelId: number; esStealth: boolean; esLe: boolean } | null
): Promise<number> {
  return versionDe(
    await llamar((signal) =>
      getSupabase()
        .rpc("elegir_personaje", {
          p_id: id,
          p_posicion: posicion,
          // Los tipos generados no saben que la función admite null.
          p_excel_id: (carta?.excelId ?? null) as number,
          p_es_stealth: carta?.esStealth ?? false,
          p_es_le: carta?.esLe ?? false,
        })
        .abortSignal(signal)
    )
  );
}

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
 * Identificarse en una mesa con reparto automático: la primera vez la BD
 * sortea el rol y reparte la mano. Devuelve la clave del asiento, que es lo
 * que deja leer el rol y la mano propios, y la versión de la mesa.
 */
export async function reclamarAsientoReparto(
  id: string,
  posicion: number
): Promise<{ clave: string; version: number }> {
  const r = await llamar((signal) =>
    getSupabase()
      .rpc("reclamar_asiento_reparto", { p_id: id, p_posicion: posicion })
      .abortSignal(signal)
  );
  const o = (r ?? {}) as Record<string, unknown>;
  if (typeof o.clave !== "string") {
    throw new Error("La base de datos no ha devuelto la clave del asiento.");
  }
  return { clave: o.clave, version: versionDe(o.version) };
}

/** El rol y la mano propios, o null si la clave ya no vale (asiento liberado). */
export async function leerMiReparto(
  id: string,
  posicion: number,
  clave: string
): Promise<MiReparto | null> {
  return parsearMiReparto(
    await llamar((signal) =>
      getSupabase()
        .rpc("leer_mi_asiento", { p_id: id, p_posicion: posicion, p_clave: clave })
        .abortSignal(signal)
    )
  );
}

/** Elegir una carta de la propia mano (el rey primero; ver elegir_de_mano del 29). */
export async function elegirDeMano(
  id: string,
  posicion: number,
  clave: string,
  carta: { excelId: number; esStealth: boolean; esLe: boolean }
): Promise<number> {
  return versionDe(
    await llamar((signal) =>
      getSupabase()
        .rpc("elegir_de_mano", {
          p_id: id,
          p_posicion: posicion,
          p_clave: clave,
          p_excel_id: carta.excelId,
          p_es_stealth: carta.esStealth,
          p_es_le: carta.esLe,
        })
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
