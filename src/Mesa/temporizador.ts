/**
 * Lógica pura del temporizador de la mesa (BD/migration/pg/36).
 *
 * La cuenta es la misma en todos los móviles: la BD guarda la hora del
 * SERVIDOR en que acaba (corriendo) o lo que le quedaba (en pausa), y cada
 * móvil calcula lo que falta con su reloj corregido (`desfaseMs`, ver
 * muestraReloj). Así un aviso que llega 2 s tarde no retrasa a nadie: ese móvil
 * empieza directamente en 43.
 *
 * Todo se calcula con la hora, nunca contando intervalos: un móvil que congela
 * la pestaña no se atrasa.
 */

/** Lo que ofrece el desplegable de Gestionar (decisión del cliente). */
export const OPCIONES_TEMPORIZADOR: readonly number[] = [30, 35, 40, 45];
/** La de una mesa nueva: el `default` de `mesas.temporizador` (script 36). */
export const TEMPORIZADOR_POR_DEFECTO = 45;
/** Lo que admite la BD (`ck_mesas_temporizador`). */
export const TEMPORIZADOR_MIN = 10;
export const TEMPORIZADOR_MAX = 60;
/** El aro pasa a amarillo con 15 segundos o menos, y a rojo con 5 o menos. */
export const AMARILLO_DESDE_S = 15;
export const ROJO_DESDE_S = 5;

export interface EstadoTemporizador {
  /** La duración elegida en Gestionar, en segundos. */
  duracionS: number;
  /** Corriendo: la hora del servidor (ms desde 1970) en que acaba. */
  finMs: number | null;
  /** En pausa: lo que le quedaba, en ms. */
  restanteMs: number | null;
  /** Quién la reinició por última vez (sólo ese móvil pita). */
  marca: string | null;
}

export type FaseTemporizador = "parado" | "corriendo" | "pausado" | "terminado";

export type AccionTemporizador = "reiniciar" | "pausar" | "continuar";

export type ColorAro = "verde" | "amarillo" | "rojo";

export const temporizadorParado = (duracionS: number): EstadoTemporizador => ({
  duracionS,
  finMs: null,
  restanteMs: null,
  marca: null,
});

export function faseTemporizador(e: EstadoTemporizador, ahoraMs: number): FaseTemporizador {
  if (e.finMs !== null) return e.finMs > ahoraMs ? "corriendo" : "terminado";
  return e.restanteMs !== null ? "pausado" : "parado";
}

/** Lo que queda, en ms. Parado, la duración entera (cambie lo que cambie). */
export function restanteMs(e: EstadoTemporizador, ahoraMs: number): number {
  if (e.finMs !== null) return Math.max(0, e.finMs - ahoraMs);
  if (e.restanteMs !== null) return Math.max(0, e.restanteMs);
  return e.duracionS * 1000;
}

/** El número del centro: 44,2 s es "45" (como cualquier reloj de cuenta atrás). */
export function segundosVisibles(ms: number): number {
  return Math.ceil(ms / 1000);
}

/**
 * Cuánto aro queda, de 1 (entero) a 0. Si la duración se cambió con la cuenta
 * en marcha, puede quedar más que la duración nueva: el aro sale entero hasta
 * bajar de ella.
 */
export function fraccionAro(e: EstadoTemporizador, ahoraMs: number): number {
  const total = e.duracionS * 1000;
  if (total <= 0) return 0;
  return Math.min(1, Math.max(0, restanteMs(e, ahoraMs) / total));
}

export function colorAro(segundos: number): ColorAro {
  if (segundos <= ROJO_DESDE_S) return "rojo";
  if (segundos <= AMARILLO_DESDE_S) return "amarillo";
  return "verde";
}

/**
 * Lo que hace un botón, con las mismas reglas que `mover_temporizador` en la
 * BD: es lo que se pinta en el móvil que pulsa mientras llega la respuesta.
 * Si la acción no cambia nada (pausar una cuenta parada o acabada, continuar
 * una que no está en pausa), devuelve el mismo objeto.
 */
export function predecir(
  e: EstadoTemporizador,
  accion: AccionTemporizador,
  ahoraMs: number,
  marca: string
): EstadoTemporizador {
  switch (accion) {
    case "reiniciar":
      return { ...e, finMs: ahoraMs + e.duracionS * 1000, restanteMs: null, marca };
    case "pausar":
      if (faseTemporizador(e, ahoraMs) !== "corriendo") return e;
      return { ...e, finMs: null, restanteMs: Math.ceil((e.finMs as number) - ahoraMs) };
    case "continuar":
      if (e.restanteMs === null) return e;
      return { ...e, finMs: ahoraMs + e.restanteMs, restanteMs: null };
  }
}

/** El botón de la izquierda: pausa si corre, continuar si está en pausa. */
export function accionPausa(fase: FaseTemporizador): AccionTemporizador | null {
  if (fase === "corriendo") return "pausar";
  if (fase === "pausado") return "continuar";
  return null;
}

/**
 * Las opciones del desplegable de Gestionar. Si la mesa trae otra duración
 * (puesta por la API: la BD admite de 10 a 60), se añade, porque un <select>
 * controlado sin la opción de su valor enseña otra y se elegiría sin querer.
 */
export function opcionesTemporizador(actual: number): number[] {
  return OPCIONES_TEMPORIZADOR.includes(actual)
    ? [...OPCIONES_TEMPORIZADOR]
    : [...OPCIONES_TEMPORIZADOR, actual].sort((a, b) => a - b);
}

/**
 * Una medida del reloj del servidor: `envioMs` y `recepcionMs` son la hora
 * local al pedir la mesa y al recibirla, y `servidorMs` el `ahora_ms` que trae.
 * El servidor la tomó en algún momento entre las dos: se supone que a medio
 * camino, con un error de como mucho media ida y vuelta.
 */
export interface MuestraReloj {
  /** Lo que hay que sumar a la hora local para tener la del servidor. */
  desfaseMs: number;
  idaVueltaMs: number;
}

export function muestraReloj(
  envioMs: number,
  recepcionMs: number,
  servidorMs: number
): MuestraReloj {
  return {
    desfaseMs: servidorMs - (envioMs + recepcionMs) / 2,
    idaVueltaMs: Math.max(0, recepcionMs - envioMs),
  };
}

/**
 * Con qué medida se queda el móvil: la de menos ida y vuelta, que es la más
 * precisa. Salvo si la nueva no es compatible con la anterior (sus márgenes de
 * error no se tocan, con un segundo de holgura): entonces el reloj del móvil
 * ha cambiado (lo ha puesto en hora, o ha cambiado de zona) y la vieja ya no
 * vale.
 */
export function mejorMuestra(previa: MuestraReloj | null, nueva: MuestraReloj): MuestraReloj {
  if (previa === null) return nueva;
  const margen = previa.idaVueltaMs / 2 + nueva.idaVueltaMs / 2 + 1000;
  if (Math.abs(nueva.desfaseMs - previa.desfaseMs) > margen) return nueva;
  return nueva.idaVueltaMs <= previa.idaVueltaMs ? nueva : previa;
}

/**
 * La hora del servidor a la que este móvil tiene que pitar, o null si no
 * pita. Sólo pita el que hizo el ÚLTIMO reinicio (`miMarca`, decisión del
 * cliente), también si después otro pausa y continúa; y sólo con la cuenta
 * corriendo: en pausa o parada, no.
 */
export function finDelPitido(e: EstadoTemporizador, miMarca: string | null): number | null {
  if (miMarca === null || e.marca !== miMarca || e.finMs === null) return null;
  return e.finMs;
}

/**
 * Un fin que ya pasó hace más que esto no pita: es una cuenta que acabó
 * mientras este móvil no la miraba (pestaña congelada), y el pitido llegaría
 * fuera de tiempo.
 */
export const PITIDO_TARDE_MS = 2000;
