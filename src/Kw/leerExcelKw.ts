/**
 * Lee public/KW_characters.xlsx. Sólo al compilar (plugins/catalogoKw.ts) y en
 * los tests: arrastra el lector de Excel, así que ninguna pantalla debe
 * importarlo (la lista ya convertida está en `virtual:catalogo-kw`).
 */
import readXlsxFile from "read-excel-file/browser";
import { HOJA_KW, parsearFilasKw, type PersonajeKw } from "./catalogoKw";

export async function leerExcelKw(archivo: ArrayBuffer): Promise<PersonajeKw[]> {
  const hojas = await readXlsxFile(archivo);
  const hoja = hojas.find(({ sheet }) => sheet === HOJA_KW);
  if (!hoja) {
    throw new Error(`El archivo KW_characters.xlsx no contiene la hoja "${HOJA_KW}".`);
  }
  return parsearFilasKw(hoja.data);
}
