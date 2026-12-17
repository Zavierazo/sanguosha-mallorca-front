import type { Personaje } from "./types";

/*
 * El nombre de una carta tal como se enseña, con el prefijo de la columna
 * `Prefijo_EN` delante ("SP Cao Cao", "OL SP Sīmǎ Yì").
 *
 * Sólo para mostrar. `Personaje.nombre` (Name_EN) se queda sin prefijo: es la
 * clave de la carta en la BD (cartaDe en src/supabase/crearTorneo.ts) y lo que
 * se empareja con el nombre guardado en la partida en curso y los borradores.
 *
 * Se puede importar desde el navegador (no arrastra el lector del Excel).
 */

/** `texto` con `prefijo` delante y un espacio; sin prefijo, `texto` tal cual. */
export function conPrefijo(prefijo: string | null | undefined, texto: string): string {
  const p = prefijo?.trim();
  return p ? `${p} ${texto}` : texto;
}

/** Name_EN con su prefijo: lo que enseña Ranking. */
export function nombreConPrefijo(
  personaje: Pick<Personaje, "nombre" | "prefijoEn">
): string {
  return conPrefijo(personaje.prefijoEn, personaje.nombre);
}

/**
 * Cómo se enseña el personaje apuntado en una celda de Ranking: el nombre
 * guardado (Name_EN, sin prefijo) con el prefijo de su carta del catálogo.
 *
 * La carta sólo se usa si casa con el nombre (sin distinguir mayúsculas, como
 * `clave()` de src/Ranking/personajes.ts): si el Excel cambió entre apuntarla y
 * ahora, o no hay catálogo, se enseña el nombre guardado tal cual.
 */
export function nombreApuntado(
  nombre: string,
  carta: Pick<Personaje, "nombre" | "prefijoEn"> | undefined
): string {
  const casa =
    carta !== undefined &&
    carta.nombre.trim().toLowerCase() === nombre.trim().toLowerCase();
  return casa ? conPrefijo(carta.prefijoEn, nombre) : nombre;
}
