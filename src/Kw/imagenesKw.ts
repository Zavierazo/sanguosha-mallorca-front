/**
 * Las imágenes KW están en el bucket público `KW_characters`, en la raíz, con
 * el nombre de la columna Image (ya validado al compilar: ASCII, sin carpetas).
 * Llevan el texto de la carta impreso, así que no hay ficha.
 */
const BUCKET = "KW_characters";

/** El dorso que se ve mientras la carta está oculta. */
export const DORSO_KW = "dorso_personajes.jpeg";

/** URL pública del fichero, o null si el despliegue no tiene VITE_SUPABASE_URL. */
export function urlImagenKw(
  fichero: string,
  urlProyecto: string | undefined = import.meta.env.VITE_SUPABASE_URL
): string | null {
  const base = urlProyecto?.trim().replace(/\/+$/, "");
  if (!base) return null;
  return `${base}/storage/v1/object/public/${BUCKET}/${encodeURIComponent(fichero)}`;
}
