import { describe, expect, it } from "vitest";
import { conPrefijo, nombreApuntado, nombreConPrefijo } from "./nombrePersonaje";

describe("Prefijo_EN en el nombre mostrado", () => {
  it("va delante con un espacio y se queda entero si son varios", () => {
    expect(conPrefijo("SP", "Cao Cao")).toBe("SP Cao Cao");
    expect(conPrefijo(" OL SP ", "Cao Cao")).toBe("OL SP Cao Cao");
    expect(conPrefijo("  ", "Cao Cao")).toBe("Cao Cao");
    expect(conPrefijo(undefined, "Cao Cao")).toBe("Cao Cao");
    expect(nombreConPrefijo({ nombre: "Cao Cao", prefijoEn: "SP" })).toBe("SP Cao Cao");
  });

  // La tabla de Ranking pinta el nombre guardado: el prefijo sólo se añade si
  // la carta del catálogo es la de ese nombre.
  it("en una celda apuntada, sólo con la carta que casa con el nombre", () => {
    const sp = { nombre: "Cao Cao", prefijoEn: "SP" };
    expect(nombreApuntado("Cao Cao", sp)).toBe("SP Cao Cao");
    expect(nombreApuntado("cao cao", sp)).toBe("SP cao cao");
    expect(nombreApuntado("Liu Bei", sp)).toBe("Liu Bei");
    expect(nombreApuntado("Cao Cao", undefined)).toBe("Cao Cao");
    expect(nombreApuntado("Cao Cao", { nombre: "Cao Cao" })).toBe("Cao Cao");
  });
});
