import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CARPETA_FONDOS,
  CARPETA_MINIATURAS,
  crearEleccionFondo,
  FONDOS,
  type EstadoFondo,
} from "./fondos";

const publico = join(dirname(fileURLToPath(import.meta.url)), "../../public");
const imagenesDe = (carpeta: string) =>
  readdirSync(join(publico, carpeta))
    .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
    .sort();

/*
 * FONDOS se escribe a mano porque el navegador no puede listar public/. Estos
 * tests protegen la lista frente a las dos carpetas: una imagen añadida sin
 * apuntarla no saldría en el selector, y una que falte (la imagen o su
 * miniatura), renombrada o con otras mayúsculas daría en Cloudflare la página
 * de la SPA con un 200, sin error visible. Se compara con readdirSync y no con
 * existsSync porque Windows no distingue mayúsculas y Cloudflare sí.
 */
describe("FONDOS", () => {
  it("coincide exactamente con las imágenes de public/img/backgrounds", () => {
    expect(FONDOS.map((f) => f.fichero).sort()).toEqual(imagenesDe(CARPETA_FONDOS));
  });

  it("cada fondo tiene su miniatura, y no sobra ninguna", () => {
    expect(FONDOS.map((f) => f.fichero).sort()).toEqual(imagenesDe(CARPETA_MINIATURAS));
  });

  it("son WebP (las imágenes originales pesaban diez veces más)", () => {
    expect(FONDOS.filter((f) => !f.fichero.endsWith(".webp"))).toEqual([]);
  });

  it("no repite ids", () => {
    const ids = FONDOS.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("crearEleccionFondo", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** Una precarga por URL que el test resuelve o rechaza cuando quiere. */
  function preparar(inicial: string | null) {
    vi.stubGlobal("window", { localStorage: { setItem: vi.fn(), removeItem: vi.fn() } });
    const pendientes = new Map<string, { ok: () => void; falla: () => void }>();
    const estados: EstadoFondo[] = [];
    const eleccion = crearEleccionFondo(
      inicial,
      (url) =>
        new Promise<void>((ok, falla) => {
          pendientes.set(url, { ok, falla: () => falla(new Error("x")) });
        }),
      (e) => estados.push(e)
    );
    const ultimo = () => estados[estados.length - 1];
    const llega = async (id: string) => {
      pendientes.get(`${CARPETA_FONDOS}/${id}.webp`)!.ok();
      await Promise.resolve();
    };
    const falla = async (id: string) => {
      pendientes.get(`${CARPETA_FONDOS}/${id}.webp`)!.falla();
      await Promise.resolve();
      await Promise.resolve();
    };
    return { eleccion, ultimo, llega, falla };
  }

  it("se sigue viendo el fondo de antes hasta que llega el nuevo", async () => {
    const { eleccion, ultimo, llega } = preparar("1");
    eleccion.elegir("2");
    expect(ultimo()).toEqual({ fondoId: "1", cargando: "2", error: null });
    await llega("2");
    expect(ultimo()).toEqual({ fondoId: "2", cargando: null, error: null });
  });

  it("si A llega después de B, se queda B", async () => {
    const { eleccion, ultimo, llega } = preparar(null);
    eleccion.elegir("1");
    eleccion.elegir("2");
    await llega("2");
    await llega("1");
    expect(ultimo()).toEqual({ fondoId: "2", cargando: null, error: null });
  });

  it("'Sin fondo' anula una descarga en curso", async () => {
    const { eleccion, ultimo, llega } = preparar("1");
    eleccion.elegir("2");
    eleccion.elegir(null);
    await llega("2");
    expect(ultimo()).toEqual({ fondoId: null, cargando: null, error: null });
  });

  it("una descarga fallida deja el fondo de antes, con aviso", async () => {
    const { eleccion, ultimo, falla } = preparar("1");
    eleccion.elegir("2");
    await falla("2");
    expect(ultimo().fondoId).toBe("1");
    expect(ultimo().cargando).toBeNull();
    expect(ultimo().error).not.toBeNull();
  });
});
