import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { parsearCatalogoPersonajes } from "./personajes";
import type { Personaje, PersonajeFragmentoTexto } from "./types";

/*
 * El Excel real de public/characters.xlsm, leído con el mismo lector con que
 * se genera la lista de personajes al compilar (plugins/catalogoPersonajes.ts).
 *
 * Estos tests comprueban REGLAS que cumple cualquier Excel bueno, no su
 * contenido: añadir o quitar cartas, columnas que la web no lee o cambiar
 * textos no los hace fallar. Lo que sí los hace fallar es lo que rompería la
 * web sin que nadie lo viera: una columna renombrada (todas las cartas sin
 * ese dato), el formato desalineado de sus filas, una clave repetida... El
 * qué columna va a qué campo se prueba con datos inventados en
 * ./personajes.excelId.test.ts.
 */

let personajes: Personaje[];

beforeAll(async () => {
  const bytes = readFileSync(new URL("../../public/characters.xlsm", import.meta.url));
  const copia = new Uint8Array(bytes.byteLength);
  copia.set(bytes);
  personajes = await parsearCatalogoPersonajes(copia.buffer);
});

const cuantas = (condicion: (p: Personaje) => unknown) =>
  personajes.filter((p) => Boolean(condicion(p))).length;

const CAMPOS_CON_FORMATO = [
  "skillsRichText",
  "additionalSkillsRichText",
  "faqRichText",
  "loreRichText",
] as const;

const fragmentos = (): PersonajeFragmentoTexto[] =>
  personajes.flatMap((p) => CAMPOS_CON_FORMATO.flatMap((campo) => p[campo] ?? []));

describe("el Excel real (reglas, no contenido)", () => {
  // El lector ya se niega a cargar con un excelID vacío o repetido, un nivel
  // que no existe o la hoja sin sus columnas. Si esto falla, la web tampoco
  // se puede compilar: el error dice la fila.
  it("se lee entero y trae el catálogo", () => {
    expect(personajes.length).toBeGreaterThan(1000);
    expect(new Set(personajes.map((p) => p.excelId)).size).toBe(personajes.length);
  });

  // personajes_clave_key (BD/migration/pg/28) es única sobre estos cinco campos,
  // SIN el nivel, con el nombre sin distinguir mayúsculas (citext). Si el Excel
  // repite una combinación (p. ej. la misma carta en dos niveles), dos filas
  // distintas del selector se guardarían como la misma carta. generar_28.py
  // aborta en ese caso; esto avisa desde la web.
  it("no repite la clave de la carta (codigo, servidor, expansion, version, nombre)", () => {
    const claves = personajes.map((p) =>
      JSON.stringify([p.codigo, p.servidor, p.expansion, p.version, p.nombre.toLowerCase()])
    );
    const repetidas = claves.filter((clave, i) => claves.indexOf(clave) !== i);
    expect(repetidas).toEqual([]);
  });

  /*
   * Las columnas opcionales se buscan por cabecera y su ausencia no da error
   * (a propósito: no tumban el catálogo). La contrapartida es que renombrar
   * una deja a TODAS las cartas sin ese dato y nada avisa:
   *   - isStealth: los stealth se verían en cuanto se eligen en la Mesa;
   *   - isRuler: el rey de la mesa automática se quedaría sin cartas de rey;
   *   - Práctico offline: entrarían en el reparto cartas que no se juegan;
   *   - Name_Pinyin / image: la Mesa sin nombres con tonos ni ilustraciones;
   *   - Impreso_Por: el desplegable "Mazo" de Ranking sólo tendría "Todos";
   *   - Prefijo_EN: las SP y demás saldrían sin su prefijo en toda la web.
   * Por eso se exige que cada una aparezca en alguna carta.
   */
  it("las columnas opcionales que usa la Mesa llegan a alguna carta", () => {
    expect(cuantas((p) => p.esStealth)).toBeGreaterThan(0);
    expect(cuantas((p) => p.impreso?.length)).toBeGreaterThan(0);
    expect(cuantas((p) => p.esRuler)).toBeGreaterThan(0);
    expect(cuantas((p) => p.practicoOffline)).toBeGreaterThan(0);
    expect(cuantas((p) => p.prefijoEn)).toBeGreaterThan(0);
    // Y la mayoría sí se reparte: si "Práctico offline" leyera otra columna,
    // dejaría el reparto casi vacío.
    expect(cuantas((p) => !p.practicoOffline)).toBeGreaterThan(personajes.length / 2);
    expect(cuantas((p) => p.nombrePinyin)).toBeGreaterThan(personajes.length / 2);
    expect(cuantas((p) => p.imagen)).toBeGreaterThan(personajes.length / 2);
  });

  // La ficha pinta las habilidades con sus saltos de línea: si el lector los
  // perdiera, cada ficha saldría en un solo párrafo.
  it("conserva los saltos de línea de las celdas", () => {
    expect(cuantas((p) => p.skills?.includes("\n"))).toBeGreaterThan(0);
  });

  /*
   * El formato (negritas, colores...) lo lee otro lector (./excelRichText.ts),
   * por número de fila, y se descarta en las celdas donde no casa con el texto.
   * Si las filas se desalinearan (una fila de más, otra hoja), se perdería en
   * casi todas las cartas y la web lo enseñaría en texto plano sin avisar.
   */
  it("el formato casa con el texto en la mayoría de las cartas", () => {
    const conSkills = cuantas((p) => p.skills);
    expect(cuantas((p) => p.skillsRichText)).toBeGreaterThan(conSkills / 2);
  });

  it("el formato trae negritas, cursivas, subrayados y tamaños razonables", () => {
    const todos = fragmentos();
    expect(todos.some((f) => f.negrita)).toBe(true);
    expect(todos.some((f) => f.cursiva)).toBe(true);
    expect(todos.some((f) => f.subrayado)).toBe(true);
    const tamanos = todos
      .map((f) => f.tamanoFuentePuntos)
      .filter((t): t is number => t !== undefined);
    expect(tamanos.length).toBeGreaterThan(0);
    expect(tamanos.every((t) => t > 0 && t < 100)).toBe(true);
  });

  /*
   * El catálogo viaja al navegador como JSON (plugins/catalogoPersonajes.ts lo
   * genera al compilar). Un campo que no sobreviva a JSON (un Map, una Date,
   * un NaN) llegaría distinto de lo que se probó aquí: en el navegador no se
   * vuelve a leer el Excel. Falla si alguien añade un campo así a Personaje.
   */
  it("sobrevive tal cual a JSON", () => {
    expect(JSON.parse(JSON.stringify(personajes))).toEqual(personajes);
  });
});
