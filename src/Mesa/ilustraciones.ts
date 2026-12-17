import type { Personaje } from "../data";
import { conPrefijo } from "../data/nombrePersonaje";

/**
 * Ilustraciones de personaje de la Mesa.
 *
 * Viven en el bucket PÚBLICO `character_illustrations` de Supabase Storage, en
 * la raíz, y el nombre del fichero (con extensión) sale de la columna `image`
 * de characters.xlsm. Al ser público, la URL se compone sin sesión ni llamada a
 * la API: basta la URL del proyecto, que ya va en el bundle.
 */
const BUCKET = "character_illustrations";

/** Fichero de respaldo cuando el personaje no tiene imagen o no carga. */
export const ILUSTRACION_POR_DEFECTO = "default_silhouette_male.jpg";

/** Lo que se enseña en lugar de un personaje con stealth sin revelar. */
export const ILUSTRACION_STEALTH = "hidden_image.jpg";

/**
 * URL pública de la ilustración, o la de la silueta si `imagen` está vacía o no
 * es un nombre de fichero simple (nada de `/`, `\` ni `..`: el valor sale de
 * una celda y no debe poder apuntar fuera del bucket). Null si el despliegue no
 * tiene `VITE_SUPABASE_URL`: entonces no se pinta imagen.
 */
export function urlIlustracion(
  imagen: string | null | undefined,
  urlProyecto: string | undefined = import.meta.env.VITE_SUPABASE_URL
): string | null {
  const base = urlProyecto?.trim().replace(/\/+$/, "");
  if (!base) return null;

  const fichero = imagen?.trim();
  const valido =
    fichero && !/[\\/]/.test(fichero) && fichero !== "." && !fichero.includes("..");
  const nombre = valido ? nombreEnBucket(fichero) : ILUSTRACION_POR_DEFECTO;
  return `${base}/storage/v1/object/public/${BUCKET}/${encodeURIComponent(nombre)}`;
}

/**
 * Storage rechaza claves con caracteres no ASCII (400 InvalidKey), así que los
 * ficheros cuyo nombre en el Excel lleva tildes se subieron sin ellas y con el
 * sufijo `_ZN` antes de la extensión: `xia_liyàn.jpg` → `xia_liyan_ZN.jpg`. El
 * sufijo hace falta porque el nombre sin tildes puede ser OTRA carta
 * (`zhangyì.jpg` ≠ `zhangyi.jpg`). Sin tildes, el nombre se usa tal cual.
 */
export function nombreEnBucket(fichero: string): string {
  // Marcas diacríticas combinantes (U+0300–U+036F), y no `\p{M}`: el rango
  // explícito es con el que se quitaron las tildes al subir los ficheros al
  // bucket, y `\p{M}` quitaría también marcas de fuera de ese rango.
  const sinTildes = fichero.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (sinTildes === fichero.normalize("NFD")) return fichero;
  const punto = sinTildes.lastIndexOf(".");
  return punto > 0
    ? `${sinTildes.slice(0, punto)}_ZN${sinTildes.slice(punto)}`
    : `${sinTildes}_ZN`;
}

/** URL de la silueta, para cuando la ilustración propia falla al cargar. */
export function urlIlustracionPorDefecto(
  urlProyecto: string | undefined = import.meta.env.VITE_SUPABASE_URL
): string | null {
  return urlIlustracion(null, urlProyecto);
}

/**
 * Nombre que enseña la Mesa: el pinyin con tonos (`Name_Pinyin`) y, si falta,
 * `Name_EN`, con el prefijo de `Prefijo_EN` delante ("SP Cáo Cāo"). Sólo para
 * mostrar; Ranking enseña `nombreConPrefijo` y la BD usa `nombre`.
 */
export function nombreEnMesa(
  personaje: Pick<Personaje, "nombre" | "nombrePinyin" | "prefijoEn">
): string {
  return conPrefijo(
    personaje.prefijoEn,
    personaje.nombrePinyin?.trim() || personaje.nombre
  );
}
