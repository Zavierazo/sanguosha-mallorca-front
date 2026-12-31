/**
 * El catálogo de Kingdom Wars: la hoja `personajes` de public/KW_characters.xlsx.
 *
 * Corre al compilar (plugins/catalogoKw.ts) y en los tests; el navegador recibe
 * la lista ya hecha en `virtual:catalogo-kw`. Un error aquí impide compilar, y
 * su mensaje dice la fila del Excel.
 *
 * Cada fila es una imagen. Un personaje de una sola dinastía es una fila
 * `common`. Uno de varias tiene dos: la 普将 (su dinastía principal, `QUN001`)
 * y la 客将 (todas, `QUN(&WEI&HAN&WU&SHU)001`); se unen por la dinastía
 * principal más el número, que es la identidad de la carta (`QUN001`): la que
 * se guarda en la mano y en la BD (script 46).
 */

export const DINASTIAS_KW = ["HAN", "JIN", "WU", "SHU", "WEI", "QUN"] as const;
export type DinastiaKw = (typeof DINASTIAS_KW)[number];

export const esDinastiaKw = (v: unknown): v is DinastiaKw =>
  typeof v === "string" && (DINASTIAS_KW as readonly string[]).includes(v);

/** Una imagen de la carta con el nombre que lleva. */
export interface VarianteKw {
  nombre: string;
  /** Fichero en la raíz del bucket público `KW_characters`. */
  imagen: string;
}

export interface PersonajeKw {
  /** Dinastía principal + número: "QUN001", "HAN016A". */
  id: string;
  pack: string;
  /** La principal primero; después las del paréntesis, en su orden. */
  dinastias: DinastiaKw[];
  /** La fila `common` o la 普将: la que se enseña con la dinastía principal. */
  principal: VarianteKw;
  /** La fila 客将: la que se enseña con cualquier otra dinastía. */
  invitado?: VarianteKw;
}

export const HOJA_KW = "personajes";
const CABECERAS = ["Code", "State", "Dynasty", "Name", "Image", "Pack"] as const;

/** `QUN(&WEI&HAN)001` → principal, otras y número. */
const CODIGO = /^([A-Z]+)((?:\(&[A-Z]+(?:&[A-Z]+)*\)))?(\d+[A-Z]?)$/;

type Estado = "common" | "principal" | "invitado";

const estadoDe = (celda: string): Estado | null => {
  const v = celda.trim();
  if (v.toLowerCase() === "common") return "common";
  if (v === "普将" || v === "普將") return "principal";
  if (v === "客将" || v === "客將") return "invitado";
  return null;
};

/** Un nombre de fichero que Storage acepta y que no sale de la raíz del bucket. */
const imagenValida = (v: string): boolean =>
  /^[\x21-\x7e]+$/.test(v) && !v.includes("/") && !v.includes("\\") && !v.includes("..");

const texto = (celda: unknown): string =>
  celda === null || celda === undefined ? "" : String(celda).trim();

interface Fila {
  fila: number;
  id: string;
  estado: Estado;
  dinastias: DinastiaKw[];
  variante: VarianteKw;
  pack: string;
}

/**
 * Las filas de la hoja (la primera, las cabeceras) convertidas al catálogo,
 * ordenado por id. Lanza con la fila del Excel si algo no cuadra.
 */
export function parsearFilasKw(filas: readonly (readonly unknown[])[]): PersonajeKw[] {
  const cabeceras = (filas[0] ?? []).map(texto);
  const columna = Object.fromEntries(
    CABECERAS.map((c) => [c, cabeceras.indexOf(c)])
  ) as Record<(typeof CABECERAS)[number], number>;
  const faltan = CABECERAS.filter((c) => columna[c] < 0);
  if (faltan.length > 0) {
    throw new Error(`La hoja "${HOJA_KW}" no tiene las columnas: ${faltan.join(", ")}.`);
  }

  const leidas: Fila[] = [];
  filas.slice(1).forEach((celdas, i) => {
    const fila = i + 2;
    const valor = (c: (typeof CABECERAS)[number]) => texto(celdas[columna[c]]);
    if (CABECERAS.every((c) => valor(c) === "")) return;
    const error = (motivo: string) =>
      new Error(`KW_characters.xlsx, fila ${fila}: ${motivo}`);

    const codigo = valor("Code").toUpperCase();
    const partes = CODIGO.exec(codigo);
    if (!partes) throw error(`el código "${valor("Code")}" no tiene la forma QUN001 o QUN(&WEI)001.`);
    const [, principal, parentesis = "", numero] = partes;
    const dinastias = [principal, ...parentesis.replace(/[()]/g, "").split("&").filter(Boolean)];
    const desconocida = dinastias.find((d) => !esDinastiaKw(d));
    if (desconocida) throw error(`dinastía desconocida "${desconocida}".`);
    if (new Set(dinastias).size !== dinastias.length) throw error("una dinastía repetida en el código.");
    if (valor("Dynasty").toUpperCase() !== principal + parentesis) {
      throw error(`la columna Dynasty ("${valor("Dynasty")}") no coincide con el código.`);
    }

    const estado = estadoDe(valor("State"));
    if (!estado) throw error(`State "${valor("State")}" no es common, 普将 ni 客将.`);
    if (estado === "invitado" ? dinastias.length < 2 : dinastias.length !== 1) {
      throw error(
        estado === "invitado"
          ? "una fila 客将 tiene que tener varias dinastías."
          : `una fila ${valor("State")} tiene que tener una sola dinastía.`
      );
    }

    const nombre = valor("Name");
    if (!nombre) throw error("falta el nombre.");
    const imagen = valor("Image");
    if (!imagenValida(imagen)) throw error(`la imagen "${imagen}" no es un nombre de fichero válido.`);
    const pack = valor("Pack");
    if (!pack) throw error("falta el pack.");

    leidas.push({
      fila,
      id: principal + numero,
      estado,
      dinastias: dinastias as DinastiaKw[],
      variante: { nombre, imagen },
      pack,
    });
  });

  const porId = new Map<string, Fila[]>();
  for (const f of leidas) porId.set(f.id, [...(porId.get(f.id) ?? []), f]);

  const catalogo: PersonajeKw[] = [];
  for (const [id, grupo] of porId) {
    const filasTexto = grupo.map((f) => f.fila).join(" y ");
    const common = grupo.filter((f) => f.estado === "common");
    const principales = grupo.filter((f) => f.estado === "principal");
    const invitados = grupo.filter((f) => f.estado === "invitado");
    if (common.length === 1 && grupo.length === 1) {
      const [f] = common;
      catalogo.push({ id, pack: f.pack, dinastias: f.dinastias, principal: f.variante });
      continue;
    }
    if (principales.length === 1 && invitados.length === 1 && grupo.length === 2) {
      const [p] = principales;
      const [k] = invitados;
      if (p.pack !== k.pack) {
        throw new Error(
          `KW_characters.xlsx, filas ${filasTexto}: las dos filas de ${id} tienen packs distintos.`
        );
      }
      catalogo.push({
        id,
        pack: p.pack,
        dinastias: k.dinastias,
        principal: p.variante,
        invitado: k.variante,
      });
      continue;
    }
    if (grupo.length === 1) {
      const [f] = grupo;
      throw new Error(
        `KW_characters.xlsx, fila ${f.fila}: la fila ${f.estado === "principal" ? "普将" : "客将"} de ${id} no tiene su ${f.estado === "principal" ? "客将" : "普将"}.`
      );
    }
    throw new Error(`KW_characters.xlsx, filas ${filasTexto}: el código ${id} está repetido.`);
  }

  return catalogo.sort((a, b) => a.id.localeCompare(b.id));
}

/** Los packs del catálogo, sin repetir y en orden. */
export const packsDelCatalogo = (catalogo: readonly PersonajeKw[]): string[] =>
  [...new Set(catalogo.map((p) => p.pack))].sort((a, b) => a.localeCompare(b));
