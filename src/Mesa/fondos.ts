/**
 * Los fondos que se pueden elegir para la Mesa (botón 👕, junto a ⚙️
 * Gestionar). Es una preferencia de cada dispositivo: se guarda en
 * localStorage y no viaja a la BD ni a los demás jugadores.
 *
 * Cada fondo son dos WebP con el mismo nombre: la imagen (1600×960) en
 * public/img/backgrounds/ y su miniatura (320×192) en
 * public/img/backgrounds/miniaturas/. El selector sólo descarga las
 * miniaturas; la imagen, al elegirla (useFondoMesa.ts).
 *
 * El navegador no puede listar public/, así que la lista va a mano. Para añadir
 * un fondo: convertirlo (ver el steering front-mesa, "Fondo de la mesa"),
 * soltar los dos ficheros en su carpeta y apuntar el id aquí. fondos.test.ts
 * compara esta lista con las dos carpetas y falla si no coinciden.
 */
export interface FondoMesa {
  /** Lo que se guarda en localStorage. */
  id: string;
  /** Nombre exacto del fichero (Cloudflare distingue mayúsculas), igual en las dos carpetas. */
  fichero: string;
}

export const CARPETA_FONDOS = "img/backgrounds";
export const CARPETA_MINIATURAS = `${CARPETA_FONDOS}/miniaturas`;

/*
 * El orden del selector: el de siempre, los de partida del juego online
 * (res/runtime/pc/wallpaper/bg/ de web.sanguosha.com) y los de personajes.
 * Los ids son los nombres de allí. ol_bg conserva el suyo: es el que ya
 * tienen guardado algunos móviles.
 */
const IDS = [
  "ol_bg",
  "1", "2", "3", "4", "5", "8", "9", "10", "11", "12", "13", "14", "15", "17", "22",
  "51703", "51902", "59406", "65604", "68801", "70401",
  "dahanyanghuiyu", "skin11_4", "skin3_4", "skin4_4",
  "xiaoshuliwan", "xiaoxuexuncai", "xiarimoujiaxu", "xinchunxunyu",
];

export const FONDOS: readonly FondoMesa[] = IDS.map((id) => ({ id, fichero: `${id}.webp` }));

export const CLAVE_FONDO = "mesaFondo-v1";

/** Relativa (sin `/` delante): /mesa está en la raíz, así que resuelve a /img/... */
export function urlFondo(fondo: FondoMesa): string {
  return `${CARPETA_FONDOS}/${fondo.fichero}`;
}

export function urlMiniatura(fondo: FondoMesa): string {
  return `${CARPETA_MINIATURAS}/${fondo.fichero}`;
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

export interface EstadoFondo {
  /** El fondo que se ve (null: sin fondo). */
  fondoId: string | null;
  /** El que se está descargando, o null. */
  cargando: string | null;
  /** Por qué no se pudo poner el último elegido, o null. */
  error: string | null;
}

/**
 * Elegir un fondo: la imagen se descarga antes de ponerla, y mientras tanto se
 * sigue viendo la de antes. Sólo cuenta la última elección: si se toca A y
 * luego B y A llega después, A se descarta. Una descarga fallida deja el
 * fondo de antes con un aviso. `precargar` se resuelve cuando la imagen ya
 * está en la caché del navegador (useFondoMesa.ts, con `new Image()`).
 */
export function crearEleccionFondo(
  inicial: string | null,
  precargar: (url: string) => Promise<void>,
  alCambiar: (estado: EstadoFondo) => void
): { elegir: (id: string | null) => void } {
  let estado: EstadoFondo = { fondoId: inicial, cargando: null, error: null };
  let turno = 0;
  const poner = (nuevo: EstadoFondo) => {
    estado = nuevo;
    alCambiar(estado);
  };
  return {
    elegir(id) {
      const mio = ++turno;
      const fondo = buscarFondo(id);
      // "Sin fondo" o el que ya se ve: sin descarga, y anula la que hubiera.
      if (fondo === null || fondo.id === estado.fondoId) {
        escribirFondo(fondo?.id ?? null);
        poner({ fondoId: fondo?.id ?? null, cargando: null, error: null });
        return;
      }
      poner({ ...estado, cargando: fondo.id, error: null });
      precargar(urlFondo(fondo)).then(
        () => {
          if (mio !== turno) return;
          escribirFondo(fondo.id);
          poner({ fondoId: fondo.id, cargando: null, error: null });
        },
        () => {
          if (mio !== turno) return;
          poner({
            ...estado,
            cargando: null,
            error: "No se ha podido descargar ese fondo. Comprueba la conexión y vuelve a tocarlo.",
          });
        }
      );
    },
  };
}
