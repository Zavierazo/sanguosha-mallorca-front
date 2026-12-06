import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * El `excelID` es la identidad de la carta en la mesa, el borrador y el guardado
 * (sustituye al número de fila, que cambiaba al reordenar la hoja). Un vacío o
 * un repetido haría que dos cartas se confundieran sin avisar, así que el
 * catálogo tiene que negarse a cargar. Se simula el libro para poder fabricar
 * esos casos sin tocar el Excel real.
 */
const CABECERA = [
  "code", "Name_EN", "wgt", "Server", "Expansion", "Version", "Dynasty", "name_ZH",
  "HP", "Shield", "charge", "Skills", "AdditionalSkills", "FAQ", "LORE", "excelID",
];

let datos: unknown[][] = [];
/** Para simular un Excel cuyo texto enriquecido no se puede leer. */
let formatoFalla = false;

vi.mock("read-excel-file/browser", () => ({
  default: async () => [{ sheet: "Personajes", data: datos }],
}));
vi.mock("./excelRichText", () => ({
  extraerFormatoTextoExcel: () => {
    if (formatoFalla) throw new Error("No se pudo leer el texto enriquecido de characters.xlsm.");
    return new Map();
  },
}));

const fila = (nombre: string, excelId: unknown): unknown[] => [
  "WEI 001", nombre, 7, "HL", "标", "", "WEI", "", "", "", "", "", "", "", "", excelId,
];

describe("excelID del catálogo", () => {
  beforeEach(() => {
    datos = [CABECERA];
  });

  it("lee el excelID de cada carta, sin depender del orden de las filas", async () => {
    datos = [CABECERA, fila("B", 20), fila("A", 10)];
    const { parsearCatalogoPersonajes } = await import("./personajes");
    const personajes = await parsearCatalogoPersonajes(new ArrayBuffer(0));
    expect(personajes.map((p) => [p.nombre, p.excelId])).toEqual([["B", 20], ["A", 10]]);
  });

  // 0, negativos y lo que no cabe en un `integer`: la BD (excel_id, check > 0)
  // lo rechazaría al guardar, y el borrador del modal tira todos los ids de la
  // ronda si uno es <= 0. Mejor que el catálogo no cargue y se vea.
  it("falla con un excelID vacío, no numérico o fuera de rango", async () => {
    const { parsearCatalogoPersonajes } = await import("./personajes");
    for (const malo of [null, "", "12", 1.5, 0, -1, 2147483648]) {
      datos = [CABECERA, fila("A", malo)];
      await expect(parsearCatalogoPersonajes(new ArrayBuffer(0))).rejects.toThrow(/excelID/);
    }
  });

  it("falla con un excelID repetido y dice qué filas", async () => {
    datos = [CABECERA, fila("A", 5), fila("B", 5)];
    const { parsearCatalogoPersonajes } = await import("./personajes");
    await expect(parsearCatalogoPersonajes(new ArrayBuffer(0))).rejects.toThrow(
      /excelID 5 repetido en las filas 2 y 3/
    );
  });

  it("falla si falta la columna excelID", async () => {
    datos = [CABECERA.filter((c) => c !== "excelID"), ["WEI 001", "A", 7]];
    const { parsearCatalogoPersonajes } = await import("./personajes");
    await expect(parsearCatalogoPersonajes(new ArrayBuffer(0))).rejects.toThrow(/excelID/);
  });
});

/*
 * El formato del texto (excelRichText) es decorativo: sólo lo pintan las
 * fichas de la Mesa. Si su lectura fallara y tumbara el catálogo, Ranking no
 * dejaría guardar ninguna fila con personaje y la Mesa no tendría cartas. Este
 * test falla si alguien quita el try/catch de parsearCatalogoPersonajes.
 */
describe("texto enriquecido ilegible", () => {
  beforeEach(() => {
    formatoFalla = true;
  });
  afterEach(() => {
    formatoFalla = false;
    vi.restoreAllMocks();
  });

  it("el catálogo carga igual, sin formato", async () => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const conSkills = fila("A", 10);
    conSkills[CABECERA.indexOf("Skills")] = "Juego limpio";
    datos = [CABECERA, conSkills];
    const { parsearCatalogoPersonajes } = await import("./personajes");

    const personajes = await parsearCatalogoPersonajes(new ArrayBuffer(0));

    expect(personajes.map((p) => [p.excelId, p.skills])).toEqual([[10, "Juego limpio"]]);
    expect(personajes[0].skillsRichText).toBeNull();
    expect(aviso).toHaveBeenCalled();
  });
});

/*
 * cargarPersonajes guarda el catálogo para toda la pestaña (Ranking, Mesa y
 * Estadísticas lo piden al montarse). Lo que no puede guardar es un FALLO: si
 * la anulación se pierde, un corte de red al abrir la Mesa deja el selector y
 * las fichas sin catálogo hasta recargar, y nada lo dice.
 */
describe("cargarPersonajes", () => {
  const respuesta = (ok: boolean) =>
    ({ ok, status: ok ? 200 : 503, arrayBuffer: async () => new ArrayBuffer(0) }) as Response;

  beforeEach(() => {
    // Módulo nuevo en cada prueba: la caché es una variable del módulo.
    vi.resetModules();
    datos = [CABECERA, fila("A", 10)];
  });

  it("descarga el Excel una sola vez aunque lo pidan varias pantallas", async () => {
    const fetchSimulado = vi.fn(async () => respuesta(true));
    vi.stubGlobal("fetch", fetchSimulado);
    const { cargarPersonajes } = await import("./personajes");

    const [a, b] = await Promise.all([cargarPersonajes(), cargarPersonajes()]);
    const c = await cargarPersonajes();

    expect(fetchSimulado).toHaveBeenCalledTimes(1);
    expect(b).toBe(a);
    expect(c).toBe(a);
    vi.unstubAllGlobals();
  });

  it("tras un fallo, la siguiente petición vuelve a intentarlo", async () => {
    const fetchSimulado = vi
      .fn(async () => respuesta(true))
      .mockImplementationOnce(async () => respuesta(false));
    vi.stubGlobal("fetch", fetchSimulado);
    const { cargarPersonajes } = await import("./personajes");

    await expect(cargarPersonajes()).rejects.toThrow(/HTTP 503/);
    const personajes = await cargarPersonajes();

    expect(fetchSimulado).toHaveBeenCalledTimes(2);
    expect(personajes.map((p) => p.excelId)).toEqual([10]);
    vi.unstubAllGlobals();
  });
});
