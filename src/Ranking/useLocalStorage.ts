import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";

/*
 * Estado guardado en localStorage. Sustituye al `useLocalStorage` de
 * @uidotdev/usehooks, que hacía `JSON.parse` en cada render: el valor era un
 * objeto nuevo cada vez aunque nada hubiera cambiado, y ninguno de los useMemo
 * de Ranking que dependen de él servía (buildFilas, formatRawData, la firma de
 * GuardarPartida...). Además, un JSON roto lanzaba durante el render y dejaba
 * la página en blanco.
 *
 * FORMATO: el mismo que escribía usehooks, `JSON.stringify(valor)` tal cual
 * bajo la clave, sin envoltorio. Los móviles de los hosts tienen partidas a
 * medias guardadas así (playerScore-v4, gameScore-v4, mesasRonda-v1...);
 * cambiarlo las vaciaría al publicar. Lo vigila useLocalStorage.test.ts.
 */

/**
 * El valor de una clave a partir de su texto guardado. Sin texto, el inicial.
 * Con un texto que no es JSON, también el inicial, y sin sobrescribirlo: leer
 * nunca destruye lo guardado, sólo escribir cuando la pantalla cambia algo.
 */
export function leerValorGuardado<T>(texto: string | null, inicial: T): T {
  if (texto === null) return inicial;
  try {
    return JSON.parse(texto) as T;
  } catch (error) {
    console.warn("Valor ilegible en localStorage; se usa el inicial.", error);
    return inicial;
  }
}

/** El texto que se guarda para un valor. El formato de usehooks: no cambiarlo. */
export function textoParaGuardar(valor: unknown): string {
  return JSON.stringify(valor);
}

function leerTexto(clave: string): string | null {
  try {
    return window.localStorage.getItem(clave);
  } catch {
    // localStorage puede lanzar (navegación privada estricta, almacenamiento
    // bloqueado): se trabaja con el valor inicial.
    return null;
  }
}

/*
 * El evento `storage` sólo llega a las OTRAS pestañas; usehooks lo emitía
 * también en la propia para que todos los hooks con la misma clave se
 * enteraran. Se mantiene.
 */
function suscribir(alCambiar: () => void): () => void {
  window.addEventListener("storage", alCambiar);
  return () => window.removeEventListener("storage", alCambiar);
}

function avisarCambio(clave: string, texto: string | null): void {
  window.dispatchEvent(new StorageEvent("storage", { key: clave, newValue: texto }));
}

/** Escribe sin avisar a los hooks. null/undefined borra la clave. Puede lanzar. */
function guardarTexto(clave: string, valor: unknown): string | null {
  if (valor === undefined || valor === null) {
    window.localStorage.removeItem(clave);
    return null;
  }
  const texto = textoParaGuardar(valor);
  window.localStorage.setItem(clave, texto);
  return texto;
}

function escribir(clave: string, valor: unknown): void {
  avisarCambio(clave, guardarTexto(clave, valor));
}

/**
 * Escribe varias claves como si fueran una: o todas o ninguna. Devuelve si se
 * ha podido. El formato es el de `useLocalStorage`, y los hooks de esas claves
 * se enteran igual que con su setter.
 *
 * Para las claves que sólo tienen sentido juntas: las puntuaciones de cada
 * jugador y los datos de cada ronda (playerScore-v4 y gameScore-v4), y la mesa
 * a la que corresponden (playerChoice-v1). Con dos setters seguidos, si el
 * primero guardaba y el segundo no (almacenamiento lleno), quedaban
 * desalineadas: una ronda con puntos y sin nivel ni ranked, o las rondas de
 * una mesa con los jugadores de otra, sin que nada lo dijera.
 *
 * Si una escritura falla, se deshacen las anteriores (con el texto que tenían,
 * o borrando la clave si no existía), se avisa en la consola y se devuelve
 * false: la pantalla sigue como estaba y quien llama decide qué decir.
 */
export function guardarJuntas(entradas: ReadonlyArray<readonly [string, unknown]>): boolean {
  const anteriores: Array<[string, string | null]> = [];
  let ok = true;
  try {
    for (const [clave, valor] of entradas) {
      anteriores.push([clave, window.localStorage.getItem(clave)]);
      guardarTexto(clave, valor);
    }
  } catch (error) {
    ok = false;
    console.warn("No se ha podido guardar en localStorage; se deshace lo escrito.", error);
    for (const [clave, texto] of [...anteriores].reverse()) {
      try {
        if (texto === null) window.localStorage.removeItem(clave);
        else window.localStorage.setItem(clave, texto);
      } catch {
        // Lo que no se pueda restaurar se queda: el aviso de abajo dice a los
        // hooks lo que haya de verdad.
      }
    }
  }
  // Al final y no clave a clave: ningún hook ve un estado a medias.
  for (const [clave] of anteriores) avisarCambio(clave, leerTexto(clave));
  return ok;
}

export type FijarValor<T> = (valor: T | ((actual: T) => T)) => void;

export function useLocalStorage<T>(clave: string, inicial: T): [T, FijarValor<T>] {
  // El inicial suele ser un literal (`[]`, `{}`): nuevo en cada render. En una
  // ref para que no invalide el valor memorizado.
  const inicialRef = useRef(inicial);

  // Se compara el TEXTO, que es estable entre renders mientras no cambie.
  const texto = useSyncExternalStore(
    suscribir,
    () => leerTexto(clave),
    () => null
  );
  const valor = useMemo(() => leerValorGuardado(texto, inicialRef.current), [texto]);

  const fijar = useCallback<FijarValor<T>>(
    (siguiente) => {
      try {
        const nuevo =
          typeof siguiente === "function"
            ? (siguiente as (actual: T) => T)(
                leerValorGuardado(leerTexto(clave), inicialRef.current)
              )
            : siguiente;
        escribir(clave, nuevo);
      } catch (error) {
        // Sin espacio o almacenamiento bloqueado: como usehooks, se avisa y la
        // pantalla sigue con el valor anterior.
        console.warn(`No se ha podido guardar "${clave}" en localStorage.`, error);
      }
    },
    [clave]
  );

  // Como usehooks: si la clave no existe, se escribe el inicial. Un texto roto
  // no es "no existe" y no se toca.
  useEffect(() => {
    if (leerTexto(clave) !== null || inicialRef.current === undefined) return;
    try {
      escribir(clave, inicialRef.current);
    } catch {
      // Sin almacenamiento: se sigue con el inicial en memoria.
    }
  }, [clave]);

  return [valor, fijar];
}
