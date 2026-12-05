import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CARPETA_FONDOS, FONDOS } from "./fondos";

/*
 * FONDOS se escribe a mano porque el navegador no puede listar public/. Este
 * test protege la lista frente a la carpeta: una imagen añadida sin apuntarla
 * no saldría en Gestionar, y una renombrada o borrada daría en Cloudflare la
 * página de la SPA en vez de la imagen (200, sin error visible). Se compara con
 * readdirSync y no con existsSync porque Windows no distingue mayúsculas y
 * Cloudflare sí.
 */
describe("FONDOS", () => {
  it("coincide exactamente con las imágenes de public/img/backgrounds", () => {
    const carpeta = join(dirname(fileURLToPath(import.meta.url)), "../../public", CARPETA_FONDOS);
    const enCarpeta = readdirSync(carpeta)
      .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
      .sort();
    expect(FONDOS.map((f) => f.fichero).sort()).toEqual(enCarpeta);
  });

  it("no repite ids", () => {
    const ids = FONDOS.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
