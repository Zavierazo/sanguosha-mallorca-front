import { useCallback, useEffect, useRef, useState } from "react";
import { isSupabaseConfigured } from "../supabase/client";
import { leerMesa, leerMesaHost, suscribirMesa } from "../supabase/mesaCompartida";
import { debeReleer, type MesaCompartida } from "./estadoMesa";
import { mejorMuestra, muestraReloj, type MuestraReloj } from "./temporizador";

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
  /**
   * Lo que hay que sumar a `Date.now()` para tener la hora del servidor, que
   * es con la que va el temporizador (ver muestraReloj). 0 hasta la primera
   * lectura con `ahora_ms` (script 36).
   */
  desfaseMs: number;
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
  const [reloj, setReloj] = useState<MuestraReloj | null>(null);
  const version = useRef<number | null>(null);
  // Descarta respuestas de una lectura anterior que llegan tarde.
  const turno = useRef(0);

  const recargar = useCallback(async () => {
    if (!id) {
      setCargando(false);
      return;
    }
    if (!isSupabaseConfigured) {
      // Reintentar no lo arregla, pero al menos no se queda "Cargando…".
      setCargando(false);
      setError("Faltan VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY en este despliegue.");
      return;
    }
    const mio = ++turno.current;
    try {
      const envio = Date.now();
      const leida = claveHost ? await leerMesaHost(id, claveHost) : await leerMesa(id);
      const recepcion = Date.now();
      // También las lecturas que llegan tarde sirven para medir el reloj.
      if (leida?.ahoraMs != null) {
        const ahoraServidor = leida.ahoraMs;
        setReloj((previa) => mejorMuestra(previa, muestraReloj(envio, recepcion, ahoraServidor)));
      }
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
    // Una lectura de la mesa anterior que siga en vuelo deja de ser "la
    // última": sin esto, al pasar a una URL sin mesa volvería a pintarla.
    turno.current += 1;
    setMesa(null);
    setCargando(true);
    setNoExiste(false);
    setError(null);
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

  // Cada vez que la suscripción (re)queda viva se relee: los avisos que se
  // emitieron mientras estaba caída (o antes de unirse) no se reciben nunca.
  useEffect(() => {
    if (enVivo) void recargar();
  }, [enVivo, recargar]);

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

  return { mesa, cargando, noExiste, error, enVivo, desfaseMs: reloj?.desfaseMs ?? 0, recargar };
}
