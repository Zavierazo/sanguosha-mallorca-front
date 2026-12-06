import readXlsxFile from "read-excel-file/browser";
import type { Personaje, PersonajeFragmentoTexto } from "./types";
import { extraerFormatoTextoExcel } from "./excelRichText";

const NIVELES_VALIDOS = new Set([
  ...Array.from({ length: 15 }, (_, indice) => indice + 1),
  6.5,
]);
const NIVELES_REMAPEADOS = new Map([
  [6.4, 6.5],
  [7.4, 8],
]);

/**
 * Cabeceras de la hoja `Personajes` que se leen por nombre. Si se renombra una
 * columna del Excel hay que cambiarla aquí y en BD/migration/personajes/
 * generar_24.py (`CABECERAS`), que lee las mismas.
 */
/**
 * Valor de la columna opcional `isStealth`. En el Excel son booleanos de
 * verdad, pero se aceptan también las formas que alguien podría teclear a mano
 * (1, "true", "sí"...). Cualquier otra cosa, incluida la celda vacía, es false:
 * ante la duda, el personaje se enseña.
 */
export function leerEsStealth(valor: unknown): boolean {
  if (valor === true || valor === 1) return true;
  if (typeof valor !== "string") return false;
  return ["true", "verdadero", "1", "sí", "si", "yes", "x"].includes(
    valor.trim().toLowerCase()
  );
}

/** El mayor `integer` de PostgreSQL: el tipo de `personajes.excel_id`. */
const EXCEL_ID_MAXIMO = 2_147_483_647;

const CABECERAS = {
  codigo: "code",
  nombre: "Name_EN",
  nivel: "wgt",
  servidor: "Server",
  expansion: "Expansion",
  dinastia: "Dynasty",
  nombreDorso: "name_ZH",
  // Identificador único por línea: sustituye al número de fila, que cambia al
  // reordenar la hoja.
  excelId: "excelID",
} as const;

/** Convierte la hoja `Personajes` del Excel público al catálogo del selector. */
export async function parsearCatalogoPersonajes(
  archivo: ArrayBuffer
): Promise<Personaje[]> {
  // readXlsxFile y no readSheet(archivo, "Personajes"): medido el 2026-12, leer
  // sólo esa hoja no ahorra tiempo (las demás son pequeñas; el coste es la
  // propia hoja y sharedStrings) y readSheet arrastra el parser de esquemas de
  // la biblioteca: +14 kB en el trozo del catálogo.
  const hojas = await readXlsxFile(archivo);
  const hoja = hojas.find(({ sheet }) => sheet === "Personajes");
  if (!hoja) {
    throw new Error('El archivo characters.xlsm no contiene la hoja "Personajes".');
  }
  const datosHoja = hoja.data;

  const encabezados = datosHoja[0] ?? [];
  const columnaNombre = encabezados.indexOf(CABECERAS.nombre);
  const columnaNivel = encabezados.indexOf(CABECERAS.nivel);
  const columnaExcelId = encabezados.indexOf(CABECERAS.excelId);
  if (columnaNombre < 0 || columnaNivel < 0 || columnaExcelId < 0) {
    throw new Error(
      `La hoja "Personajes" debe tener las columnas "${CABECERAS.nombre}", "${CABECERAS.nivel}" y "${CABECERAS.excelId}".`
    );
  }
  const columnasFicha = {
    hp: encabezados.indexOf("HP"),
    shield: encabezados.indexOf("Shield"),
    charges: encabezados.indexOf("charge"),
    skills: encabezados.indexOf("Skills"),
    additionalSkills: encabezados.indexOf("AdditionalSkills"),
    faq: encabezados.indexOf("FAQ"),
    lore: encabezados.indexOf("LORE"),
    servidor: encabezados.indexOf(CABECERAS.servidor),
    expansion: encabezados.indexOf(CABECERAS.expansion),
    version: encabezados.indexOf("Version"),
    dinastia: encabezados.indexOf(CABECERAS.dinastia),
    nombreDorso: encabezados.indexOf(CABECERAS.nombreDorso),
    // Parte de la clave de la carta en la base de datos: sin ella no se puede
    // guardar el personaje de una puntuación.
    codigo: encabezados.indexOf(CABECERAS.codigo),
  } as const;
  const faltanColumnasFicha = Object.entries(columnasFicha)
    .filter(([, indice]) => indice < 0)
    .map(([campo]) => campo);
  if (faltanColumnasFicha.length > 0) {
    throw new Error(
      `Faltan columnas de ficha en characters.xlsm: ${faltanColumnasFicha.join(", ")}.`
    );
  }
  // Opcionales a propósito: fuera de `columnasFicha` para que su ausencia no
  // tumbe la carga del catálogo entero.
  const columnaShortLore = encabezados.indexOf("ShortLore");
  const columnaAltVersions = encabezados.indexOf("alternative versions");
  // Sólo para la Mesa (nombre mostrado e ilustración). Ninguna de las dos
  // entra en la clave de la carta: la BD sigue identificándola por `Name_EN`.
  const columnaNombrePinyin = encabezados.indexOf("Name_Pinyin");
  const columnaImagen = encabezados.indexOf("image");
  // Sólo para la Mesa (qué se oculta hasta que su dueño lo revela). Fuera de la
  // clave de la carta: generar_24.py no la lee y no hace falta.
  const columnaStealth = encabezados.indexOf("isStealth");
  // Sólo para el reparto automático de la Mesa (src/Mesa/reparto.ts).
  const columnaRuler = encabezados.indexOf("isRuler");
  const columnaPracticoOffline = encabezados.indexOf("Práctico offline");
  // El formato (negritas, colores) es decorativo: si no se puede leer (el
  // Excel guardado con otra herramienta, un XML que el lector no entiende),
  // las fichas salen en texto plano. Lo que no puede pasar es que tumbe el
  // catálogo: sin él, Ranking no deja guardar ninguna fila con personaje.
  let formatoPorFila: ReturnType<typeof extraerFormatoTextoExcel> = new Map();
  try {
    formatoPorFila = extraerFormatoTextoExcel(archivo, encabezados);
  } catch (error) {
    console.warn(
      "No se ha podido leer el formato del texto de characters.xlsm: las fichas salen sin formato.",
      error
    );
  }

  const personajes: Personaje[] = [];
  const filaPorExcelId = new Map<number, number>();
  const filas = datosHoja.slice(1);
  for (let indice = 0; indice < filas.length; indice += 1) {
    const fila = filas[indice];
    const nombre = fila[columnaNombre];
    if (nombre == null || nombre === "") continue;
    if (typeof nombre !== "string" || !nombre.trim()) {
      throw new Error(`Nombre inválido en la fila ${indice + 2} de characters.xlsm.`);
    }

    const nivelCrudo = fila[columnaNivel];
    // Sin nivel asignado no se puede ofrecer en un selector que muestra los
    // niveles del personaje y la base de datos tampoco admite esa fila.
    if (
      nivelCrudo == null ||
      nivelCrudo === "" ||
      (typeof nivelCrudo === "string" && !nivelCrudo.trim())
    ) {
      continue;
    }

    const nivelNumerico =
      typeof nivelCrudo === "number"
        ? nivelCrudo
        : typeof nivelCrudo === "string"
          ? Number(nivelCrudo.trim())
          : Number.NaN;
    if (!Number.isFinite(nivelNumerico)) {
      throw new Error(`Nivel inválido en la fila ${indice + 2} de characters.xlsm.`);
    }

    const nivel = NIVELES_REMAPEADOS.get(nivelNumerico) ?? nivelNumerico;
    if (!NIVELES_VALIDOS.has(nivel)) {
      throw new Error(
        `Nivel ${nivelNumerico} no admitido en la fila ${indice + 2} de characters.xlsm.`
      );
    }
    const textoCelda = (columna: number): string | null => {
      const valor = fila[columna];
      if (valor == null || valor === "") return null;
      return String(valor).trim() || null;
    };

    // Un excelID vacío o repetido haría que dos cartas se confundieran sin
    // avisar (en la mesa, en el borrador y al guardar): se falla a la vista.
    // Tiene que ser positivo y caber en un `integer` de PostgreSQL: la BD
    // (`personajes.excel_id`, check > 0) lo rechazaría al guardar, y el
    // borrador del modal descarta un id <= 0 (y con él todos los de la ronda).
    const excelIdCrudo = fila[columnaExcelId];
    if (
      typeof excelIdCrudo !== "number" ||
      !Number.isInteger(excelIdCrudo) ||
      excelIdCrudo < 1 ||
      excelIdCrudo > EXCEL_ID_MAXIMO
    ) {
      throw new Error(
        `excelID vacío, no numérico o fuera de rango (tiene que ser un entero de 1 a ${EXCEL_ID_MAXIMO}) en la fila ${indice + 2} de characters.xlsm (${nombre.trim()}).`
      );
    }
    const filaPrevia = filaPorExcelId.get(excelIdCrudo);
    if (filaPrevia !== undefined) {
      throw new Error(
        `excelID ${excelIdCrudo} repetido en las filas ${filaPrevia} y ${indice + 2} de characters.xlsm.`
      );
    }
    filaPorExcelId.set(excelIdCrudo, indice + 2);

    const formato = formatoPorFila.get(indice + 2);
    const formatoValido = (
      valor: PersonajeFragmentoTexto[] | undefined,
      texto: string | null
    ) => {
      if (!valor || texto === null) return null;

      const textoCompleto = valor.map((fragmento) => fragmento.texto).join("");
      const inicio = textoCompleto.length - textoCompleto.trimStart().length;
      const fin = textoCompleto.trimEnd().length;
      let posicion = 0;
      const fragmentosRecortados: PersonajeFragmentoTexto[] = [];
      for (const fragmento of valor) {
        const siguientePosicion = posicion + fragmento.texto.length;
        const inicioFragmento = Math.max(posicion, inicio);
        const finFragmento = Math.min(siguientePosicion, fin);
        const textoFragmento = fragmento.texto.slice(
          inicioFragmento - posicion,
          finFragmento - posicion
        );
        posicion = siguientePosicion;
        if (textoFragmento) {
          fragmentosRecortados.push({ ...fragmento, texto: textoFragmento });
        }
      }

      return fragmentosRecortados.map((fragmento) => fragmento.texto).join("") === texto
        ? fragmentosRecortados
        : null;
    };

    const skills = textoCelda(columnasFicha.skills);
    const additionalSkills = textoCelda(columnasFicha.additionalSkills);
    const faq = textoCelda(columnasFicha.faq);
    const lore = textoCelda(columnasFicha.lore);

    personajes.push({
      // Mismas reglas que el lector de BD/migration/personajes/generar_24.py
      // (recorte, '' -> null): si divergen, al guardar se crearía una fila
      // duplicada en `personajes` por una diferencia de limpieza.
      codigo: textoCelda(columnasFicha.codigo),
      nombre: nombre.trim(),
      nombreDorso: textoCelda(columnasFicha.nombreDorso),
      nivel,
      dinastia: textoCelda(columnasFicha.dinastia),
      excelId: excelIdCrudo,
      hp: textoCelda(columnasFicha.hp),
      shield: textoCelda(columnasFicha.shield),
      charges: textoCelda(columnasFicha.charges),
      skills,
      additionalSkills,
      faq,
      lore,
      shortLore: columnaShortLore >= 0 ? textoCelda(columnaShortLore) : null,
      alternativeVersions:
        columnaAltVersions >= 0 ? textoCelda(columnaAltVersions) : null,
      nombrePinyin:
        columnaNombrePinyin >= 0 ? textoCelda(columnaNombrePinyin) : null,
      imagen: columnaImagen >= 0 ? textoCelda(columnaImagen) : null,
      esStealth: columnaStealth >= 0 ? leerEsStealth(fila[columnaStealth]) : false,
      esRuler: columnaRuler >= 0 ? leerEsStealth(fila[columnaRuler]) : false,
      practicoOffline:
        columnaPracticoOffline >= 0 ? textoCelda(columnaPracticoOffline) : null,
      servidor: textoCelda(columnasFicha.servidor),
      expansion: textoCelda(columnasFicha.expansion),
      version: textoCelda(columnasFicha.version),
      skillsRichText: formatoValido(formato?.skills, skills),
      additionalSkillsRichText: formatoValido(formato?.additionalSkills, additionalSkills),
      faqRichText: formatoValido(formato?.faq, faq),
      loreRichText: formatoValido(formato?.lore, lore),
    });
  }

  return personajes;
}

/**
 * El catálogo de esta pestaña, o null si aún no se ha pedido o la última vez
 * falló.
 *
 * Ranking, la Mesa y Estadísticas › Personajes lo piden al montarse, y antes
 * cada una lo volvía a descargar y parsear (cerca de un segundo de hilo
 * principal en un portátil, más en un móvil). El fichero es estático mientras
 * la pestaña está abierta: una web publicada después sólo se ve al recargar,
 * igual que el resto del bundle.
 */
let catalogoEnCurso: Promise<Personaje[]> | null = null;

export function cargarPersonajes(): Promise<Personaje[]> {
  if (catalogoEnCurso === null) {
    const promesa = descargarCatalogo();
    catalogoEnCurso = promesa;
    // Un fallo (red, Excel roto) no se queda guardado: el siguiente montaje
    // vuelve a intentarlo, como hacía antes.
    promesa.catch(() => {
      if (catalogoEnCurso === promesa) catalogoEnCurso = null;
    });
  }
  return catalogoEnCurso;
}

/**
 * Tope de la descarga del Excel (1,7 MB). Más largo que el de las lecturas de
 * la BD (10 s) porque es un fichero entero y se baja en el móvil; pero tiene
 * que haber uno: la promesa es compartida, y una descarga colgada dejaría sin
 * catálogo todas las pantallas hasta recargar, sin ningún error que lo diga.
 */
const TIEMPO_MAXIMO_CATALOGO_MS = 30_000;

async function descargarCatalogo(): Promise<Personaje[]> {
  // La señal cubre también la lectura del cuerpo (arrayBuffer).
  const signal = AbortSignal.timeout(TIEMPO_MAXIMO_CATALOGO_MS);
  let archivo: ArrayBuffer;
  try {
    const respuesta = await fetch(`${import.meta.env.BASE_URL}characters.xlsm`, { signal });
    if (!respuesta.ok) {
      throw new Error(`No se pudo cargar characters.xlsm (HTTP ${respuesta.status}).`);
    }
    archivo = await respuesta.arrayBuffer();
  } catch (error) {
    // Se reconoce por la señal y no por el nombre del error (TimeoutError o
    // AbortError según el navegador).
    if (signal.aborted) {
      throw new Error(
        `characters.xlsm no ha llegado en ${TIEMPO_MAXIMO_CATALOGO_MS / 1000} s.`
      );
    }
    throw error;
  }
  return parsearCatalogoPersonajes(archivo);
}
