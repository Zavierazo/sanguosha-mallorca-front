/**
 * El catálogo de personajes, convertido de Excel a JSON al compilar.
 *
 * La web leía `public/characters.xlsm` (1,7 MB) en el navegador: cerca de un
 * segundo de procesador en un portátil, más en el móvil, en cada pantalla que
 * necesita personajes (Ranking, Mesa, Estadísticas › Personajes). Ahora el
 * Excel se lee aquí, en Node, con el mismo lector de siempre
 * (src/data/personajes.ts), y el navegador recibe la lista ya hecha
 * (src/data/catalogo.ts). Va con su formato (negritas, colores...) tal cual.
 *
 * - `vite build` (también el de Cloudflare al publicar): la lista se emite como
 *   `assets/personajes-<hash>.json`, que `_headers` deja en caché un año: el
 *   hash cambia con el contenido. Si el Excel tiene un error, la compilación
 *   falla con ese error y no se publica nada.
 * - `npm start`: la lista se sirve desde la memoria del servidor, se rehace
 *   al guardar el Excel (y la página se recarga) y, si el Excel no se puede
 *   leer (roto, o abierto en Excel), se sigue con la última buena.
 *
 * El Excel se queda en `public/` y se sigue publicando: hay quien lo
 * descarga desde la web, y los scripts de BD lo leen de ahí.
 *
 * Las pantallas importan `virtual:catalogo-personajes`, que exporta la URL de
 * la lista (declarado en src/vite-env.d.ts).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Plugin, ResolvedConfig } from "vite";
import { parsearCatalogoPersonajes } from "../src/data/personajes";

const MODULO = "virtual:catalogo-personajes";
const MODULO_RESUELTO = `\0${MODULO}`;
const EXCEL = "characters.xlsm";
/** Dónde se sirve la lista con `npm start`. Al compilar va a `assets/`. */
const RUTA_DESARROLLO = "__catalogo-personajes.json";
/** Al guardar, Excel escribe el fichero en varios pasos: se espera a que acabe. */
const ESPERA_TRAS_GUARDAR_MS = 400;

export interface OpcionesCatalogo {
  /**
   * false en los tests: el módulo virtual se resuelve (lo importa
   * src/data/catalogo.ts), pero no se lee el Excel ni se vigila.
   */
  servidor?: boolean;
}

/** El Excel convertido a la lista que recibe el navegador. */
async function convertir(rutaExcel: string): Promise<{ json: string; cartas: number }> {
  const bytes = readFileSync(rutaExcel);
  const archivo = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const personajes = await parsearCatalogoPersonajes(archivo as ArrayBuffer);
  return { json: JSON.stringify(personajes), cartas: personajes.length };
}

/** El mensaje del error, acabado en punto para poder seguir la frase. */
const detalle = (error: unknown): string => {
  const texto = (error instanceof Error ? error.message : String(error)).trim();
  return /[.!?]$/.test(texto) ? texto : `${texto}.`;
};

export default function catalogoPersonajes(opciones: OpcionesCatalogo = {}): Plugin {
  let config: ResolvedConfig;
  let rutaExcel = "";

  return {
    name: "catalogo-personajes",

    configResolved(resuelta) {
      config = resuelta;
      rutaExcel = path.resolve(resuelta.publicDir || path.join(resuelta.root, "public"), EXCEL);
    },

    resolveId(id) {
      return id === MODULO ? MODULO_RESUELTO : undefined;
    },

    async load(id) {
      if (id !== MODULO_RESUELTO) return undefined;
      if (config.command !== "build") {
        return `export default ${JSON.stringify(config.base + RUTA_DESARROLLO)};`;
      }
      let convertido: { json: string; cartas: number };
      try {
        convertido = await convertir(rutaExcel);
      } catch (error) {
        this.error(
          `${EXCEL} tiene un error y no se ha podido convertir en la lista de ` +
            `personajes: ${detalle(error)} Corrígelo y vuelve a publicar; hasta ` +
            "entonces sigue publicada la versión anterior de la web."
        );
      }
      config.logger.info(`Catálogo de personajes: ${convertido.cartas} cartas de ${EXCEL}.`);
      const referencia = this.emitFile({
        type: "asset",
        name: "personajes.json",
        source: convertido.json,
      });
      return `export default import.meta.ROLLDOWN_FILE_URL_${referencia};`;
    },

    configureServer(servidor) {
      if (opciones.servidor === false) return;
      const { logger } = config;

      /** La última lista buena, o null si nunca se ha podido leer el Excel. */
      let ultima: string | null = null;
      let ultimoError = "";
      // Una conversión cada vez: guardar varias veces seguidas no las solapa.
      let cola: Promise<boolean> = Promise.resolve(true);
      const rehacer = (): Promise<boolean> => {
        cola = cola.then(async () => {
          try {
            const { json, cartas } = await convertir(rutaExcel);
            ultima = json;
            ultimoError = "";
            logger.info(`Catálogo de personajes: ${cartas} cartas de ${EXCEL}.`, {
              timestamp: true,
            });
            return true;
          } catch (error) {
            ultimoError = detalle(error);
            logger.warn(
              `No se ha podido leer ${EXCEL}: ${ultimoError} ` +
                (ultima === null
                  ? "La web no tendrá personajes hasta que se corrija."
                  : "Se sigue con la última lista buena."),
              { timestamp: true }
            );
            return false;
          }
        });
        return cola;
      };

      // Al arrancar, para que un Excel roto se vea en la consola enseguida.
      void rehacer();

      let temporizador: ReturnType<typeof setTimeout> | null = null;
      const alCambiar = (fichero: string) => {
        if (path.resolve(fichero) !== rutaExcel) return;
        if (temporizador !== null) clearTimeout(temporizador);
        temporizador = setTimeout(() => {
          temporizador = null;
          void rehacer().then((ok) => {
            // La página guarda el catálogo para toda la pestaña: sólo lo
            // vuelve a pedir al recargar.
            if (ok) servidor.ws.send({ type: "full-reload" });
          });
        }, ESPERA_TRAS_GUARDAR_MS);
      };
      servidor.watcher.add(rutaExcel);
      servidor.watcher.on("change", alCambiar);
      servidor.watcher.on("add", alCambiar);

      servidor.middlewares.use(config.base + RUTA_DESARROLLO, (_peticion, respuesta) => {
        void cola.then(async () => {
          if (ultima === null) await rehacer();
          if (ultima === null) {
            respuesta.statusCode = 500;
            respuesta.setHeader("Content-Type", "text/plain; charset=utf-8");
            respuesta.end(`No se ha podido leer ${EXCEL}: ${ultimoError}`);
            return;
          }
          respuesta.setHeader("Content-Type", "application/json; charset=utf-8");
          respuesta.setHeader("Cache-Control", "no-store");
          respuesta.end(ultima);
        });
      });
    },
  };
}
