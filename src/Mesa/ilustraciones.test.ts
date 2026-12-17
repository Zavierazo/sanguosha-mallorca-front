import { describe, expect, it } from "vitest";
import {
  ILUSTRACION_POR_DEFECTO,
  nombreEnBucket,
  nombreEnMesa,
  urlIlustracion,
} from "./ilustraciones";

const PROYECTO = "https://ejemplo.supabase.co";
const BASE = `${PROYECTO}/storage/v1/object/public/character_illustrations/`;

describe("urlIlustracion", () => {
  it("compone la URL pública del bucket con el nombre de la celda", () => {
    expect(urlIlustracion("budugen.jpg", PROYECTO)).toBe(`${BASE}budugen.jpg`);
    expect(urlIlustracion("  budugen.jpg ", `${PROYECTO}/`)).toBe(`${BASE}budugen.jpg`);
  });

  it("codifica espacios y caracteres reservados", () => {
    expect(urlIlustracion("zhao yun #2.jpg", PROYECTO)).toBe(
      `${BASE}${encodeURIComponent("zhao yun #2.jpg")}`
    );
  });

  // Storage no admite claves no ASCII: los ficheros con tildes se subieron sin
  // ellas y con _ZN, porque el nombre sin tildes puede ser otra carta.
  it("con tildes, las quita y añade _ZN antes de la extensión", () => {
    expect(urlIlustracion("xia_liyàn.jpg", PROYECTO)).toBe(`${BASE}xia_liyan_ZN.jpg`);
    expect(urlIlustracion("zhaoyǎn.jpg", PROYECTO)).toBe(`${BASE}zhaoyan_ZN.jpg`);
    expect(urlIlustracion("guānning.jpg", PROYECTO)).toBe(`${BASE}guanning_ZN.jpg`);
    // Ya descompuesto (NFD), igual.
    expect(urlIlustracion("sunsha\u0301o.jpg", PROYECTO)).toBe(`${BASE}sunshao_ZN.jpg`);
    expect(urlIlustracion("zhangyi.jpg", PROYECTO)).toBe(`${BASE}zhangyi.jpg`);
    expect(nombreEnBucket("zhangyì")).toBe("zhangyi_ZN");
  });

  it("sin imagen usa la silueta", () => {
    const silueta = `${BASE}${ILUSTRACION_POR_DEFECTO}`;
    expect(urlIlustracion(null, PROYECTO)).toBe(silueta);
    expect(urlIlustracion("", PROYECTO)).toBe(silueta);
    expect(urlIlustracion("   ", PROYECTO)).toBe(silueta);
  });

  it("un valor que intenta salir de la carpeta usa la silueta", () => {
    const silueta = `${BASE}${ILUSTRACION_POR_DEFECTO}`;
    expect(urlIlustracion("../otro/secreto.jpg", PROYECTO)).toBe(silueta);
    expect(urlIlustracion("sub/budugen.jpg", PROYECTO)).toBe(silueta);
    expect(urlIlustracion("sub\\budugen.jpg", PROYECTO)).toBe(silueta);
    expect(urlIlustracion("..", PROYECTO)).toBe(silueta);
  });

  it("sin URL de proyecto no hay imagen", () => {
    expect(urlIlustracion("budugen.jpg", "")).toBeNull();
    expect(urlIlustracion("budugen.jpg", "   ")).toBeNull();
  });
});

describe("nombreEnMesa", () => {
  it("prefiere el pinyin y cae en Name_EN si falta", () => {
    expect(nombreEnMesa({ nombre: "Sima Yi", nombrePinyin: "Sīmǎ Yì" })).toBe("Sīmǎ Yì");
    expect(nombreEnMesa({ nombre: "Sima Yi", nombrePinyin: "  " })).toBe("Sima Yi");
    expect(nombreEnMesa({ nombre: "Sima Yi" })).toBe("Sima Yi");
  });

  it("pone Prefijo_EN delante del nombre que enseña, con un espacio", () => {
    expect(nombreEnMesa({ nombre: "Cao Cao", nombrePinyin: "Cáo Cāo", prefijoEn: "SP" })).toBe(
      "SP Cáo Cāo"
    );
    expect(nombreEnMesa({ nombre: "Cao Cao", prefijoEn: "SP" })).toBe("SP Cao Cao");
    // Varios prefijos separados por espacio se quedan enteros.
    expect(nombreEnMesa({ nombre: "Cao Cao", prefijoEn: "OL SP" })).toBe("OL SP Cao Cao");
    expect(nombreEnMesa({ nombre: "Cao Cao", prefijoEn: "  " })).toBe("Cao Cao");
  });
});
