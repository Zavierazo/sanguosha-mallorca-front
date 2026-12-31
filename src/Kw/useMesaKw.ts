import { useCallback, useEffect, useRef, useState } from "react";
import { debeReleer } from "../Mesa/estadoMesa";
import { isSupabaseConfigured } from "../supabase/client";
import { suscribirMesa } from "../supabase/mesaCompartida";
import { leerMesaKw, leerMiAsientoKw } from "../supabase/mesaKw";
import type { IdentidadKw, MesaKw, MiAsientoKw } from "./estadoMesaKw";

/** Sin suscripción viva, se relee cada tanto (como la Mesa compartida). */
const RELECTURA_SIN_TIEMPO_REAL_MS = 20_000;

export interface EstadoMesaKw {
  mesa: MesaKw | null;
  cargando: boolean;
  noExiste: boolean;
  /** El último fallo de lectura (se traduce en la página), o null. */
  error: unknown;
  enVivo: boolean;
  recargar: () => Promise<void>;
}

/**
 * La mesa KW `id`, siempre al día: el aviso de Realtime, volver a la pestaña
 * y, sin suscripción, cada 20 s. Copia el funcionamiento de
 * ../Mesa/useMesaCompartida.ts con las RPC del script 46.
 */
export function useMesaKw(id: string | null): EstadoMesaKw {
  const [mesa, setMesa] = useState<MesaKw | null>(null);
  const [cargando, setCargando] = useState(true);
  const [noExiste, setNoExiste] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [enVivo, setEnVivo] = useState(false);
  const version = useRef<number | null>(null);
  // Descarta respuestas de una lectura anterior que llegan tarde.
  const turno = useRef(0);

  const recargar = useCallback(async () => {
    if (!id) {
      setCargando(false);
      return;
    }
    if (!isSupabaseConfigured) {
      setCargando(false);
      setError(new Error("Faltan VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY en este despliegue."));
      return;
    }
    const mio = ++turno.current;
    try {
      const leida = await leerMesaKw(id);
      if (mio !== turno.current) return;
      setError(null);
      setNoExiste(leida === null);
      setMesa(leida);
      version.current = leida?.version ?? null;
    } catch (e: unknown) {
      if (mio !== turno.current) return;
      setError(e);
    } finally {
      if (mio === turno.current) setCargando(false);
    }
  }, [id]);

  useEffect(() => {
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

  // Los avisos emitidos con la suscripción caída no llegan nunca: al volver, se relee.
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

  return { mesa, cargando, noExiste, error, enVivo, recargar };
}

export interface EstadoMiAsientoKw {
  /** Lo último leído de mi asiento; null sin identidad o hasta la primera lectura. */
  miAsiento: MiAsientoKw | null;
  error: unknown;
  reintentar: () => void;
}

/**
 * Mi mano y mi elección. Se relee con cada versión de la mesa: si me han
 * liberado, el token deja de valer, la BD devuelve null y se llama a
 * `onPerdida` (la página borra la identidad y vuelve a los asientos). Un
 * fallo de red no borra nada: error con Reintentar.
 */
export function useMiAsientoKw(
  id: string | null,
  identidad: IdentidadKw | null,
  version: number | null,
  onPerdida: () => void
): EstadoMiAsientoKw {
  const [miAsiento, setMiAsiento] = useState<MiAsientoKw | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [reintento, setReintento] = useState(0);
  const turno = useRef(0);
  const perdida = useRef(onPerdida);
  useEffect(() => {
    perdida.current = onPerdida;
  }, [onPerdida]);

  const posicion = identidad?.posicion ?? null;
  const token = identidad?.token ?? null;

  // Otra identidad: lo leído era de otro asiento.
  useEffect(() => {
    setMiAsiento(null);
    setError(null);
  }, [id, posicion, token]);

  useEffect(() => {
    if (!id || posicion === null || token === null || version === null) return;
    const mio = ++turno.current;
    leerMiAsientoKw(id, posicion, token).then(
      (leido) => {
        if (mio !== turno.current) return;
        setError(null);
        if (leido === null) {
          perdida.current();
          return;
        }
        setMiAsiento(leido);
      },
      (e: unknown) => {
        if (mio === turno.current) setError(e);
      }
    );
  }, [id, posicion, token, version, reintento]);

  const reintentar = useCallback(() => setReintento((n) => n + 1), []);
  return { miAsiento, error, reintentar };
}
