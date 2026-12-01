/**
 * El Excel escribe la mano 🖐 (U+1F590), normalmente con U+FE0F. Un navegador
 * la pinta a color (amarilla) o, con FE0E, con el glifo fino de Segoe UI Symbol;
 * ninguno es el contorno grueso en negro de Segoe UI Emoji que se ve en Word.
 * Por eso se saca del texto y se dibuja con un SVG (`IconoMano.tsx`).
 */
const RE_MANO = /\uD83D\uDD90[\uFE0E\uFE0F]?/g;

export type TrozoTexto = { mano: boolean; texto: string };

export function contieneManoEmoji(texto: string | null | undefined): boolean {
  return !!texto && texto.includes("\uD83D\uDD90");
}

/** Parte el texto en trozos de texto normal y trozos "mano" (con su selector). */
export function trocearMano(texto: string): TrozoTexto[] {
  const trozos: TrozoTexto[] = [];
  let desde = 0;
  for (const m of Array.from(texto.matchAll(RE_MANO))) {
    const inicio = m.index ?? 0;
    if (inicio > desde) trozos.push({ mano: false, texto: texto.slice(desde, inicio) });
    trozos.push({ mano: true, texto: m[0] });
    desde = inicio + m[0].length;
  }
  if (desde < texto.length) trozos.push({ mano: false, texto: texto.slice(desde) });
  return trozos;
}
