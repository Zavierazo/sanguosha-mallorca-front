import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * cargarPersonajes guarda la lista para toda la pestaña (Ranking, Mesa y
 * Estadísticas la piden al montarse). Lo que no puede guardar es un FALLO: si
 * la anulación se pierde, un corte de red al abrir la Mesa deja el selector y
 * las fichas sin catálogo hasta recargar, y nada lo dice.
 */
const LISTA = JSON.stringify([{ nombre: "Zhao Yun", nivel: 7, excelId: 10 }]);

const respuesta = (status: number, cuerpo: string) =>
  ({ ok: status >= 200 && status < 300, status, text: async () => cuerpo }) as Response;

describe("cargarPersonajes", () => {
  beforeEach(() => {
    // Módulo nuevo en cada prueba: la caché es una variable del módulo.
    vi.resetModules();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("descarga la lista una sola vez aunque la pidan varias pantallas", async () => {
    const fetchSimulado = vi.fn(async () => respuesta(200, LISTA));
    vi.stubGlobal("fetch", fetchSimulado);
    const { cargarPersonajes } = await import("./catalogo");

    const [a, b] = await Promise.all([cargarPersonajes(), cargarPersonajes()]);
    const c = await cargarPersonajes();

    expect(fetchSimulado).toHaveBeenCalledTimes(1);
    expect(b).toBe(a);
    expect(c).toBe(a);
    expect(a.map((p) => p.excelId)).toEqual([10]);
  });

  it("tras un fallo, la siguiente petición vuelve a intentarlo", async () => {
    const fetchSimulado = vi
      .fn(async () => respuesta(200, LISTA))
      .mockImplementationOnce(async () => respuesta(503, ""));
    vi.stubGlobal("fetch", fetchSimulado);
    const { cargarPersonajes } = await import("./catalogo");

    await expect(cargarPersonajes()).rejects.toThrow(/HTTP 503/);
    const personajes = await cargarPersonajes();

    expect(fetchSimulado).toHaveBeenCalledTimes(2);
    expect(personajes.map((p) => p.excelId)).toEqual([10]);
  });

  /*
   * La Mesa y Estadísticas › Personajes pintan el mensaje tal cual, sin
   * explicar delante qué ha fallado (antes salía "No se pudo cargar el
   * catálogo de personajes: No se pudo cargar la lista…"). Si un fallo de red
   * se dejara pasar sin envolver, se leería sólo "Failed to fetch".
   */
  it("un fallo de red sale como una frase que dice qué ha fallado", async () => {
    const deRed = new TypeError("Failed to fetch");
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(deRed)));
    const { cargarPersonajes } = await import("./catalogo");

    const error = await cargarPersonajes().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/^No se pudo cargar la lista de personajes: /);
    expect((error as Error).cause).toBe(deRed);
  });

  /*
   * Una pestaña abierta antes de publicar pide la lista con el hash viejo, que
   * ya no existe. Cloudflare no da 404: contesta 200 con la página de la web
   * (not_found_handling "single-page-application"). Tiene que salir "recarga
   * la página" y no un error de JSON incomprensible.
   */
  it("con la web ya actualizada, pide recargar (y no se queda con el fallo)", async () => {
    const fetchSimulado = vi
      .fn(async () => respuesta(200, LISTA))
      .mockImplementationOnce(async () => respuesta(200, "<!doctype html><html>…</html>"));
    vi.stubGlobal("fetch", fetchSimulado);
    const { cargarPersonajes, CatalogoDesfasadoError } = await import("./catalogo");

    await expect(cargarPersonajes()).rejects.toBeInstanceOf(CatalogoDesfasadoError);
    await expect(cargarPersonajes()).resolves.toHaveLength(1);
  });
});
