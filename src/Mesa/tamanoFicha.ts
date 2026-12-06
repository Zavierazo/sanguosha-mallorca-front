/*
 * El tamaño del texto de habilidades de la ficha (los botones de lupa), que
 * se recuerda por dispositivo.
 */

/** Tamaños en rem del texto de habilidades; el índice 1 (1.2rem) es el base. */
export const PASOS_TAMANO = [1, 1.2, 1.4, 1.6, 1.8];
const INDICE_TAMANO_BASE = 1;
const CLAVE_TAMANO = "mesaFichaSkillsSize-v1";

export function leerIndiceTamano(): number {
  try {
    const crudo = window.localStorage.getItem(CLAVE_TAMANO);
    if (crudo === null) return INDICE_TAMANO_BASE;
    const indice = Number(crudo);
    return Number.isInteger(indice) && indice >= 0 && indice < PASOS_TAMANO.length
      ? indice
      : INDICE_TAMANO_BASE;
  } catch {
    // Sin almacenamiento o sin permiso: tamaño base. La ficha sigue funcionando.
    return INDICE_TAMANO_BASE;
  }
}

export function escribirIndiceTamano(indice: number): void {
  try {
    window.localStorage.setItem(CLAVE_TAMANO, String(indice));
  } catch {
    // Sin sitio o sin permiso: la preferencia dura lo que dure la pestaña.
  }
}
