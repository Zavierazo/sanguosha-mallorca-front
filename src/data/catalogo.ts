/**
 * El catálogo de personajes en el navegador.
 *
 * La lista ya viene hecha: plugins/catalogoPersonajes.ts convierte
 * public/characters.xlsm a JSON al compilar (con el formato de las fichas) y
 * aquí sólo se descarga. Antes cada navegador descargaba el Excel y lo leía,
 * cerca de un segundo de procesador en un portátil y más en el móvil.
 */
import urlCatalogo from "virtual:catalogo-personajes";
import type { Personaje } from "./types";

/**
 * La lista que se está pidiendo o ya ha llegado, o null si aún no se ha pedido
 * o la última vez falló.
 *
 * Ranking, la Mesa y Estadísticas › Personajes la piden al montarse, y la
 * comparten: se descarga una vez por pestaña. Una web publicada después sólo
 * se ve al recargar, igual que el resto del bundle.
 */
let catalogoEnCurso: Promise<Personaje[]> | null = null;

export function cargarPersonajes(): Promise<Personaje[]> {
  if (catalogoEnCurso === null) {
    const promesa = descargarCatalogo();
    catalogoEnCurso = promesa;
    // Un fallo (red, web actualizada) no se queda guardado: el siguiente
    // montaje, o el Reintentar de cada pantalla, vuelve a intentarlo.
    promesa.catch(() => {
      if (catalogoEnCurso === promesa) catalogoEnCurso = null;
    });
  }
  return catalogoEnCurso;
}

/**
 * Tope de la descarga (unos 300-450 kB comprimidos). Tiene que haber uno: la
 * promesa es compartida, y una descarga colgada dejaría sin catálogo todas las
 * pantallas hasta recargar, sin ningún error que lo diga.
 */
const TIEMPO_MAXIMO_CATALOGO_MS = 30_000;

/**
 * La lista que pide esta pestaña ya no existe en el servidor: se ha publicado
 * una web nueva (con otro hash en el nombre del fichero) después de abrirla.
 * Cloudflare contesta entonces con la página de la web, no con un 404.
 */
export class CatalogoDesfasadoError extends Error {
  constructor() {
    super(
      "La web se ha actualizado desde que abriste esta página: recárgala para ver la lista de personajes."
    );
    this.name = "CatalogoDesfasadoError";
  }
}

async function descargarCatalogo(): Promise<Personaje[]> {
  // La señal cubre también la lectura del cuerpo.
  const signal = AbortSignal.timeout(TIEMPO_MAXIMO_CATALOGO_MS);
  let texto: string;
  try {
    const respuesta = await fetch(urlCatalogo, { signal });
    if (!respuesta.ok) {
      throw new Error(`No se pudo cargar la lista de personajes (HTTP ${respuesta.status}).`);
    }
    texto = await respuesta.text();
  } catch (error) {
    // Se reconoce por la señal y no por el nombre del error (TimeoutError o
    // AbortError según el navegador).
    if (signal.aborted) {
      throw new Error(
        `La lista de personajes no ha llegado en ${TIEMPO_MAXIMO_CATALOGO_MS / 1000} s.`
      );
    }
    throw error;
  }
  if (texto.trimStart().startsWith("<")) throw new CatalogoDesfasadoError();
  return comprobarCatalogo(JSON.parse(texto));
}

/**
 * Lo mínimo para que una respuesta inesperada no se cuele como catálogo. El
 * resto lo comprobó el lector del Excel al compilar.
 */
function comprobarCatalogo(datos: unknown): Personaje[] {
  const valida =
    Array.isArray(datos) &&
    datos.every(
      (p) =>
        typeof p === "object" &&
        p !== null &&
        typeof p.nombre === "string" &&
        typeof p.nivel === "number" &&
        Number.isInteger(p.excelId) &&
        p.excelId > 0
    );
  if (!valida) {
    throw new Error("La lista de personajes no tiene la forma esperada: recarga la página.");
  }
  return datos as Personaje[];
}
