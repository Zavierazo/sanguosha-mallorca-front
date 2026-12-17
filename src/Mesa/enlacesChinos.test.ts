import { describe, expect, it } from "vitest";
import { crearEnlacesChinos, nombreSinPrefijo } from "./enlacesChinos";

describe("enlaces chinos del personaje", () => {
  it("genera enlaces Moegirl y Moegirl UK con el nombre chino codificado", () => {
    const enlaces = crearEnlacesChinos(" 吉邈吉穆 ", "HL");
    const nombreCodificado = encodeURIComponent("吉邈吉穆");

    expect(enlaces).toEqual([
      {
        texto: "Moegirl",
        url: `https://zh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:${nombreCodificado}`,
      },
      {
        texto: "Moegirl UK",
        url: `https://moegirl.uk/%E4%B8%89%E5%9B%BD%E6%9D%80:${nombreCodificado}`,
      },
      {
        texto: "Biwiki",
        url: `https://wiki.biligame.com/sgs/${nombreCodificado}`,
      },
    ]);
  });

  it.each([
    ["HL", "sgs"],
    ["Mobile", "msgs"],
    ["OL", "sgsol"],
    ["欢乐杀", "hsgs"],
  ])("elige Biwiki para el servidor %s", (servidor, ruta) => {
    const enlaces = crearEnlacesChinos("测试角色", servidor);

    expect(enlaces[2]).toEqual({
      texto: "Biwiki",
      url: `https://wiki.biligame.com/${ruta}/${encodeURIComponent("测试角色")}`,
    });
  });

  it("quita el prefijo sólo en Moegirl y Moegirl UK", () => {
    const enlaces = crearEnlacesChinos("神姜维", "HL", "★|神");
    const sinPrefijo = encodeURIComponent("姜维");

    expect(enlaces.map((e) => e.url)).toEqual([
      `https://zh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:${sinPrefijo}`,
      `https://moegirl.uk/%E4%B8%89%E5%9B%BD%E6%9D%80:${sinPrefijo}`,
      `https://wiki.biligame.com/sgs/${encodeURIComponent("神姜维")}`,
    ]);
  });

  it("omite Biwiki para servidores no admitidos y todos los enlaces si no hay nombre", () => {
    expect(crearEnlacesChinos("测试角色", "海外")).toHaveLength(2);
    expect(crearEnlacesChinos("  ", "HL")).toEqual([]);
    expect(crearEnlacesChinos(null, "HL")).toEqual([]);
  });
});

describe("nombreSinPrefijo", () => {
  it.each([
    ["神姜维", "★|神", "姜维"],
    ["★姜维", "★|神", "姜维"],
    // Una sola vez: tras quitar 神 no se vuelve a mirar.
    ["神★姜维", "★|神", "★姜维"],
    ["神姜维", " ★ || 神 ", "姜维"],
    [" 神姜维 ", null, "神姜维"],
    ["神姜维", "", "神姜维"],
    ["神姜维", "界", "神姜维"],
    // No quedaría nada: el nombre entero.
    ["神", "神", "神"],
  ])("%s con %s da %s", (nombre, prefijos, esperado) => {
    expect(nombreSinPrefijo(nombre, prefijos)).toBe(esperado);
  });
});
