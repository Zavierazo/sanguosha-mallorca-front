import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { reglasDe, SISTEMAS_CON_REGLAS } from "./sistemas";

/*
 * El enlace a las tablas de cada sistema (encima de la tabla de Ranking)
 * apunta a un fichero de public/. Si alguien lo renombra o lo borra, Cloudflare
 * devuelve la web (vuelta a la SPA, 200) en vez de un 404, y el enlace roto no
 * se nota. Se compara con la lista del directorio y no con existsSync: en
 * Windows no importan las mayúsculas, y en Cloudflare sí.
 */
describe("el reglamento de cada sistema existe en public/", () => {
  it.each(SISTEMAS_CON_REGLAS)("%s", (id) => {
    const { href } = reglasDe(id)!.reglamento;
    if (!href.startsWith("/")) return;
    const ruta = join(process.cwd(), "public", href);
    expect(readdirSync(dirname(ruta))).toContain(href.split("/").at(-1));
  });
});
