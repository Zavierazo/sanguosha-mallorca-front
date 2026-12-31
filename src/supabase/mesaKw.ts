/**
 * Cliente de la mesa de Kingdom Wars (BD/migration/pg/46_mesas_kw.sql).
 *
 * Como la Mesa compartida (./mesaCompartida.ts, de donde salen `llamar`, el
 * tope de 10 s, los errores y `suscribirMesa`), pero con sus propias tablas y
 * RPC: ninguna de esas mesas ve una KW ni al revés. Las escrituras devuelven
 * la versión nueva y emiten el Broadcast `cambio` en `mesa:<canal>`.
 */
import { getSupabase } from "./client";
import { llamar, versionDe } from "./mesaCompartida";
import type { DinastiaKw } from "../Kw/catalogoKw";
import {
  parsearEntradaKw,
  parsearMesaKw,
  parsearMiAsientoKw,
  type MesaKw,
  type MiAsientoKw,
} from "../Kw/estadoMesaKw";
import type { IdiomaKw } from "../Kw/textosKw";

export interface DatosNuevaMesaKw {
  idioma: IdiomaKw;
  jugadores: number;
  cartasPedidas: number;
  baneadas: [DinastiaKw, DinastiaKw];
  packs: string[];
  /** Una por jugador, ya barajadas (../Kw/reglasKw.ts: repartirKw). */
  manos: string[][];
}

export async function crearMesaKw(datos: DatosNuevaMesaKw): Promise<string> {
  const r = await llamar((signal) =>
    getSupabase()
      .rpc("crear_mesa_kw", {
        p_payload: {
          idioma: datos.idioma,
          jugadores: datos.jugadores,
          cartas_pedidas: datos.cartasPedidas,
          baneadas: datos.baneadas,
          packs: datos.packs,
          manos: datos.manos,
        },
      })
      .abortSignal(signal)
  );
  const o = (r ?? {}) as Record<string, unknown>;
  if (typeof o.id !== "string") throw new Error("La base de datos no ha devuelto la mesa creada.");
  return o.id;
}

/** La mesa (sin secretos), o null si no existe o ha caducado. */
export async function leerMesaKw(id: string): Promise<MesaKw | null> {
  return parsearMesaKw(
    await llamar((signal) => getSupabase().rpc("leer_mesa_kw", { p_id: id }).abortSignal(signal))
  );
}

/** Entra en el asiento (la primera vez, pone la contraseña). */
export async function entrarAsientoKw(
  id: string,
  posicion: number,
  clave: string
): Promise<{ version: number; token: string }> {
  return parsearEntradaKw(
    await llamar((signal) =>
      getSupabase()
        .rpc("entrar_asiento_kw", { p_id: id, p_posicion: posicion, p_clave: clave })
        .abortSignal(signal)
    )
  );
}

/** Mi mano y mi elección; null si el token ya no vale (me han liberado). */
export async function leerMiAsientoKw(
  id: string,
  posicion: number,
  token: string
): Promise<MiAsientoKw | null> {
  return parsearMiAsientoKw(
    await llamar((signal) =>
      getSupabase()
        .rpc("leer_mi_asiento_kw", { p_id: id, p_posicion: posicion, p_token: token })
        .abortSignal(signal)
    )
  );
}

export async function confirmarKw(
  id: string,
  posicion: number,
  token: string,
  izquierda: string,
  derecha: string,
  dinastia: DinastiaKw
): Promise<number> {
  return versionDe(
    await llamar((signal) =>
      getSupabase()
        .rpc("confirmar_kw", {
          p_id: id,
          p_posicion: posicion,
          p_token: token,
          p_izquierda: izquierda,
          p_derecha: derecha,
          p_dinastia: dinastia,
        })
        .abortSignal(signal)
    )
  );
}

export async function liberarAsientoKw(id: string, posicion: number): Promise<number> {
  return versionDe(
    await llamar((signal) =>
      getSupabase()
        .rpc("liberar_asiento_kw", { p_id: id, p_posicion: posicion })
        .abortSignal(signal)
    )
  );
}
