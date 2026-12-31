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
    expect(leerFiltros("")).toEqual({ jugador: null, meses: 3, minimo: 3, todas: false, personaje: null });
  });

  it("basura o vacío dan el defecto; fuera de rango se recorta", () => {
    expect(leerFiltros("?meses=abc&minimo=2.5&jugador=")).toEqual({
      jugador: null,
      meses: 3,
      minimo: 3,
      todas: false,
      personaje: null,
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
        todas: false,
        personaje: null,
      });
    }
  });
});

describe("todas («Ver todas» del desglose)", () => {
  it("todas=1 va y vuelve; false no deja rastro", () => {
    const con = conFiltros("?jugador=Ana", { todas: true });
    expect(con).toBe("?jugador=Ana&todas=1");
    expect(leerFiltros(con).todas).toBe(true);
    expect(conFiltros(con, { todas: false })).toBe("?jugador=Ana");
  });

  it("sólo cuenta con «1» y con un jugador abierto", () => {
    expect(leerFiltros("?jugador=Ana&todas=0").todas).toBe(false);
    expect(leerFiltros("?jugador=Ana&todas=abc").todas).toBe(false);
    expect(leerFiltros("?todas=1").todas).toBe(false);
  });

  // Lo que hace la página al pulsar otro jugador o cerrarlo: vuelve a 10.
  it("cambiar de jugador con todas: false lo pliega", () => {
    expect(conFiltros("?jugador=Ana&todas=1", { jugador: "Bea", todas: false })).toBe(
      "?jugador=Bea"
    );
    expect(conFiltros("?jugador=Ana&todas=1", { jugador: null, todas: false })).toBe("");
  });
});

describe("personaje (el buscador)", () => {
  it("un excelID va y vuelve, junto a los demás filtros; null no deja rastro", () => {
    const con = conFiltros("?jugador=Ana", { personaje: 1234 });
    expect(con).toBe("?jugador=Ana&personaje=1234");
    expect(leerFiltros(con)).toMatchObject({ jugador: "Ana", personaje: 1234 });
    expect(conFiltros(con, { personaje: null })).toBe("?jugador=Ana");
  });

  it("lo que no es un excelID válido se lee como null", () => {
    for (const malo of ["", "abc", "0", "-3", "2.5", "1e3", "2147483648", "99999999999"]) {
      expect(leerFiltros(`?personaje=${malo}`).personaje).toBeNull();
    }
    expect(leerFiltros("?personaje=2147483647").personaje).toBe(2147483647);
  });
});