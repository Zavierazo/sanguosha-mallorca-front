import { describe, expect, it } from "vitest";
import { conFiltros, leerFiltros } from "./urlPersonajes";

/**
 * Lo que se protege: que una URL rota o vieja no rompa la página (cae en los
 * defectos y en los rangos de los campos), que los defectos no ensucien la
 * URL, y que un nombre con espacios o tildes vaya y vuelva igual, porque es
 * lo que reabre el desglose al volver de una ficha.
 */

describe("leerFiltros", () => {
  it("sin parámetros, los valores por defecto y ningún jugador", () => {
    expect(leerFiltros("")).toEqual({ jugador: null, meses: 3, minimo: 3 });
  });

  it("basura o vacío dan el defecto; fuera de rango se recorta", () => {
    expect(leerFiltros("?meses=abc&minimo=2.5&jugador=")).toEqual({
      jugador: null,
      meses: 3,
      minimo: 3,
    });
    expect(leerFiltros("?meses=0&minimo=999")).toMatchObject({ meses: 1, minimo: 50 });
    expect(leerFiltros("?meses=500&minimo=-4")).toMatchObject({ meses: 120, minimo: 1 });
  });
});

describe("conFiltros", () => {
  it("los valores por defecto no aparecen en la URL", () => {
    expect(conFiltros("?meses=12&minimo=5", { meses: 3, minimo: 3 })).toBe("");
    expect(conFiltros("", { meses: 12 })).toBe("?meses=12");
  });

  it("jugador null quita el parámetro; los ajenos se conservan", () => {
    expect(conFiltros("?otro=1&jugador=Ana", { jugador: null })).toBe("?otro=1");
    expect(conFiltros("?otro=1", { minimo: 5 })).toBe("?otro=1&minimo=5");
  });

  it("un nombre con espacios y tildes va y vuelve igual", () => {
    for (const nombre of ["Han Jin", "Capitán", "Zhōu & Yú"]) {
      expect(leerFiltros(conFiltros("?meses=12", { jugador: nombre }))).toEqual({
        jugador: nombre,
        meses: 12,
        minimo: 3,
      });
    }
  });
});
