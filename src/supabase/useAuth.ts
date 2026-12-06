import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { getSupabase, isSupabaseConfigured } from "./client";
import { describeError, leerConReintento, llamarRpcConTope } from "../data";

export interface AuthState {
  /** Configurado el proyecto de Supabase en este despliegue. */
  configured: boolean;
  /** Ya sabemos si hay sesión o no. Antes de esto no hay que pintar botones. */
  ready: boolean;
  session: Session | null;
  email: string | null;
  /**
   * Puede el usuario insertar. null = todavía no se sabe.
   *
   * Estar identificado con Google no basta: cualquiera puede crearse una cuenta.
   * La respuesta la da la base de datos con soy_organizador(), que comprueba que
   * el correo esté en jugadores.email. Aquí sólo sirve para mostrar u ocultar
   * controles; la decisión de verdad la toman las políticas de RLS y la propia
   * crear_torneo(), así que trucar esto en el navegador no da acceso a nada.
   */
  isOrganiser: boolean | null;
  /**
   * Por qué no se ha podido preguntar soy_organizador(), o null. Con esto
   * puesto `isOrganiser` sigue en null: no saberlo no es lo mismo que "no".
   */
  errorPermisos: string | null;
  /** Vuelve a preguntar soy_organizador() (el botón Reintentar). */
  reintentarPermisos: () => void;
  error: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

export function useAuth(): AuthState {
  const [ready, setReady] = useState<boolean>(!isSupabaseConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [isOrganiser, setIsOrganiser] = useState<boolean | null>(null);
  const [errorPermisos, setErrorPermisos] = useState<string | null>(null);
  /** Contador que sólo existe para relanzar la pregunta (Reintentar). */
  const [intentoPermisos, setIntentoPermisos] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  // Sesión inicial más suscripción a los cambios. onAuthStateChange también
  // dispara cuando supabase-js termina de canjear el ?code= de la vuelta de
  // Google, así que cubre el arranque tras el login.
  useEffect(() => {
    if (!isSupabaseConfigured) return;

    const supabase = getSupabase();
    let cancelled = false;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (cancelled) return;
        setSession(data.session ?? null);
        setReady(true);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : String(e));
        setReady(true);
      });

    const { data: subscription } = supabase.auth.onAuthStateChange(
      (_event, newSession) => {
        setSession(newSession ?? null);
        setReady(true);
      }
    );

    return () => {
      cancelled = true;
      subscription.subscription.unsubscribe();
    };
  }, []);

  // Preguntar a la base de datos si este correo puede insertar.
  //
  // Una vez por USUARIO, no por sesión: onAuthStateChange entrega un objeto
  // Session nuevo en cada TOKEN_REFRESHED (cada hora, y al volver el móvil de
  // standby), y con [session] como dependencia se volvía a preguntar cada vez:
  // el botón de guardar se deshabilitaba un momento ("Comprobando
  // permisos..."), y si esa consulta fallaba por la red se decía "no está en la
  // lista de organizadores", que era falso. Ser organizador depende del
  // correo, que no cambia al refrescar el token.
  //
  // Un fallo deja `isOrganiser` en null y lo explica en `errorPermisos`, con
  // Reintentar. Tope de 10 s y un reintento, como las demás lecturas.
  const idUsuario = session?.user?.id ?? null;
  useEffect(() => {
    if (!isSupabaseConfigured) return;

    setIsOrganiser(null);
    setErrorPermisos(null);
    if (idUsuario === null) return;

    let cancelled = false;

    leerConReintento("soy_organizador", () =>
      llamarRpcConTope((signal) =>
        getSupabase().rpc("soy_organizador").abortSignal(signal)
      )
    )
      .then((data) => {
        if (!cancelled) setIsOrganiser(Boolean(data));
      })
      .catch((e: unknown) => {
        if (!cancelled) setErrorPermisos(describeError(e));
      });

    return () => {
      cancelled = true;
    };
  }, [idUsuario, intentoPermisos]);

  const reintentarPermisos = useCallback(() => {
    setIntentoPermisos((n) => n + 1);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setError(null);
    try {
      // Volver a la misma página en la que estaba. Esta URL tiene que estar en
      // Authentication > URL Configuration > Redirect URLs del proyecto.
      const redirectTo = `${window.location.origin}${window.location.pathname}`;

      const { error: oauthError } = await getSupabase().auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo },
      });

      if (oauthError) setError(oauthError.message);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  const signOut = useCallback(async () => {
    setError(null);
    try {
      const { error: signOutError } = await getSupabase().auth.signOut();
      if (signOutError) setError(signOutError.message);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  return {
    configured: isSupabaseConfigured,
    ready,
    session,
    email: session?.user?.email ?? null,
    isOrganiser,
    errorPermisos,
    reintentarPermisos,
    error,
    signInWithGoogle,
    signOut,
  };
}
