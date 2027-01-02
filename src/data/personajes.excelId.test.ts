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

/*
 * Qué columna va a qué campo, con una fila inventada (los tests con el Excel
 * real, en ./personajes.test.ts, sólo comprueban reglas). Lo que protege:
 *   - `nombre` sale de Name_EN y no de Name_Pinyin: es parte de la clave de la
 *     carta en la BD, y si cambiara, cada carta ya jugada se guardaría como
 *     una fila nueva de `personajes`;
 *   - las mismas reglas de limpieza que BD/migration/personajes/generar_28.py
 *     (recorte, celda vacía = null): si divergen, la misma carta llega distinta
 *     y también se duplica;
 *   - los saltos de línea de las habilidades se conservan.
 */
describe("columnas del catálogo", () => {
  it("lee cada campo de su columna, recortado y con las vacías a null", async () => {
    const cabecera = [
      ...CABECERA, "Name_Pinyin", "image", "isStealth", "isRuler", "Práctico offline", "Impreso_Por",
      "Prefijo_ZH", "Prefijo_EN",
    ];
    const valores: Record<string, unknown> = {
      code: " SHU 004 ",
      Name_EN: " Zhao Yun ",
      wgt: "7",
      Server: "HL",
      Expansion: "标",
      Version: "",
      Dynasty: "SHU",
      name_ZH: "赵云",
      HP: 4,
      Shield: null,
      charge: "  ",
      Skills: "Dragon Courage\nLong line",
      FAQ: "Una duda",
      excelID: 42,
      Name_Pinyin: "Zhào Yún",
      image: "shu_zhaoyun.jpg",
      isStealth: true,
      isRuler: false,
      "Práctico offline": "No",
      // El mazo: recortado, sin trozos vacíos y sin repetir sin distinguir
      // mayúsculas (se queda la primera grafía).
      Impreso_Por: " Arcan , miquel,,arcan",
      Prefijo_ZH: " ★|神 ",
      // Puede llevar más de un prefijo separado por espacio: se queda entero.
      Prefijo_EN: " OL SP ",
    };
    datos = [cabecera, cabecera.map((c) => valores[c] ?? null)];
    const { parsearCatalogoPersonajes } = await import("./personajes");

    const [p] = await parsearCatalogoPersonajes(new ArrayBuffer(0));

    expect(p).toMatchObject({
      codigo: "SHU 004",
      nombre: "Zhao Yun",
      nombrePinyin: "Zhào Yún",
      imagen: "shu_zhaoyun.jpg",
      nivel: 7,
      servidor: "HL",
      expansion: "标",
      version: null,
      dinastia: "SHU",
      nombreDorso: "赵云",
      hp: "4",
      shield: null,
      charges: null,
      skills: "Dragon Courage\nLong line",
      additionalSkills: null,
      faq: "Una duda",
      lore: null,
      excelId: 42,
      esStealth: true,
      esRuler: false,
      practicoOffline: "No",
      impreso: ["Arcan", "miquel"],
      prefijoZh: "★|神",
      prefijoEn: "OL SP",
    });
  });

  it("Prefijo_EN vacío o sin columna no deja la clave", async () => {
    const { parsearCatalogoPersonajes } = await import("./personajes");
    datos = [[...CABECERA, "Prefijo_EN"], [...fila("A", 10), "  "]];
    const [vacio] = await parsearCatalogoPersonajes(new ArrayBuffer(0));
    datos = [CABECERA, fila("B", 11)];
    const [sinColumna] = await parsearCatalogoPersonajes(new ArrayBuffer(0));
    expect("prefijoEn" in vacio).toBe(false);
    expect("prefijoEn" in sinColumna).toBe(false);
    // El prefijo es sólo para mostrar: `nombre` (la clave en la BD) no lo lleva.
    datos = [[...CABECERA, "Prefijo_EN"], [...fila("Cao Cao", 12), "SP"]];
    const [conPrefijo] = await parsearCatalogoPersonajes(new ArrayBuffer(0));
    expect(conPrefijo).toMatchObject({ nombre: "Cao Cao", prefijoEn: "SP" });
  });

  it("Prefijo_ZH vacío o sin columna no deja la clave", async () => {
    const { parsearCatalogoPersonajes } = await import("./personajes");
    datos = [[...CABECERA, "Prefijo_ZH"], [...fila("A", 10), "  "]];
    const [vacio] = await parsearCatalogoPersonajes(new ArrayBuffer(0));
    datos = [CABECERA, fila("B", 11)];
    const [sinColumna] = await parsearCatalogoPersonajes(new ArrayBuffer(0));
    expect("prefijoZh" in vacio).toBe(false);
    expect("prefijoZh" in sinColumna).toBe(false);
  });

  // Sin la clave, no `[]`: es lo que mantiene ligera la lista descargada.
  it("una celda Impreso_Por vacía no deja la clave", async () => {
    datos = [[...CABECERA, "Impreso_Por"], [...fila("A", 10), " , "]];
    const { parsearCatalogoPersonajes } = await import("./personajes");
    const [p] = await parsearCatalogoPersonajes(new ArrayBuffer(0));
    expect("impreso" in p).toBe(false);
  });
});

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
