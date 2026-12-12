import { leerConReintento } from "../data";
import { llamarRpcConTope } from "../data/supabaseSource";
import { getSupabase } from "../supabase/client";
import {
  anadirTanda,
  parsearHistorial,
  type CursorHistorial,
  type Historial,
} from "./historial";

/** Torneos por tanda de «Ver más». La BD admite de 1 a 50. */
export const TORNEOS_POR_TANDA = 10;

/**
 * Lo cargado en esta pestaña. Vive en el módulo y no en la página: abrir la
 * ficha de un personaje desmonta /historial y, al volver, tiene que verse lo
 * mismo (también lo traído con «Ver más») sin volver a pedirlo.
 */
let cargado: Historial | null = null;

export function historialCargado(): Historial | null {
  return cargado;
}

/** Vuelve a empezar desde la primera tanda (el Reintentar del error general). */
export function olvidarHistorial(): void {
  cargado = null;
}

/**
 * Lee la tanda que sigue al cursor `antes` (null = la primera) con tope de
 * 10 s y un reintento, la junta con lo cargado y lo devuelve.
 */
export async function leerTanda(antes: CursorHistorial | null): Promise<Historial> {
  const json = await leerConReintento("fn_historial_partidas", () =>
    llamarRpcConTope((signal) =>
      getSupabase()
        .rpc("fn_historial_partidas", {
          // Los dos o ninguno: la BD rechaza un cursor a medias.
          ...(antes !== null
            ? { p_antes_fecha: antes.fecha, p_antes_torneo: antes.torneoId }
            : {}),
          p_limite: TORNEOS_POR_TANDA,
        })
        .abortSignal(signal)
    )
  );
  const tanda = parsearHistorial(json);
  // La primera tanda sustituye: es la de un Reintentar o la de una pestaña
  // sin nada cargado.
  cargado = antes === null ? tanda : anadirTanda(cargado, tanda);
  return cargado;
}
