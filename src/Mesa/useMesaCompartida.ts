import { useCallback, useEffect, useRef, useState } from "react";
import { isSupabaseConfigured } from "../supabase/client";
import { leerMesa, leerMesaHost, suscribirMesa } from "../supabase/mesaCompartida";
import { debeReleer, type MesaCompartida } from "./estadoMesa";

/** Sin suscripción viva, se relee cada tanto. */
const RELECTURA_SIN_TIEMPO_REAL_MS = 20_000;

export interface EstadoMesaCompartida {
  mesa: MesaCompartida | null;
  /** true mientras no ha llegado la primera lectura. */
  cargando: boolean;
  /** La mesa no existe o ha caducado (lectura correcta, respuesta vacía). */
  noExiste: boolean;
  error: string | null;
  /** Suscripción de tiempo real viva. */
  enVivo: boolean;
  recargar: () => Promise<void>;
}

/**
 * La mesa compartida `id`, siempre al día.
 *
 * Tres caminos para enterarse de los cambios, del más rápido al más lento:
 * el aviso de Realtime, volver a la pestaña (el móvil en standby pierde la
 * conexión) y, sin suscripción, releer cada 20 s. Con `claveHost`, lee la vista
 * completa (para el host en Ranking); sin ella, la enmascarada.
 */
export function useMesaCompartida(
  id: string | null,
  claveHost: string | null = null
): EstadoMesaCompartida {
  const [mesa, setMesa] = useState<MesaCompartida | null>(null);
  const [cargando, setCargando] = useState(true);
  const [noExiste, setNoExiste] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enVivo, setEnVivo] = useState(false);
  const version = useRef<number | null>(null);
  // Descarta respuestas de una lectura anterior que llegan tarde.
  const turno = useRef(0);

  const recargar = useCallback(async () => {
    if (!id || !isSupabaseConfigured) return;
    const mio = ++turno.current;
    try {
      const leida = claveHost ? await leerMesaHost(id, claveHost) : await leerMesa(id);
      if (mio !== turno.current) return;
      setError(null);
      setNoExiste(leida === null);
      setMesa(leida);
      version.current = leida?.version ?? null;
    } catch (e: unknown) {
      if (mio !== turno.current) return;
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (mio === turno.current) setCargando(false);
    }
  }, [id, claveHost]);

  useEffect(() => {
    setMesa(null);
    setCargando(true);
    setNoExiste(false);
    version.current = null;
    void recargar();
  }, [recargar]);

  const canal = mesa?.canal ?? null;
  useEffect(() => {
    if (!canal) return;
    return suscribirMesa(
      canal,
      (payload) => {
        if (debeReleer(version.current, payload)) void recargar();
      },
      setEnVivo
    );
  }, [canal, recargar]);

  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === "visible") void recargar();
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, [recargar]);

  useEffect(() => {
    if (enVivo || !id) return;
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") void recargar();
    }, RELECTURA_SIN_TIEMPO_REAL_MS);
    return () => window.clearInterval(t);
  }, [enVivo, id, recargar]);

  return { mesa, cargando, noExiste, error, enVivo, recargar };
}
