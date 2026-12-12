import type { AuthState } from "../supabase/useAuth";

/**
 * Qué enseña el paso Guardar de Ranking, según quién es el usuario.
 *
 * - "bd": organizador. El bloque de guardar en la base de datos, y el texto
 *   (Raw Data) plegado por si quiere pasárselo a otro organizador.
 * - "texto": sin sesión. El texto, con una línea que dice que guardar pide
 *   ser organizador.
 * - "sinPermisos": con sesión, pero la BD dice que no es organizador.
 * - "errorPermisos": no se ha podido preguntar a la BD. No saberlo no es "no":
 *   el Reintentar está en la cabecera, y aquí se enseña el texto mientras.
 * - "comprobando": aún no se sabe si hay sesión o si es organizador. Sin
 *   línea propia (la cabecera ya dice «Comprobando…»), con el texto plegado.
 * - "sinConfigurar": el despliegue no tiene las variables de Supabase.
 */
export type VistaGuardar =
  | "bd"
  | "texto"
  | "sinPermisos"
  | "errorPermisos"
  | "comprobando"
  | "sinConfigurar";

type AuthParaVista = Pick<
  AuthState,
  "configured" | "ready" | "session" | "isOrganiser" | "errorPermisos"
>;

export function vistaGuardar(auth: AuthParaVista): VistaGuardar {
  if (!auth.configured) return "sinConfigurar";
  if (!auth.ready) return "comprobando";
  if (!auth.session) return "texto";
  if (auth.isOrganiser === true) return "bd";
  if (auth.isOrganiser === false) return "sinPermisos";
  // isOrganiser === null: se está preguntando o la pregunta ha fallado.
  return auth.errorPermisos ? "errorPermisos" : "comprobando";
}
