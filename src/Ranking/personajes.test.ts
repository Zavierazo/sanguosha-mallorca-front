import { describe, expect, it } from "vitest";
import {
  claveOpcionPersonaje,
  etiquetaOpcionPersonaje,
  excelIdInicialPersonaje,
  excelIdPersonajePorNivel,
  grupoDelNivel,
  opcionDelValor,
  reconciliarExcelIdPersonaje,
  sugerenciasPersonaje,
  sugerenciasPersonajeCompartidas,
} from "./personajes";

const catalogo = [
  { nombre: "Sūn Quán", nivel: 1, excelId: 101 },
  { nombre: "Cáo Cāo", nivel: 1, excelId: 102 },
  { nombre: "Ma Yunlu", nivel: 6.5, excelId: 103 },
  { nombre: "Zhang Fei", nivel: 6.5, excelId: 104 },
  { nombre: "Ahuinan", nivel: 6.5, excelId: 105 },
  { nombre: "Sūn Quán", nivel: 7, excelId: 106 },
  { nombre: "Diao Chan", nivel: 7, excelId: 107 },
  { nombre: "Diāo Chán", nivel: 7, excelId: 108 },
  { nombre: "sūn quán", nivel: 12, excelId: 109 },
];

describe("sugerenciasPersonaje", () => {
  it("partida de 6.5: primero del 1 al 6.5, en orden alfabético", () => {
    const op = sugerenciasPersonaje(catalogo, 6.5);
    expect(op.filter((o) => o.delNivel).map((o) => o.nombre)).toEqual([
      "Ahuinan",
      "Cáo Cāo",
      "Ma Yunlu",
      "Sūn Quán",
      "Zhang Fei",
    ]);
    expect(op.slice(0, 5).every((o) => o.delNivel)).toBe(true);
    expect(op.slice(5).every((o) => !o.delNivel)).toBe(true);
  });

  it("partida de 6: del 1 al 6, sin el 6.5", () => {
    const arriba = sugerenciasPersonaje(catalogo, 6)
      .filter((o) => o.delNivel)
      .map((o) => o.nombre);
    expect(arriba).toEqual(["Cáo Cāo", "Sūn Quán"]);
  });

  it("partida de 9: del 7 al 9, no los de 1 ni los de 12", () => {
    const op = sugerenciasPersonaje(
      [
        ...catalogo,
        { nombre: "Lú Zhí", nivel: 8, excelId: 110 },
        { nombre: "Ma Teng", nivel: 12, excelId: 111 },
      ],
      9
    );
    const arriba = op.filter((o) => o.delNivel).map((o) => o.nombre);
    expect(arriba).toEqual(["Diao Chan", "Diāo Chán", "Lú Zhí", "Sūn Quán"]);
    expect(op.find((o) => o.nombre === "Ma Teng")?.delNivel).toBe(false);
    expect(op.find((o) => o.nombre === "Cáo Cāo")?.delNivel).toBe(false);
  });

  it("partida de 13: el tramo empieza en 13", () => {
    expect(sugerenciasPersonaje(catalogo, 13).some((o) => o.delNivel)).toBe(false);
  });

  it("etiqueta del grupo", () => {
    expect(grupoDelNivel(9)).toBe("Niveles 7 a 9");
    expect(grupoDelNivel(5)).toBe("Niveles 1 a 5");
    expect(grupoDelNivel(6.5)).toBe("Niveles 1 a 6.5");
    expect(grupoDelNivel(7)).toBe("Nivel 7");
    expect(grupoDelNivel(14)).toBe("Niveles 13 a 14");
    expect(grupoDelNivel(15)).toBe("Nivel 15");
  });

  it("un nombre en varios niveles sale una vez por variante, con su fila exacta", () => {
    const op = sugerenciasPersonaje(catalogo, 7);
    const sun = op.filter((o) => o.nombre.toLowerCase() === "sūn quán");
    expect(sun.map(({ nivel, excelId, delNivel }) => ({ nivel, excelId, delNivel }))).toEqual([
      { nivel: 7, excelId: 106, delNivel: true },
      { nivel: 12, excelId: 109, delNivel: false },
      { nivel: 1, excelId: 101, delNivel: false },
    ]);
  });

  it("permite distinguir variantes con el mismo nombre en los niveles mostrados", () => {
    const opciones = sugerenciasPersonaje(
      [
        { nombre: "Páng Tǒng", nivel: 7, excelId: 701, dinastia: "Wu" },
        { nombre: "Páng Tǒng", nivel: 8, excelId: 801, dinastia: "Shu" },
      ],
      8
    );
    expect(opciones.map((opcion) => ({
      etiqueta: etiquetaOpcionPersonaje(opcion),
      excelId: opcion.excelId,
      dinastia: opcion.dinastia,
    }))).toEqual([
      { etiqueta: "Páng Tǒng  wgt 7, Wu", excelId: 701, dinastia: "Wu" },
      { etiqueta: "Páng Tǒng  wgt 8, Shu", excelId: 801, dinastia: "Shu" },
    ]);
  });

  it("muestra nivel y dinastía compactos y omite la dinastía vacía", () => {
    expect(etiquetaOpcionPersonaje({
      nombre: "Páng Tǒng",
      prefijo: null,
      nivel: 8,
      dinastia: "Shu",
      excelId: 801,
      delNivel: true,
    })).toBe("Páng Tǒng  wgt 8, Shu");
    expect(etiquetaOpcionPersonaje({
      nombre: "Páng Tǒng",
      prefijo: null,
      nivel: 7,
      dinastia: null,
      excelId: 701,
      delNivel: true,
    })).toBe("Páng Tǒng  wgt 7");
  });

  /*
   * Prefijo_EN va en la etiqueta (se ve y se busca: escribir "SP" filtra las
   * SP), pero no en `nombre`, que es lo que se guarda y con lo que se empareja
   * la carta. Si el prefijo entrara en `nombre`, al reabrir la ronda la carta
   * guardada dejaría de casar y se elegiría otra por nivel.
   */
  it("Prefijo_EN va en la etiqueta, no en el nombre ni en el orden", () => {
    const conSp = [
      { nombre: "Zhang Fei", nivel: 7, excelId: 401 },
      { nombre: "Cao Cao", nivel: 7, excelId: 402, prefijoEn: " SP " },
      { nombre: "Cao Cao", nivel: 7, excelId: 403, prefijoEn: "OL SP" },
    ];
    const op = sugerenciasPersonaje(conSp, 7);
    expect(op.map(etiquetaOpcionPersonaje)).toEqual([
      "SP Cao Cao  wgt 7",
      "OL SP Cao Cao  wgt 7",
      "Zhang Fei  wgt 7",
    ]);
    expect(op.map((o) => o.nombre)).toEqual(["Cao Cao", "Cao Cao", "Zhang Fei"]);
    expect(excelIdInicialPersonaje(conSp, "Cao Cao", 402, 7)).toBe(402);
    expect(reconciliarExcelIdPersonaje(conSp, "Cao Cao", 403, undefined, 7)).toBe(403);
  });

  it("usa la fila Excel para distinguir opciones con la misma etiqueta", () => {
    const [primera, segunda] = sugerenciasPersonaje(
      [
        { nombre: "Cao Cao", nivel: 12, excelId: 1201 },
        { nombre: "Cao Cao", nivel: 12, excelId: 1202 },
      ],
      12
    );
    expect(etiquetaOpcionPersonaje(primera)).toBe(etiquetaOpcionPersonaje(segunda));
    expect(claveOpcionPersonaje(primera)).not.toBe(claveOpcionPersonaje(segunda));
  });

  it("no fusiona variantes que sólo cambian en tildes", () => {
    const nombres = sugerenciasPersonaje(catalogo, 7).map((o) => o.nombre);
    expect(nombres).toContain("Diao Chan");
    expect(nombres).toContain("Diāo Chán");
  });

  it("nivel sin personajes: todo en otros niveles", () => {
    const op = sugerenciasPersonaje(catalogo, 15);
    expect(op.length).toBeGreaterThan(0);
    expect(op.every((o) => !o.delNivel)).toBe(true);
  });

  it("catálogo vacío", () => {
    expect(sugerenciasPersonaje([], 3)).toEqual([]);
  });

  it("reutiliza la lista ordenada para todos los controles del mismo nivel", () => {
    const personajes = [{ nombre: "Páng Tǒng", nivel: 8, excelId: 801 }];
    expect(sugerenciasPersonajeCompartidas(personajes, 8)).toBe(
      sugerenciasPersonajeCompartidas(personajes, 8)
    );
    expect(sugerenciasPersonajeCompartidas(personajes, 8)).not.toBe(
      sugerenciasPersonajeCompartidas(personajes, 7)
    );
  });
});

describe("excelIdPersonajePorNivel", () => {
  const duplicados = [
    { nombre: "Bu Luanshi", nivel: 5, excelId: 105 },
    { nombre: "Bu Luanshi", nivel: 7, excelId: 207 },
    { nombre: "Bu Luanshi", nivel: 9, excelId: 309 },
  ];

  it("elige la fila del nivel exacto en lugar de la primera coincidencia por nombre", () => {
    expect(excelIdPersonajePorNivel(duplicados, "Bu Luanshi", 7)).toBe(207);
  });

  it("si no hay nivel exacto, usa el nivel disponible más alto que no supere la partida", () => {
    expect(excelIdPersonajePorNivel(duplicados, "Bu Luanshi", 8)).toBe(207);
  });

  it("si todos los niveles superan el de la partida, usa el más bajo disponible", () => {
    expect(excelIdPersonajePorNivel(duplicados, "Bu Luanshi", 3)).toBe(105);
  });

  it("devuelve null cuando el nombre no está en el catálogo", () => {
    expect(excelIdPersonajePorNivel(duplicados, "Desconocido", 7)).toBeNull();
  });
});

describe("reconciliarExcelIdPersonaje", () => {
  const personajes = [
    { nombre: "Páng Tǒng", nivel: 7, excelId: 701 },
    { nombre: "Páng Tǒng", nivel: 8, excelId: 801 },
  ];

  it("preserva la fila recién elegida mientras aún no llega el nombre del formulario", () => {
    expect(reconciliarExcelIdPersonaje(personajes, null, 801, 801, 8)).toBe(801);
  });

  it("preserva la selección recién hecha aunque el formulario aún tenga el nombre anterior", () => {
    expect(reconciliarExcelIdPersonaje(personajes, "Páng Tǒng", 801, 801, 7)).toBe(801);
  });

  it("al limpiar el selector mantiene vacío el personaje durante la actualización", () => {
    expect(reconciliarExcelIdPersonaje(personajes, "Páng Tǒng", null, null, 8)).toBeNull();
  });

  it("aplica el fallback cuando la fila actual no concuerda con el nombre", () => {
    expect(reconciliarExcelIdPersonaje(personajes, "Páng Tǒng", 999, null, 8)).toBe(801);
  });
});

/**
 * Lo que se protege: al recargar con el modal abierto, el modal se monta antes
 * de que llegue el catálogo. Si en ese momento se descarta el excelId guardado,
 * cuando llega el catálogo se elige la carta "por nivel" y se guarda otra
 * versión del mismo nombre sin que se note.
 */
describe("excelIdInicialPersonaje", () => {
  const personajes = [
    { nombre: "Páng Tǒng", nivel: 7, excelId: 701 },
    { nombre: "Páng Tǒng", nivel: 8, excelId: 801 },
  ];

  it("sin catálogo conserva el excelId guardado", () => {
    expect(excelIdInicialPersonaje(null, "Páng Tǒng", 701, 8)).toBe(701);
  });

  it("y la reconciliación, cuando llega el catálogo, lo mantiene", () => {
    const inicial = excelIdInicialPersonaje(null, "Páng Tǒng", 701, 8);
    expect(reconciliarExcelIdPersonaje(personajes, "Páng Tǒng", inicial, undefined, 8)).toBe(701);
  });

  it("sin personaje apuntado no hay carta", () => {
    expect(excelIdInicialPersonaje(null, undefined, 701, 8)).toBeNull();
    expect(excelIdInicialPersonaje(personajes, "  ", 701, 8)).toBeNull();
  });

  it("con catálogo, una carta guardada que casa con el nombre se respeta", () => {
    expect(excelIdInicialPersonaje(personajes, "páng tǒng", 701, 8)).toBe(701);
  });

  it("con catálogo, una carta que no casa se resuelve por nivel", () => {
    expect(excelIdInicialPersonaje(personajes, "Páng Tǒng", 999, 8)).toBe(801);
    expect(excelIdInicialPersonaje(personajes, "Páng Tǒng", undefined, 7)).toBe(701);
  });
});

/*
 * El selector ofrece sólo las cartas del mazo de la mesa, pero el valor que ya
 * tiene el campo se resuelve contra el catálogo entero: una carta apuntada con
 * otro mazo (o desde un Raw Data) es válida y no puede salir en rojo como "No
 * está en el catálogo". Falla si opcionDelValor vuelve a mirar sólo las
 * ofrecidas.
 */
describe("opcionDelValor", () => {
  it("resuelve una carta del catálogo con su excelId, su nivel y su dinastía", () => {
    const catalogoConDinastia = [...catalogo, { nombre: "Lu Bu", nivel: 9, excelId: 200, dinastia: " QUN " }];
    expect(opcionDelValor(catalogoConDinastia, "Lu Bu", 200, 7)).toEqual({
      nombre: "Lu Bu", prefijo: null, nivel: 9, dinastia: "QUN", excelId: 200, delNivel: false,
    });
  });

  it("trae el prefijo de la carta resuelta, con el nombre sin prefijo", () => {
    const conSp = [{ nombre: "Cao Cao", nivel: 7, excelId: 300, prefijoEn: "SP" }];
    expect(opcionDelValor(conSp, "Cao Cao", 300, 7)).toMatchObject({
      nombre: "Cao Cao", prefijo: "SP", excelId: 300,
    });
  });

  it("sin excelId, o con uno de otro nombre, elige la carta del nombre por nivel", () => {
    expect(opcionDelValor(catalogo, "Sūn Quán", null, 9).excelId).toBe(106);
    expect(opcionDelValor(catalogo, "Sūn Quán", 107, 9).excelId).toBe(106);
  });

  it("un nombre que no está en el catálogo, o sin catálogo, queda sin excelId", () => {
    expect(opcionDelValor(catalogo, "Nadie", 101, 7)).toMatchObject({ excelId: null, nivel: 7 });
    expect(opcionDelValor(null, "Sūn Quán", 106, 7).excelId).toBeNull();
  });
});