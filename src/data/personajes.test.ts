import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parsearCatalogoPersonajes } from "./personajes";
import { extraerFormatoTextoExcel } from "./excelRichText";

const arrayBuffer = (bytes: Uint8Array): ArrayBuffer => {
  const copia = new Uint8Array(bytes.byteLength);
  copia.set(bytes);
  return copia.buffer;
};

describe("parsearCatalogoPersonajes", () => {
  it("lee el catálogo real de characters.xlsm con el número y niveles esperados", async () => {
    const archivo = readFileSync(new URL("../../public/characters.xlsm", import.meta.url));
    const personajes = await parsearCatalogoPersonajes(arrayBuffer(archivo));

    expect(personajes).toHaveLength(1606);
    expect(personajes).toContainEqual(expect.objectContaining({
      nombre: "Cao Rui",
      nivel: 13,
      excelId: expect.any(Number),
    }));
    expect(personajes).toContainEqual(expect.objectContaining({
      nombre: "Ma Yunlu",
      nivel: 6.5,
      excelId: expect.any(Number),
    }));
    expect(personajes).toContainEqual(expect.objectContaining({
      nombre: "Lu Xun",
      dinastia: "WU",
    }));
  });

  it("lee los campos de la ficha por cabecera y conserva los saltos de línea", async () => {
    const archivo = readFileSync(new URL("../../public/characters.xlsm", import.meta.url));
    const personajes = await parsearCatalogoPersonajes(arrayBuffer(archivo));
    const personaje = personajes.find((item) => item.excelId === 610);

    expect(personaje).toMatchObject({
      nombre: "Ji Miao & Ji Mu",
      nombreDorso: "吉邈吉穆",
      hp: "5",
      skills: expect.stringContaining("\n"),
      faq: "Flanking Attack: X stacks.",
      lore: expect.stringContaining("Cao Cao"),
      servidor: "HL",
      expansion: "芝兰玉树",
      version: "2025-12-25",
      codigo: expect.any(String),
    });
    expect(personaje?.shield).toBeNull();
    expect(personaje?.charges).toBeNull();
    expect(personaje?.additionalSkills).toBeNull();
  });

  // Name_Pinyin e image son sólo para la Mesa. `nombre` tiene que seguir siendo
  // Name_EN: entra en la clave de la carta en la BD, y si cambiara, cada carta
  // ya jugada se guardaría como una fila nueva de `personajes`.
  it("lee Name_Pinyin e image sin tocar el nombre de la clave (Name_EN)", async () => {
    const archivo = readFileSync(new URL("../../public/characters.xlsm", import.meta.url));
    const personajes = await parsearCatalogoPersonajes(arrayBuffer(archivo));

    expect(personajes).toContainEqual(expect.objectContaining({
      nombre: "Sima Yi",
      nombrePinyin: "Sīmǎ Yì",
      imagen: "jin_simayi.jpg",
    }));
  });

  // La Mesa oculta a los stealth hasta que su dueño los revela. Si la columna
  // isStealth se renombra o cambia de formato, todos pasarían a false sin
  // avisar y los stealth se verían en cuanto se eligen.
  it("lee isStealth del Excel (booleanos reales)", async () => {
    const archivo = readFileSync(new URL("../../public/characters.xlsm", import.meta.url));
    const personajes = await parsearCatalogoPersonajes(arrayBuffer(archivo));
    const stealth = personajes.filter((p) => p.esStealth);

    expect(stealth.length).toBeGreaterThan(0);
    expect(stealth).toContainEqual(expect.objectContaining({ nombre: "Sima Yi", excelId: 4 }));
    expect(personajes.find((p) => p.excelId === 610)?.esStealth).toBe(false);
  });

  // El reparto automático de la Mesa (src/Mesa/reparto.ts) saca de aquí el
  // mazo de reyes y descarta las cartas con algo en "Práctico offline". Si
  // alguna de las dos columnas se renombra, el rey se quedaría sin cartas de
  // rey o entrarían cartas que no se pueden jugar offline, sin avisar.
  it("lee isRuler y Práctico offline del Excel", async () => {
    const archivo = readFileSync(new URL("../../public/characters.xlsm", import.meta.url));
    const personajes = await parsearCatalogoPersonajes(arrayBuffer(archivo));

    expect(personajes.filter((p) => p.esRuler).length).toBeGreaterThan(50);
    expect(personajes.filter((p) => p.practicoOffline).length).toBeGreaterThan(10);
    expect(personajes.filter((p) => !p.practicoOffline).length).toBeGreaterThan(1000);
    expect(personajes.every((p) => p.practicoOffline !== "")).toBe(true);
  });

  // personajes_clave_key (BD/migration/pg/28) es única sobre estos cinco campos,
  // SIN el nivel, con el nombre sin distinguir mayúsculas (citext). Si el Excel
  // repite una combinación (p. ej. la misma carta en dos niveles), dos filas
  // distintas del selector se guardarían como la misma carta. generar_28.py
  // aborta en ese caso; esto avisa desde la web.
  it("no repite la clave de la carta (codigo, servidor, expansion, version, nombre)", async () => {
    const archivo = readFileSync(new URL("../../public/characters.xlsm", import.meta.url));
    const personajes = await parsearCatalogoPersonajes(arrayBuffer(archivo));
    const claves = personajes.map((p) =>
      JSON.stringify([p.codigo, p.servidor, p.expansion, p.version, p.nombre.toLowerCase()])
    );
    const repetidas = claves.filter((clave, i) => claves.indexOf(clave) !== i);
    expect(repetidas).toEqual([]);
    expect(personajes.every((p) => p.codigo !== "")).toBe(true);
  });

  it("preserva los fragmentos y estilos de Skills, AdditionalSkills y FAQ", async () => {
    const archivo = readFileSync(new URL("../../public/characters.xlsm", import.meta.url));
    const buffer = arrayBuffer(archivo);
    const { default: readXlsxFile } = await import("read-excel-file/browser");
    const workbook = await readXlsxFile(buffer);
    const encabezados = workbook.find(({ sheet }) => sheet === "Personajes")?.data[0] ?? [];
    const formatos = extraerFormatoTextoExcel(buffer, encabezados);
    expect(formatos.size).toBeGreaterThan(0);
    const personajes = await parsearCatalogoPersonajes(buffer);
    const skillsRich = personajes.find((personaje) => personaje.skillsRichText?.length);
    const additionalSkillsRich = personajes.find(
      (personaje) => personaje.additionalSkillsRichText?.length
    );
    const faqRich = personajes.find((personaje) => personaje.faqRichText?.length);

    expect(skillsRich?.skillsRichText?.map((fragmento) => fragmento.texto).join("")).toBe(
      skillsRich?.skills
    );
    expect(skillsRich?.skillsRichText?.some((fragmento) => fragmento.subrayado)).toBe(true);
    // No se fija en un personaje concreto: el orden del Excel cambia.
    expect(additionalSkillsRich).toBeDefined();
    const fragmentosAdicionales = personajes.flatMap(
      (personaje) => personaje.additionalSkillsRichText ?? []
    );
    expect(fragmentosAdicionales.some((fragmento) => fragmento.negrita)).toBe(true);
    expect(fragmentosAdicionales.some((fragmento) => fragmento.cursiva)).toBe(true);
    expect(faqRich?.faqRichText?.some((fragmento) => fragmento.subrayado)).toBe(true);
    expect(personajes.find((personaje) => personaje.excelId === 610)?.loreRichText).toBeNull();

    const skillsJiMiao = personajes.find((personaje) => personaje.excelId === 610)
      ?.skillsRichText;
    expect(skillsJiMiao?.[0]).toMatchObject({
      texto: "Discuss and Plan",
      subrayado: "single",
      tamanoFuentePuntos: 11,
    });
    expect(skillsJiMiao?.[1]?.tamanoFuentePuntos).toBe(
      skillsJiMiao?.[0]?.tamanoFuentePuntos
    );
  });
});
