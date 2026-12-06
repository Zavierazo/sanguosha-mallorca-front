import React from "react";
import type { CSSProperties } from "react";
import type { PersonajeFragmentoTexto } from "../data";
import { contieneManoEmoji, trocearMano } from "./emojiTexto";
import IconoMano from "./IconoMano";

/*
 * Pintar el texto enriquecido de las celdas del Excel (skills, FAQ, LORE) en
 * la ficha del personaje. El formato lo extrae src/data/excelRichText.ts; aquí
 * sólo se traduce a estilos en línea, filtrando lo que viene de la celda
 * (color y familia de fuente) para que no se cuele CSS arbitrario.
 */

export function estilosFragmento(
  fragmento: PersonajeFragmentoTexto,
  omitirTamano = false
): CSSProperties {
  const estilo: CSSProperties = {};
  if (fragmento.negrita) estilo.fontWeight = 700;
  if (fragmento.cursiva) estilo.fontStyle = "italic";
  if (fragmento.subrayado || fragmento.tachado) {
    estilo.textDecorationLine = [
      fragmento.subrayado ? "underline" : "",
      fragmento.tachado ? "line-through" : "",
    ]
      .filter(Boolean)
      .join(" ");
    if (fragmento.subrayado === "double") estilo.textDecorationStyle = "double";
    if (fragmento.subrayado === "dotted") estilo.textDecorationStyle = "dotted";
    if (fragmento.subrayado === "dashed") estilo.textDecorationStyle = "dashed";
    if (fragmento.subrayado === "wavy") estilo.textDecorationStyle = "wavy";
  }
  if (fragmento.color && /^#[\da-f]{6}$/i.test(fragmento.color)) {
    estilo.color = fragmento.color;
  }
  if (fragmento.familiaFuente) {
    const familia = fragmento.familiaFuente.replace(/[^a-z\d _-]/gi, "").trim();
    if (familia) estilo.fontFamily = `"${familia}", sans-serif`;
  }
  // En skills se omite el tamaño absoluto del Excel para que el zoom (la
  // variable --ficha-skills-size del párrafo) mande. El super/subíndice se
  // mantiene porque "smaller" es relativo al texto heredado.
  if (
    !omitirTamano &&
    fragmento.tamanoFuentePuntos &&
    Number.isFinite(fragmento.tamanoFuentePuntos)
  ) {
    estilo.fontSize = `${fragmento.tamanoFuentePuntos}pt`;
  }
  if (fragmento.alineacionVertical) {
    estilo.verticalAlign = fragmento.alineacionVertical === "superscript" ? "super" : "sub";
    estilo.fontSize = "smaller";
  }
  return estilo;
}

/** Sustituye cada 🖐 del texto por el icono SVG monocromo (ver emojiTexto.ts). */
function conManoSvg(texto: string): React.ReactNode {
  if (!contieneManoEmoji(texto)) return texto;
  return trocearMano(texto).map((trozo, i) =>
    trozo.mano ? <IconoMano key={i} /> : <React.Fragment key={i}>{trozo.texto}</React.Fragment>
  );
}

export function renderTextoExcel(
  texto: string | null | undefined,
  fragmentos: PersonajeFragmentoTexto[] | null | undefined,
  omitirTamano = false
): React.ReactNode {
  if (fragmentos?.length) {
    return fragmentos.map((fragmento, indice) => (
      <span
        key={`${indice}-${fragmento.texto}`}
        style={estilosFragmento(fragmento, omitirTamano)}
      >
        {conManoSvg(fragmento.texto)}
      </span>
    ));
  }
  return texto ? conManoSvg(texto) : texto;
}
