import { getSupabase } from "../supabase/client";
import { errorDeRpc } from "../supabase/mesaCompartida";
import { SISTEMA_ACTUAL } from "../RankingModal/sistemas";

/** Mismo tope que las RPC de la mesa (../supabase/mesaCompartida.ts). */
const TIMEOUT_MS = 10_000;

/**
 * El `scoring_system` de la partida de una mesa, para "📊 Puntos". La mesa no
 * lo guarda (decisión del cliente: no tocar la BD): sin torneo, la mesa es de
 * un torneo nuevo, que siempre es del sistema actual; con torneo, el suyo.
 */
export async function leerSistemaDeMesa(torneoId: number | null): Promise<string> {
  if (torneoId === null) return SISTEMA_ACTUAL;
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const { data, error, status } = await getSupabase()
    .from("v_torneos_resumen")
    .select("scoring_system")
    .eq("torneo_id", torneoId)
    .abortSignal(signal)
    .maybeSingle();
  if (error) throw errorDeRpc(error, status, signal.aborted);
  if (!data?.scoring_system) {
    throw new Error(`No se encuentra el torneo ${torneoId} en la base de datos.`);
  }
  return data.scoring_system;
}
