import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parsearFilasKw, type PersonajeKw } from "./catalogoKw";
import { leerExcelKw } from "./leerExcelKw";

const CABECERAS = ["Code", "State", "Dynasty", "Name", "Image", "Pack"];
const fila = (code: string, state: string, dynasty: string, imagen = `${code.toLowerCase()}.jpg`) =>
  [code, state, dynasty, `名${code}`, imagen, "classic"];

describe("parsearFilasKw", () => {
  it("une la fila 普将 con su 客将 por dinastía principal y número", () => {
    const catalogo = parsearFilasKw([
      CABECERAS,
      fila("QUN(&WEI&HAN)001", "客将", "QUN(&WEI&HAN)", "kejiang.jpg"),
      fila("HAN004", "common", "HAN"),
      fila("QUN001", "普将", "QUN", "pujiang.jpg"),
    ]);
    expect(catalogo).toEqual<PersonajeKw[]>([
      {
        id: "HAN004",
        pack: "classic",
        dinastias: ["HAN"],
        principal: { nombre: "名HAN004", imagen: "han004.jpg" },
      },
      {
        id: "QUN001",
        pack: "classic",
        // La principal primero y después las del paréntesis, en su orden.
        dinastias: ["QUN", "WEI", "HAN"],
        principal: { nombre: "名QUN001", imagen: "pujiang.jpg" },
        invitado: { nombre: "名QUN(&WEI&HAN)001", imagen: "kejiang.jpg" },
      },
    ]);
  });

  it("acepta la letra del número en minúscula y las columnas en otro orden", () => {
    const [p] = parsearFilasKw([
      ["Pack", "Image", "Name", "Dynasty", "State", "Code", "Otra"],
      ["classic", "han016a.jpg", "新劉寵", "HAN", "common", "han016a", "x"],
      [],
    ]);
    expect(p).toMatchObject({ id: "HAN016A", dinastias: ["HAN"], pack: "classic" });
  });

  it.each([
    ["falta una columna", [["Code", "State", "Dynasty", "Name", "Image"]], /columnas: Pack/],
    ["un código mal formado", [CABECERAS, fila("QUN-001", "common", "QUN")], /fila 2: el código/],
    ["una dinastía desconocida", [CABECERAS, fila("LE001", "common", "LE")], /dinastía desconocida "LE"/],
    ["Dynasty distinta del código", [CABECERAS, fila("QUN001", "common", "WEI")], /no coincide/],
    ["un State desconocido", [CABECERAS, fila("QUN001", "otro", "QUN")], /State "otro"/],
    ["un 客将 de una dinastía", [CABECERAS, fila("QUN001", "客将", "QUN")], /varias dinastías/],
    ["un common de varias", [CABECERAS, fila("QUN(&WEI)001", "common", "QUN(&WEI)")], /una sola dinastía/],
    ["una imagen con carpeta", [CABECERAS, fila("QUN001", "common", "QUN", "a/b.jpg")], /imagen "a\/b.jpg"/],
    ["una imagen no ASCII", [CABECERAS, fila("QUN001", "common", "QUN", "華佗.jpg")], /imagen/],
    ["un 普将 sin 客将", [CABECERAS, fila("QUN001", "普将", "QUN")], /fila 2: la fila 普将 de QUN001 no tiene su 客将/],
    ["un 客将 sin 普将", [CABECERAS, fila("QUN(&WEI)001", "客将", "QUN(&WEI)")], /no tiene su 普将/],
    ["un código repetido", [CABECERAS, fila("QUN001", "common", "QUN"), fila("QUN001", "common", "QUN")], /filas 2 y 3: el código QUN001 está repetido/],
    [
      "un common con el número de un 普将",
      [CABECERAS, fila("QUN001", "common", "QUN"), fila("QUN001", "普将", "QUN"), fila("QUN(&WEI)001", "客将", "QUN(&WEI)")],
      /repetido/,
    ],
  ])("rechaza %s", (_caso, filas, error) => {
    expect(() => parsearFilasKw(filas)).toThrow(error);
  });

  it("rechaza las dos filas de un personaje con packs distintos", () => {
    const otroPack = fila("QUN(&WEI)001", "客将", "QUN(&WEI)");
    otroPack[5] = "otro";
    expect(() => parsearFilasKw([CABECERAS, fila("QUN001", "普将", "QUN"), otroPack])).toThrow(
      /packs distintos/
    );
  });
});

/*
 * El Excel real, con el mismo lector que al compilar. Sólo reglas que cumple
 * cualquier Excel bueno (ver el steering "tests"): si se rompen, la web no
 * compilaría o enseñaría cartas sin imagen.
 */
describe("public/KW_characters.xlsx", () => {
  it("se convierte y cumple las reglas del catálogo", async () => {
    const bytes = readFileSync(new URL("../../public/KW_characters.xlsx", import.meta.url));
    const copia = new Uint8Array(bytes.byteLength);
    copia.set(bytes);
    const catalogo = await leerExcelKw(copia.buffer);
    expect(catalogo.length).toBeGreaterThan(50);
    expect(new Set(catalogo.map((p) => p.id)).size).toBe(catalogo.length);
    // Hay personajes de varias dinastías, y todos tienen su imagen 客将.
    const multiples = catalogo.filter((p) => p.dinastias.length > 1);
    expect(multiples.length).toBeGreaterThan(0);
    expect(multiples.every((p) => p.invitado !== undefined)).toBe(true);
    const imagenes = catalogo.flatMap((p) => [p.principal.imagen, p.invitado?.imagen ?? []].flat());
    expect(new Set(imagenes).size).toBe(imagenes.length);
  });
});
