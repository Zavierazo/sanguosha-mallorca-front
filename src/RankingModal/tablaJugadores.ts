/*
 * La tabla de una mesa de N jugadores, sacada de la página de reglas de su
 * sistema (`reglamento.href` de ./sistemas.ts, en public/docs). La enseñan el
 * botón "📊 Puntos" de la Mesa y el enlace de las reglas de Ranking
 * (./PuntosModal.tsx).
 *
 * El contrato con esas páginas, escritas a mano: cada mesa va en un
 * `<section id="jugadores-N">` con una `<table>` dentro, la primera fila es la
 * cabecera y cada `<br>` parte una celda en líneas. Se lee con texto y no con
 * DOMParser para poder probarlo en Node (vitest corre sin DOM); el resultado
 * es texto plano, que React pinta sin `innerHTML`.
 */

export interface TablaJugadores {
  /** La primera fila: la esquina (casi siempre vacía) y los finales de partida. */
  cabecera: string[];
  /** El resto: cada fila, sus celdas, y cada celda, sus líneas. */
  filas: string[][][];
}

const ENTIDADES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodificar(texto: string): string {
  return texto.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entera, nombre: string) => {
    if (nombre[0] === "#") {
      const codigo =
        nombre[1] === "x" || nombre[1] === "X"
          ? parseInt(nombre.slice(2), 16)
          : parseInt(nombre.slice(1), 10);
      return Number.isFinite(codigo) && codigo <= 0x10ffff ? String.fromCodePoint(codigo) : entera;
    }
    return ENTIDADES[nombre.toLowerCase()] ?? entera;
  });
}

/** Las líneas de una celda: partida por `<br>`, sin etiquetas ni líneas vacías. */
function lineasDe(celda: string): string[] {
  return celda
    .split(/<br\s*\/?>/i)
    .map((trozo) => decodificar(trozo.replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim())
    .filter((linea) => linea !== "");
}

function celdasDe(fila: string): string[][] {
  return Array.from(fila.matchAll(/<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi), (m) => lineasDe(m[2]));
}

/**
 * La tabla de la mesa de `n` jugadores de una página de reglas, o null si la
 * página no la tiene (otro marcado, o la SPA devuelta en lugar de la página).
 */
export function tablaDeJugadores(html: string, n: number): TablaJugadores | null {
  if (!Number.isInteger(n)) return null;
  const seccion = new RegExp(
    `<section\\b[^>]*\\bid=["']jugadores-${n}["'][^>]*>([\\s\\S]*?)</section>`,
    "i"
  ).exec(html);
  if (!seccion) return null;
  const tabla = /<table\b[^>]*>([\s\S]*?)<\/table>/i.exec(seccion[1]);
  if (!tabla) return null;
  const filas = Array.from(tabla[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi), (m) =>
    celdasDe(m[1])
  ).filter((celdas) => celdas.length > 0);
  if (filas.length < 2) return null;
  const [cabecera, ...resto] = filas;
  return { cabecera: cabecera.map((lineas) => lineas.join(" ")), filas: resto };
}
