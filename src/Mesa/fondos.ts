/**
 * Los fondos que se pueden elegir para la Mesa (⚙️ Gestionar → Fondo de la
 * mesa). Es una preferencia de cada dispositivo: se guarda en localStorage y
 * no viaja a la BD ni a los demás jugadores.
 *
 * El navegador no puede listar public/, así que la lista va a mano. Para añadir
 * un fondo: soltar la imagen en public/img/backgrounds/ y apuntarla aquí.
 * fondos.test.ts compara esta lista con la carpeta y falla si no coinciden.
 */
export interface FondoMesa {
  /** Lo que se guarda en localStorage y la etiqueta de la miniatura. */
  id: string;
  /** Nombre exacto del fichero en public/img/backgrounds/ (Cloudflare distingue mayúsculas). */
  fichero: string;
}

export const CARPETA_FONDOS = "img/backgrounds";

export const FONDOS: readonly FondoMesa[] = [{ id: "ol_bg", fichero: "ol_bg.jpg" }];

export const CLAVE_FONDO = "mesaFondo-v1";

/** Relativa (sin `/` delante): /mesa está en la raíz, así que resuelve a /img/... */
export function urlFondo(fondo: FondoMesa): string {
  return `${CARPETA_FONDOS}/${fondo.fichero}`;
}

export function buscarFondo(id: string | null): FondoMesa | null {
  return id === null ? null : (FONDOS.find((f) => f.id === id) ?? null);
}

/** El fondo guardado, o null ("Sin fondo") si no hay o ya no existe. */
export function leerFondo(): string | null {
  try {
    return buscarFondo(window.localStorage.getItem(CLAVE_FONDO))?.id ?? null;
  } catch {
    // Sin almacenamiento o sin permiso: sin fondo.
    return null;
  }
}

export function escribirFondo(id: string | null): void {
  try {
    if (id === null) window.localStorage.removeItem(CLAVE_FONDO);
    else window.localStorage.setItem(CLAVE_FONDO, id);
  } catch {
    // Sin sitio o sin permiso: la preferencia dura lo que dure la pestaña.
  }
}
