import { existsSync, readdirSync, readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { parsearCatalogoPersonajes } from "../data/personajes";
import {
  datosDeFicha,
  JUEGOS,
  textoNiveles as textoNivelesReal,
  textoPrecio, trozosDeNotas, type Juego } from "./juegos";
import { problemasDelCatalogo, type ReferenciasCatalogo } from "./validarJuegos";

/*
 * La lista real se comprueba con reglas, no con su contenido: añadir juegos no
 * hace fallar nada salvo que la entrada esté mal. Lo que vigila es lo que
 * fallaría sin que nadie lo viera: una imagen con otras mayúsculas (en
 * Cloudflare da la web con 200 en vez de la imagen), un servidor escrito
 * distinto que en el Excel, un nivel que no existe, un id que no vale de
 * enlace o repetido (dos juegos compartirían /juegos?juego=<id>).
 */

const CARPETA_IMAGENES = new URL("../../public/img/juegos/", import.meta.url);

let referencias: ReferenciasCatalogo;

beforeAll(async () => {
  // La carpeta nace con el primer juego: sin ella no hay imágenes.
  const imagenes = existsSync(CARPETA_IMAGENES) ? readdirSync(CARPETA_IMAGENES) : [];
  const bytes = readFileSync(new URL("../../public/characters.xlsm", import.meta.url));
  const copia = new Uint8Array(bytes.byteLength);
  copia.set(bytes);
  const personajes = await parsearCatalogoPersonajes(copia.buffer);
  referencias = {
    imagenes: new Set(imagenes),
    servidores: new Set(personajes.map((p) => p.servidor).filter((s): s is string => !!s)),
  };
});

describe("JUEGOS (la lista real)", () => {
  it("cumple todas las reglas del catálogo", () => {
    expect(problemasDelCatalogo(JUEGOS, referencias)).toEqual([]);
  });

  it("lee servidores del Excel (si sale vacío, la columna Server se ha renombrado)", () => {
    expect(referencias.servidores.size).toBeGreaterThan(3);
  });
});

describe("problemasDelCatalogo (datos inventados)", () => {
  const ref: ReferenciasCatalogo = {
    imagenes: new Set(["sgs-ol.webp"]),
    servidores: new Set(["OL", "Mobile"]),
  };
  const bueno: Juego = {
    id: "sgs-ol",
    nombre: "Sanguosha OL",
    tipo: "oficial",
    personajes: 120,
    ui: "Nueva",
    precio: 35,
    imagen: "sgs-ol.webp",
    servidores: ["OL"],
    niveles: [{ desde: 1, hasta: 6.5 }],
    unboxing: "https://www.youtube.com/watch?v=x",
    compra: "https://example.com/sgs",
  };
  const problemas = (j: Partial<Juego>, otros: Juego[] = []) =>
    problemasDelCatalogo([...otros, { ...bueno, ...j }], ref);

  it("un juego bueno no da problemas", () => {
    expect(problemas({})).toEqual([]);
    expect(problemas({ precio: null, servidores: undefined, niveles: undefined })).toEqual([]);
    expect(problemas({ superado: true })).toEqual([]);
  });

  it("nombra el juego y el campo de cada problema", () => {
    expect(problemas({ servidores: ["ol"] })).toEqual([
      'sgs-ol · servidores: "ol" no está en la columna Server del Excel',
    ]);
    expect(problemas({ imagen: "SGS-OL.webp" })).toEqual([
      "sgs-ol · imagen: no existe public/img/juegos/SGS-OL.webp (con esas mayúsculas)",
    ]);
  });

  it("rechaza ids repetidos o que no valen de enlace", () => {
    expect(problemas({}, [bueno])).toEqual(["sgs-ol · id: repetido"]);
    for (const id of ["SGS-OL", "sgs ol", "sgs--ol", "-sgs", ""])
      expect(problemas({ id }).some((p) => p.includes("· id:"))).toBe(true);
  });

  it("rechaza niveles fuera de la lista o al revés", () => {
    expect(problemas({ niveles: [{ desde: 0, hasta: 5 }] })).toHaveLength(1);
    expect(problemas({ niveles: [{ desde: 6.4, hasta: 7 }] })).toHaveLength(1);
    expect(problemas({ niveles: [{ desde: 9, hasta: 3 }] })).toEqual([
      "sgs-ol · niveles: tramo 1: desde 9 es mayor que hasta 3",
    ]);
    expect(problemas({ niveles: [{ desde: 1, hasta: 8 }, { desde: 9, hasta: 3 }] })).toEqual([
      "sgs-ol · niveles: tramo 2: desde 9 es mayor que hasta 3",
    ]);
  });

  it("acepta varios tramos en orden y rechaza la lista vacía, desordenada o solapada", () => {
    const varios = [
      { desde: 1, hasta: 8 },
      { desde: 10, hasta: 10 },
      { desde: 12, hasta: 13 },
    ];
    expect(problemas({ niveles: varios })).toEqual([]);
    expect(problemas({ niveles: [] })).toEqual(["sgs-ol · niveles: lista vacía"]);
    expect(problemas({ niveles: [{ desde: 10, hasta: 10 }, { desde: 1, hasta: 8 }] })).toEqual([
      "sgs-ol · niveles: tramo 2 empieza antes de que acabe el anterior",
    ]);
    expect(problemas({ niveles: [{ desde: 1, hasta: 8 }, { desde: 8, hasta: 10 }] })).toHaveLength(1);
  });

  it("rechaza números negativos o no enteros y enlaces sin https", () => {
    expect(problemas({ personajes: -1 })).toHaveLength(1);
    expect(problemas({ personajes: 10.5 })).toHaveLength(1);
    expect(problemas({ precio: -5 })).toHaveLength(1);
    expect(problemas({ precio: Number.NaN })).toHaveLength(1);
    expect(problemas({ compra: "http://example.com" })).toHaveLength(1);
    expect(problemas({ unboxing: "youtube.com/x" })).toHaveLength(1);
  });

  it("quiere el chino en nombreChino, sin paréntesis alrededor", () => {
    expect(problemas({ nombreChino: "珍藏封印" })).toEqual([]);
    // Los paréntesis que son parte del nombre chino se quedan.
    expect(problemas({ nombreChino: "全武将奥义（OL版）" })).toEqual([]);
    expect(problemas({ nombre: "The Seal Collection (珍藏封印)" })).toEqual([
      "sgs-ol · nombre: lleva caracteres chinos (van en nombreChino)",
    ]);
    expect(problemas({ nombreChino: "" })).toHaveLength(1);
    expect(problemas({ nombreChino: " 珍藏封印" })).toHaveLength(1);
    expect(problemas({ nombreChino: "OL" })).toEqual(['sgs-ol · nombreChino: "OL" no lleva caracteres chinos']);
    expect(problemas({ nombreChino: "(珍藏封印)" })).toEqual([
      'sgs-ol · nombreChino: "(珍藏封印)" va entre paréntesis (quitarlos)',
    ]);
    expect(problemas({ nombreChino: "（珍藏封印）" })).toHaveLength(1);
  });

  it("rechaza un código vacío o con espacios", () => {
    expect(problemas({ codigo: "E0051" })).toEqual([]);
    expect(problemas({ codigo: "" })).toEqual(['sgs-ol · codigo: "" está vacío o tiene espacios']);
    expect(problemas({ codigo: "E 0051" })).toHaveLength(1);
  });

  it("rechaza enlaces http:// en las notas (no se enlazarían)", () => {
    expect(problemas({ notas: "Ver https://example.com/a." })).toEqual([]);
    expect(problemas({ notas: "Ver http://example.com/a." })).toEqual([
      "sgs-ol · notas: tiene un enlace http:// (usar https://)",
    ]);
  });

  it("propietarios: lista no vacía, sin nombres vacíos, con espacios sobrantes ni repetidos", () => {
    expect(problemas({ propietarios: ["Qtus", "Elías"] })).toEqual([]);
    expect(problemas({ propietarios: [] })).toEqual(["sgs-ol · propietarios: lista vacía (quitar el campo)"]);
    expect(problemas({ propietarios: [""] })).toHaveLength(1);
    expect(problemas({ propietarios: ["Qtus "] })).toEqual([
      'sgs-ol · propietarios: "Qtus " está vacío o tiene espacios al principio o al final',
    ]);
    // Como citext: "Alig" y "AliG" son el mismo jugador.
    expect(problemas({ propietarios: ["Alig", "AliG"] })).toEqual(['sgs-ol · propietarios: "AliG" repetido']);
  });

  it("acepta un año razonable y rechaza el resto", () => {
    expect(problemas({ anyo: 2022 })).toEqual([]);
    const tope = new Date().getFullYear() + 1;
    expect(problemas({ anyo: tope })).toEqual([]);
    expect(problemas({ anyo: 2007 })).toEqual([`sgs-ol · anyo: 2007 no es un año entre 2008 y ${tope}`]);
    expect(problemas({ anyo: 2022.5 })).toHaveLength(1);
    expect(problemas({ anyo: tope + 1 })).toHaveLength(1);
  });
});

describe("datosDeFicha", () => {
  // Cada dato en el mismo sitio en todas las fichas: si una casilla faltara,
  // las de detrás se recolocarían en la rejilla de dos columnas.
  const ETIQUETAS = [
    "Tipo", "UI", "Personajes", "Precio", "Año", "Código", "Servidores", "Niveles", "Propietarios",
  ];
  const minimo: Juego = {
    id: "x",
    nombre: "Serie X",
    tipo: "oficial",
    personajes: 450,
    ui: "Nueva",
    precio: null,
    imagen: "x.webp",
  };
  const etiquetas = (j: Juego) => datosDeFicha(j).map((d) => d.etiqueta);

  it("las mismas casillas en el mismo orden, también con la lista real", () => {
    expect(etiquetas(minimo)).toEqual(ETIQUETAS);
    for (const j of JUEGOS) expect(etiquetas(j), j.id).toEqual(ETIQUETAS);
  });

  it("lo que falta va como null; el precio sin confirmar es un valor", () => {
    expect(datosDeFicha(minimo).map((d) => d.valor)).toEqual([
      "Oficial", "Nueva", "450", "Precio sin confirmar", null, null, null, null, null,
    ]);
    expect(
      datosDeFicha({ ...minimo, servidores: [], niveles: [], propietarios: [] }).slice(6).map((d) => d.valor)
    ).toEqual([null, null, null]);
  });

  it("el año sale aunque el nombre ya lo lleve", () => {
    const valor = datosDeFicha({ ...minimo, nombre: "Serie X (2022)", anyo: 2022 })
      .find((d) => d.etiqueta === "Año")?.valor;
    expect(valor).toBe("2022");
  });

  it("con todos los datos", () => {
    const valores = datosDeFicha({
      ...minimo,
      precio: 9.5,
      anyo: 2023,
      codigo: "E10",
      servidores: ["OL", "HL"],
      niveles: [{ desde: 1, hasta: 6 }],
      propietarios: ["Qtus", "Elías"],
    }).map((d) => d.valor?.replace(/\u2060/g, ""));
    // Los propietarios en el orden en que están apuntados.
    expect(valores.slice(3)).toEqual(["9,50 €", "2023", "E10", "OL, HL", "1–6", "Qtus, Elías"]);
  });
});

describe("trozosDeNotas", () => {
  it("sin enlaces devuelve el texto entero", () => {
    expect(trozosDeNotas("Hola\nadiós")).toEqual([{ tipo: "texto", texto: "Hola\nadiós" }]);
    expect(trozosDeNotas("")).toEqual([]);
  });

  it("separa un enlace a mitad de frase", () => {
    expect(trozosDeNotas("Mira https://a.com/x?y=1&z=2 y ya")).toEqual([
      { tipo: "texto", texto: "Mira " },
      { tipo: "enlace", url: "https://a.com/x?y=1&z=2" },
      { tipo: "texto", texto: " y ya" },
    ]);
  });

  it("deja la puntuación final fuera del enlace", () => {
    expect(trozosDeNotas("(ver: https://a.com/b).")).toEqual([
      { tipo: "texto", texto: "(ver: " },
      { tipo: "enlace", url: "https://a.com/b" },
      { tipo: "texto", texto: ")." },
    ]);
  });

  it("no enlaza http://", () => {
    expect(trozosDeNotas("http://a.com")).toEqual([{ tipo: "texto", texto: "http://a.com" }]);
  });
});

describe("textoNiveles", () => {
  // Sin el U+2060 que impide partir "12–13" en dos líneas.
  const textoNiveles = (...args: Parameters<typeof textoNivelesReal>) =>
    textoNivelesReal(...args).replace(/\u2060/g, "");

  it("no deja partir un tramo por la raya", () => {
    expect(textoNivelesReal([{ desde: 12, hasta: 13 }])).toBe("12–\u206013");
  });

  it("un tramo, sin prefijo (la etiqueta de la ficha ya dice «Niveles»)", () => {
    expect(textoNiveles([{ desde: 6.5, hasta: 6.5 }])).toBe("6.5");
    expect(textoNiveles([{ desde: 1, hasta: 6 }])).toBe("1–6");
  });

  it("varios tramos, con los de un valor como número suelto", () => {
    expect(textoNiveles([{ desde: 1, hasta: 8 }, { desde: 10, hasta: 10 }])).toBe("1–8 y 10");
    expect(
      textoNiveles([
        { desde: 1, hasta: 8 },
        { desde: 10, hasta: 10 },
        { desde: 12, hasta: 13 },
      ])
    ).toBe("1–8, 10 y 12–13");
    expect(textoNiveles([{ desde: 8, hasta: 8 }, { desde: 10, hasta: 10 }])).toBe("8 y 10");
  });

  it("tramos pegados (partidos para dejar fuera el 6.5) se enseñan tal cual", () => {
    expect(textoNiveles([{ desde: 1, hasta: 6 }, { desde: 7, hasta: 8 }])).toBe("1–6 y 7–8");
  });
});

describe("textoPrecio", () => {
  it("formatea en es-ES", () => {
    expect(textoPrecio(null)).toBe("Precio sin confirmar");
    expect(textoPrecio(0)).toBe("Gratis");
    expect(textoPrecio(35)).toBe("35 €");
    expect(textoPrecio(12.5)).toBe("12,50 €");
  });
});
