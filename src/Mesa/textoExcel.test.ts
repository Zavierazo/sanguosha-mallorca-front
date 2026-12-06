import { describe, expect, it } from "vitest";
import { estilosFragmento } from "./textoExcel";

/*
 * Los estilos en línea que salen del formato de una celda del Excel. El
 * color y la familia de fuente llegan tal cual del XML del fichero y van a un
 * `style`: lo que se protege es que no se pueda colar otra declaración CSS. Y
 * el tamaño: en skills manda el zoom de la ficha (--ficha-skills-size), así
 * que el tamaño del Excel se omite, pero el super/subíndice conserva el suyo,
 * que es relativo al texto que lo rodea.
 */

describe("estilosFragmento", () => {
  it("sólo acepta el color como #rrggbb", () => {
    expect(estilosFragmento({ texto: "x", color: "#1A2b3c" }).color).toBe("#1A2b3c");
    expect(estilosFragmento({ texto: "x", color: "red" }).color).toBeUndefined();
    expect(estilosFragmento({ texto: "x", color: "#abc" }).color).toBeUndefined();
    expect(
      estilosFragmento({ texto: "x", color: "#112233; background: url(x)" }).color
    ).toBeUndefined();
  });

  it("limpia la familia de fuente de todo lo que no sea letra, cifra, espacio, _ o -", () => {
    expect(
      estilosFragmento({ texto: "x", familiaFuente: 'Arial"; background: url(x)' }).fontFamily
    ).toBe('"Arial background urlx", sans-serif');
    expect(estilosFragmento({ texto: "x", familiaFuente: '";:' }).fontFamily).toBeUndefined();
  });

  it("pone el tamaño del Excel en pt, salvo que se pida omitirlo", () => {
    expect(estilosFragmento({ texto: "x", tamanoFuentePuntos: 11 }).fontSize).toBe("11pt");
    expect(
      estilosFragmento({ texto: "x", tamanoFuentePuntos: 11 }, true).fontSize
    ).toBeUndefined();
  });

  it("el super/subíndice conserva su tamaño relativo aunque se omita el del Excel", () => {
    const estilo = estilosFragmento(
      { texto: "x", tamanoFuentePuntos: 11, alineacionVertical: "superscript" },
      true
    );
    expect(estilo.verticalAlign).toBe("super");
    expect(estilo.fontSize).toBe("smaller");
  });
});
