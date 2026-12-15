import { NIVELES_PARTIDA } from "../Ranking/niveles";
import { TIPOS_JUEGO, UIS_JUEGO, type Juego } from "./juegos";

/**
 * Reglas que cumple cualquier catálogo bueno. La usa juegos.test.ts sobre la
 * lista real (JUEGOS) y sobre datos inventados para comprobar que cada regla
 * salta. Sólo la importan los tests.
 */
export interface ReferenciasCatalogo {
  /** Ficheros de public/img/juegos/, con sus mayúsculas exactas. */
  imagenes: ReadonlySet<string>;
  /** Valores de la columna `Server` de characters.xlsm. */
  servidores: ReadonlySet<string>;
}

export const FORMATO_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** El año en que salió Sanguosha: ningún juego es anterior. */
export const PRIMER_ANYO = 2008;

/** Algún carácter chino (ideogramas Han). */
const HAN = /\p{Script=Han}/u;
/** Todo el texto entre paréntesis, normales o de ancho completo. */
const ENVUELTO = /^[(（].*[)）]$/u;

export function problemasDelCatalogo(
  juegos: readonly Juego[],
  ref: ReferenciasCatalogo
): string[] {
  const problemas: string[] = [];
  const vistos = new Set<string>();
  for (const j of juegos) {
    const de = (campo: string, texto: string) =>
      problemas.push(`${j.id || "(sin id)"} · ${campo}: ${texto}`);

    if (!FORMATO_ID.test(j.id)) de("id", `"${j.id}" no tiene formato de enlace (a-z, 0-9 y guiones)`);
    if (vistos.has(j.id)) de("id", "repetido");
    vistos.add(j.id);

    if (!j.nombre.trim()) de("nombre", "vacío");
    if (HAN.test(j.nombre)) de("nombre", "lleva caracteres chinos (van en nombreChino)");
    if (j.nombreChino !== undefined) {
      const chino = j.nombreChino;
      if (!chino.trim() || chino !== chino.trim())
        de("nombreChino", `"${chino}" está vacío o tiene espacios al principio o al final`);
      else if (!HAN.test(chino)) de("nombreChino", `"${chino}" no lleva caracteres chinos`);
      else if (ENVUELTO.test(chino)) de("nombreChino", `"${chino}" va entre paréntesis (quitarlos)`);
    }
    if (!TIPOS_JUEGO.includes(j.tipo)) de("tipo", `"${j.tipo}" no es ${TIPOS_JUEGO.join(" ni ")}`);
    if (!UIS_JUEGO.includes(j.ui)) de("ui", `"${j.ui}" no está en ${UIS_JUEGO.join(", ")}`);
    if (!Number.isInteger(j.personajes) || j.personajes < 0)
      de("personajes", `${j.personajes} no es un entero ≥ 0`);
    if (j.precio !== null && !(Number.isFinite(j.precio) && j.precio >= 0))
      de("precio", `${j.precio} no es un número ≥ 0 ni null`);

    if (j.anyo !== undefined) {
      const tope = new Date().getFullYear() + 1;
      if (!Number.isInteger(j.anyo) || j.anyo < PRIMER_ANYO || j.anyo > tope)
        de("anyo", `${j.anyo} no es un año entre ${PRIMER_ANYO} y ${tope}`);
    }

    if (!ref.imagenes.has(j.imagen))
      de("imagen", `no existe public/img/juegos/${j.imagen} (con esas mayúsculas)`);

    for (const s of j.servidores ?? [])
      if (!ref.servidores.has(s)) de("servidores", `"${s}" no está en la columna Server del Excel`);

    const niveles = j.niveles;
    if (niveles) {
      if (niveles.length === 0) de("niveles", "lista vacía");
      niveles.forEach(({ desde, hasta }, i) => {
        const tramo = `tramo ${i + 1}`;
        if (!NIVELES_PARTIDA.includes(desde)) de("niveles", `${tramo}: desde ${desde} no es un nivel válido`);
        if (!NIVELES_PARTIDA.includes(hasta)) de("niveles", `${tramo}: hasta ${hasta} no es un nivel válido`);
        if (desde > hasta) de("niveles", `${tramo}: desde ${desde} es mayor que hasta ${hasta}`);
        // Un tramo al revés ya tiene su aviso; el orden se mira contra el anterior.
        else if (i > 0 && desde <= niveles[i - 1].hasta)
          de("niveles", `${tramo} empieza antes de que acabe el anterior`);
      });
    }

    if (j.codigo !== undefined && !/^\S+$/.test(j.codigo))
      de("codigo", `"${j.codigo}" está vacío o tiene espacios`);

    const propietarios = j.propietarios;
    if (propietarios) {
      if (propietarios.length === 0) de("propietarios", "lista vacía (quitar el campo)");
      // Sin distinguir mayúsculas, como jugadores.nombre (citext).
      const yaVistos = new Set<string>();
      for (const nombre of propietarios) {
        if (!nombre.trim() || nombre !== nombre.trim())
          de("propietarios", `"${nombre}" está vacío o tiene espacios al principio o al final`);
        const clave = nombre.trim().toLocaleLowerCase("es");
        if (yaVistos.has(clave)) de("propietarios", `"${nombre}" repetido`);
        yaVistos.add(clave);
      }
    }

    // La ficha sólo enlaza los https://; un http:// saldría como texto.
    if (j.notas && /http:\/\//.test(j.notas)) de("notas", "tiene un enlace http:// (usar https://)");

    for (const campo of ["unboxing", "compra"] as const) {
      const url = j[campo];
      if (url !== undefined && !/^https:\/\/\S+$/.test(url)) de(campo, `"${url}" no es una URL https://`);
    }
  }
  return problemas;
}
