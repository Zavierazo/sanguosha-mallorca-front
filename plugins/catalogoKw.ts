/**
 * El catálogo de Kingdom Wars (public/KW_characters.xlsx), convertido al
 * compilar, como el de personajes (./catalogoPersonajes.ts).
 *
 * Son ~140 filas: la lista va dentro del propio módulo `virtual:catalogo-kw`
 * (en el trozo de las páginas KW), sin descarga aparte.
 *
 * - `vite build`: si el Excel tiene un error, la compilación falla con él y no
 *   se publica nada.
 * - `npm start`: se rehace al guardar el Excel (y la página se recarga); si no
 *   se puede leer (roto, o abierto en Excel), se sigue con la última buena.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Plugin, ResolvedConfig } from "vite";
import { leerExcelKw } from "../src/Kw/leerExcelKw";

const MODULO = "virtual:catalogo-kw";
const MODULO_RESUELTO = `\0${MODULO}`;
const EXCEL = "KW_characters.xlsx";
/** Al guardar, Excel escribe el fichero en varios pasos: se espera a que acabe. */
const ESPERA_TRAS_GUARDAR_MS = 400;

export interface OpcionesCatalogoKw {
  /** false en los tests: el módulo se resuelve con una lista vacía, sin leer el Excel. */
  servidor?: boolean;
}

async function convertir(rutaExcel: string): Promise<{ json: string; cartas: number }> {
  const bytes = readFileSync(rutaExcel);
  const archivo = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const personajes = await leerExcelKw(archivo as ArrayBuffer);
  return { json: JSON.stringify(personajes), cartas: personajes.length };
}

const detalle = (error: unknown): string => {
  const texto = (error instanceof Error ? error.message : String(error)).trim();
  return /[.!?]$/.test(texto) ? texto : `${texto}.`;
};

export default function catalogoKw(opciones: OpcionesCatalogoKw = {}): Plugin {
  let config: ResolvedConfig;
  let rutaExcel = "";
  /** La última lista buena en `npm start`, o null si nunca se ha podido leer. */
  let ultima: string | null = null;
  let ultimoError = "";

  return {
    name: "catalogo-kw",

    configResolved(resuelta) {
      config = resuelta;
      rutaExcel = path.resolve(resuelta.publicDir || path.join(resuelta.root, "public"), EXCEL);
    },

    resolveId(id) {
      return id === MODULO ? MODULO_RESUELTO : undefined;
    },

    async load(id) {
      if (id !== MODULO_RESUELTO) return undefined;
      if (opciones.servidor === false) return "export default [];";
      if (config.command === "build") {
        try {
          const { json, cartas } = await convertir(rutaExcel);
          config.logger.info(`Catálogo KW: ${cartas} personajes de ${EXCEL}.`);
          return `export default ${json};`;
        } catch (error) {
          this.error(
            `${EXCEL} tiene un error y no se ha podido convertir en la lista de ` +
              `personajes KW: ${detalle(error)} Corrígelo y vuelve a publicar.`
          );
        }
      }
      try {
        const { json, cartas } = await convertir(rutaExcel);
        ultima = json;
        ultimoError = "";
        config.logger.info(`Catálogo KW: ${cartas} personajes de ${EXCEL}.`, { timestamp: true });
      } catch (error) {
        ultimoError = detalle(error);
        config.logger.warn(
          `No se ha podido leer ${EXCEL}: ${ultimoError} ` +
            (ultima === null
              ? "Las páginas KW no tendrán personajes hasta que se corrija."
              : "Se sigue con la última lista buena."),
          { timestamp: true }
        );
      }
      if (ultima === null) {
        return `throw new Error(${JSON.stringify(`No se ha podido leer ${EXCEL}: ${ultimoError}`)});`;
      }
      return `export default ${ultima};`;
    },

    configureServer(servidor) {
      if (opciones.servidor === false) return;
      let temporizador: ReturnType<typeof setTimeout> | null = null;
      const alCambiar = (fichero: string) => {
        if (path.resolve(fichero) !== rutaExcel) return;
        if (temporizador !== null) clearTimeout(temporizador);
        temporizador = setTimeout(() => {
          temporizador = null;
          const modulo = servidor.moduleGraph.getModuleById(MODULO_RESUELTO);
          if (modulo) servidor.moduleGraph.invalidateModule(modulo);
          servidor.ws.send({ type: "full-reload" });
        }, ESPERA_TRAS_GUARDAR_MS);
      };
      servidor.watcher.add(rutaExcel);
      servidor.watcher.on("change", alCambiar);
      servidor.watcher.on("add", alCambiar);
    },
  };
}
