/**
 * Lógica pura de la Mesa compartida (`/mesa?m=<id>`, BD/migration/pg/27).
 *
 * La base de datos decide QUÉ se puede ver (leer_mesa devuelve la mesa ya
 * enmascarada); aquí sólo se interpreta esa respuesta: se valida, se traduce a
 * lo que pinta cada asiento y se decide qué controles tiene el jugador.
 */
import { esDinastiaLEValida, type DinastiaLE } from "./dinastias";
import type { AsientoMesa } from "./mesa";
import {
  TEMPORIZADOR_MAX,
  TEMPORIZADOR_MIN,
  TEMPORIZADOR_POR_DEFECTO,
  type EstadoTemporizador,
} from "./temporizador";

export type FaseMesa = "eligiendo" | "revelada";

export interface AsientoCompartido {
  posicion: number;
  jugador: string;
  reclamado: boolean;
  /** Tiene carta y, si elige dinastía, dinastía. No dice cuál ni si es stealth. */
  listo: boolean;
  /** La carta, si se puede ver. */
  excelId: number | null;
  /** Stealth sin revelar, en un momento en que la carta se vería. */
  oculto: boolean;
  /** La dinastía elegida por un LE, DE, WEST o híbrido, si se puede ver. */
  dinastia: DinastiaLE | null;
  revelado: boolean;
  /** Sólo en la vista del host (leer_mesa_host). */
  esStealth?: boolean;
  esLe?: boolean;
  /** Marcado como muerto (script 33). Público. */
  muerto: boolean;
  /**
   * Tiene rol (el rey siempre: lo dice la BD, `rol_puesto`). No dice cuál: el
   * rol no sale nunca por la mesa (script 33). Decide si se le pide al
   * jugador.
   */
  rolPuesto: boolean;
}

/**
 * En las dos los roles se reparten offline y cada jugador pone el suyo en la
 * mesa (script 34). La diferencia es de dónde sale el personaje:
 * "compartida": cada uno apunta el que eligió offline, del catálogo entero.
 * "automatico": la BD le reparte una mano según su rol y elige de ella.
 */
export type ModoMesa = "compartida" | "automatico";

/**
 * Cómo se llama cada modo en la web (`NOMBRE_MODO_MESA`) y en el aviso de
 * Telegram (`DETALLE_MODO_MESA`, tras "Ronda N · Nivel X ·"). Decisión del
 * cliente, 2026-12-12. En el código y en la BD (`mesas.modo`) siguen siendo
 * "compartida" y "automatico".
 */
export const DETALLE_MODO_MESA: Readonly<Record<ModoMesa, string>> = {
  compartida: "selección manual de personaje",
  automatico: "reparto automático de personaje",
};
export const NOMBRE_MODO_MESA: Readonly<Record<ModoMesa, string>> = {
  compartida: `Mesa: ${DETALLE_MODO_MESA.compartida}`,
  automatico: `Mesa: ${DETALLE_MODO_MESA.automatico}`,
};

/** El emoji de cada modo, en los botones del paso «Mesa de la ronda» y su resumen. */
export const ICONO_MODO_MESA: Readonly<Record<ModoMesa, string>> = {
  compartida: "🀄️",
  automatico: "🎴",
};

export interface MesaCompartida {
  id: string;
  canal: string;
  version: number;
  modo: ModoMesa;
  nivel: number;
  isRanked: boolean;
  numPartida: number | null;
  torneoId: number | null;
  /** Posición del rey en `asientos`. */
  rey: number;
  /**
   * Cuántos espías hay (script 33). Null sólo en las mesas creadas antes del
   * 33, que caducan hacia el 20-12-2026; desde entonces la BD siempre lo pone.
   */
  espias: number | null;
  /**
   * El mazo de la mesa (columna Impreso_Por: qué cartas se ofrecen, ver
   * ../data/mazos.ts), o null: "Todos". Null también en las mesas creadas
   * antes del script 35.
   */
  impreso: string | null;
  /**
   * El temporizador del centro de la mesa (script 36): la duración y la
   * cuenta, común a todos los móviles. Sin el 36, 45 s y parado.
   */
  temporizador: EstadoTemporizador;
  /**
   * La hora del servidor al leer la mesa (ms desde 1970), con la que cada
   * móvil corrige su reloj (ver muestraReloj). Null sin el script 36.
   */
  ahoraMs: number | null;
  expira: string;
  fase: FaseMesa;
  asientos: AsientoCompartido[];
}

const esUuid = (v: unknown): v is string =>
  typeof v === "string" &&
  /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(v);

/** El id de la mesa en `?m=`, o null si no es un uuid. */
export function leerIdMesa(search: string): string | null {
  const id = new URLSearchParams(search).get("m");
  return esUuid(id) ? id.toLowerCase() : null;
}

export function crearRutaMesaCompartida(baseUrl: string, id: string): string {
  const url = new URL("mesa", baseUrl);
  url.searchParams.set("m", id);
  return url.toString();
}

const entero = (v: unknown): number | null =>
  typeof v === "number" && Number.isSafeInteger(v) ? v : null;

/**
 * El temporizador de la respuesta (script 36). Un valor raro no deja la mesa
 * sin pintar: una duración fuera de 10..60 se toma por 45, y una cuenta que no
 * se entiende (o que corre y está en pausa a la vez), por parada.
 */
function temporizadorDeRespuesta(m: Record<string, unknown>): EstadoTemporizador {
  const duracion = entero(m.temporizador);
  const fin = entero(m.temporizador_fin_ms);
  const restante = entero(m.temporizador_restante_ms);
  const finMs = fin !== null && fin > 0 ? fin : null;
  const restanteMs = restante !== null && restante >= 0 ? restante : null;
  const coherente = finMs === null || restanteMs === null;
  return {
    duracionS:
      duracion !== null && duracion >= TEMPORIZADOR_MIN && duracion <= TEMPORIZADOR_MAX
        ? duracion
        : TEMPORIZADOR_POR_DEFECTO,
    finMs: coherente ? finMs : null,
    restanteMs: coherente ? restanteMs : null,
    marca: esUuid(m.temporizador_marca) ? m.temporizador_marca.toLowerCase() : null,
  };
}

/**
 * Valida la respuesta de leer_mesa / leer_mesa_host. Null si la mesa no existe,
 * ha caducado o la respuesta no tiene la forma esperada (otra versión del
 * servidor): ante la duda no se pinta nada a medias.
 */
export function parsearMesa(json: unknown): MesaCompartida | null {
  if (typeof json !== "object" || json === null || Array.isArray(json)) return null;
  const m = json as Record<string, unknown>;
  const nivel = typeof m.nivel === "number" ? m.nivel : Number(m.nivel);
  const rey = entero(m.rey);
  const version = entero(m.version);
  if (
    !esUuid(m.id) ||
    !esUuid(m.canal) ||
    version === null ||
    !Number.isFinite(nivel) ||
    rey === null ||
    (m.fase !== "eligiendo" && m.fase !== "revelada") ||
    !Array.isArray(m.asientos)
  ) {
    return null;
  }
  const asientos: AsientoCompartido[] = [];
  for (const crudo of m.asientos) {
    if (typeof crudo !== "object" || crudo === null) return null;
    const a = crudo as Record<string, unknown>;
    const posicion = entero(a.posicion);
    if (posicion === null || typeof a.jugador !== "string") return null;
    const excelId = entero(a.excel_id);
    asientos.push({
      posicion,
      jugador: a.jugador,
      reclamado: a.reclamado === true,
      listo: a.listo === true,
      excelId: excelId !== null && excelId > 0 ? excelId : null,
      oculto: a.oculto === true,
      dinastia: esDinastiaLEValida(a.dinastia) ? a.dinastia : null,
      revelado: a.revelado === true,
      ...(typeof a.es_stealth === "boolean" ? { esStealth: a.es_stealth } : {}),
      ...(typeof a.es_le === "boolean" ? { esLe: a.es_le } : {}),
      muerto: a.muerto === true,
      rolPuesto: a.rol_puesto === true,
    });
  }
  asientos.sort((x, y) => x.posicion - y.posicion);
  if (asientos.length < 5 || asientos.length > 10 || rey >= asientos.length) return null;
  return {
    id: m.id.toLowerCase(),
    canal: m.canal.toLowerCase(),
    version,
    // Cualquier otro valor, la compartida.
    modo: m.modo === "automatico" ? "automatico" : "compartida",
    nivel,
    isRanked: m.is_ranked !== false,
    numPartida: entero(m.num_partida),
    torneoId: entero(m.torneo_id),
    rey,
    espias: (entero(m.espias) ?? 0) > 0 ? (m.espias as number) : null,
    // Otra cosa que un texto no vale la mesa entera: se toma por "Todos".
    impreso: typeof m.impreso === "string" && m.impreso.trim() ? m.impreso.trim() : null,
    temporizador: temporizadorDeRespuesta(m),
    ahoraMs: (entero(m.ahora_ms) ?? 0) > 0 ? (m.ahora_ms as number) : null,
    expira: typeof m.expira === "string" ? m.expira : "",
    fase: m.fase,
    asientos,
  };
}

/** Qué pinta un asiento. */
export type EstadoAsiento =
  /** Sin elegir todavía. */
  | "pendiente"
  /** Ya ha elegido, pero aún no se enseña (esperando al resto). */
  | "listo"
  /** Stealth sin revelar: hidden_image.jpg y "Stealth". */
  | "stealth"
  /** La carta, visible. */
  | "carta";

export function estadoAsiento(a: AsientoCompartido): EstadoAsiento {
  if (a.oculto) return "stealth";
  if (a.excelId !== null) return "carta";
  return a.listo ? "listo" : "pendiente";
}

/**
 * La mesa compartida en el formato que pinta TableroMesa, con el rey primero
 * (el asiento 0 del círculo, arriba).
 */
export function asientosParaPintar(mesa: MesaCompartida): AsientoMesa[] {
  const asientos: AsientoMesa[] = mesa.asientos.map((a) => ({
    jugadorId: a.jugador,
    excelIdPersonaje: a.excelId,
    estado: estadoAsiento(a),
    dinastia: a.dinastia,
    esRey: a.posicion === mesa.rey,
    muerto: a.muerto,
  }));
  return [...asientos.slice(mesa.rey), ...asientos.slice(0, mesa.rey)];
}

/**
 * El índice en el círculo (el orden de asientosParaPintar, con el rey
 * primero) del asiento con esa `posicion` de la BD: es el asiento desde el
 * que se mira la mesa (abajo). Null sin posición o si la mesa no la tiene.
 */
export function indicePerspectivaDe(
  mesa: Pick<MesaCompartida, "rey" | "asientos">,
  posicion: number | null
): number | null {
  if (posicion === null) return null;
  const total = mesa.asientos.length;
  if (!mesa.asientos.some((a) => a.posicion === posicion)) return null;
  return (posicion - mesa.rey + total) % total;
}

/**
 * ¿Hay que volver a leer? Sólo si el aviso trae una versión más nueva que la
 * que se tiene (los avisos pueden llegar repetidos o desordenados), o si el
 * aviso no trae versión legible (por si acaso, se relee).
 */
export function debeReleer(versionActual: number | null, payload: unknown): boolean {
  if (versionActual === null) return true;
  const version =
    typeof payload === "object" && payload !== null
      ? entero((payload as Record<string, unknown>).version)
      : null;
  return version === null || version > versionActual;
}

/** Los asientos que aún puede elegir quien entra (los reclamados no salen). */
export function asientosLibres(mesa: MesaCompartida): AsientoCompartido[] {
  return mesa.asientos.filter((a) => !a.reclamado);
}

/**
 * La lista de "¿Quién eres?": TODOS los asientos, en el orden de la mesa, cada
 * uno con si se puede elegir. No se filtran los ocupados: los jugadores se
 * identifican casi a la vez y, si un botón desaparecía, los de detrás se
 * corrían justo cuando otro iba a tocar el suyo, y entraba como otro jugador.
 * Libre es lo mismo que `asientosLibres`.
 */
export function asientosParaIdentificarse(
  mesa: MesaCompartida
): { asiento: AsientoCompartido; libre: boolean }[] {
  return mesa.asientos.map((asiento) => ({ asiento, libre: !asiento.reclamado }));
}

/**
 * Lo que este dispositivo recuerda de su asiento en una mesa: la mesa
 * enmascarada no devuelve la carta propia mientras no se revela (ni la de un
 * stealth), así que el panel "Tu personaje" la saca de aquí.
 */
export interface MiAsiento {
  posicion: number;
  excelId: number | null;
  dinastia: DinastiaLE | null;
}

/*
 * Cambiar de navegador. La identidad vive en localStorage, que no viaja entre
 * navegadores, y la URL no la lleva a propósito: un enlace reenviado metería a
 * otro en tu asiento, con tu mano. Para abrir la
 * mesa en otro navegador (típico: del de Telegram al normal) hay que hacerlo
 * ANTES de elegir el nombre, que es lo que dice el mensaje del grupo; si no,
 * "No soy X" (o liberar desde Gestionar) y volver a identificarse: el rol y la
 * mano se conservan.
 */

/*
 * Mi identidad frente a la mesa que llega.
 *
 * El panel compara mi asiento con cada mesa leída: si lo liberaron (Gestionar)
 * dejo de ser ese jugador, y si otro me cambió la carta y ya se ve, la adopto.
 * Pero una mesa leída ANTES de que mi escritura se aplique no sabe nada de
 * ella, y compararla deshace lo recién hecho: al identificarme a la vez que
 * otro, la lectura de su cambio llegaba antes que mi respuesta, con mi asiento
 * aún libre, y me borraba la identidad. Por eso, mientras una escritura
 * propia está en vuelo no se mira ninguna mesa, y después sólo las que tienen
 * la versión que devolvió la BD (`mesa_cambiada`) o una posterior.
 */
export interface GuardaEscrituras {
  /** Escrituras propias sin respuesta todavía. */
  enVuelo: number;
  /** Las mesas con versión <= ésta no cuentan: son de antes de lo que escribí. */
  minima: number;
}

export const GUARDA_INICIAL: GuardaEscrituras = { enVuelo: 0, minima: -1 };

export function empezarEscritura(g: GuardaEscrituras): GuardaEscrituras {
  return { ...g, enVuelo: g.enVuelo + 1 };
}

/** `version`: la que devolvió la escritura, o null si falló o no escribió. */
export function terminarEscritura(
  g: GuardaEscrituras,
  version: number | null
): GuardaEscrituras {
  return {
    enVuelo: Math.max(0, g.enVuelo - 1),
    minima: version === null ? g.minima : Math.max(g.minima, version - 1),
  };
}

export type SincronizacionIdentidad =
  | { tipo: "nada" }
  /** Me liberaron el asiento: ya no soy ese jugador. */
  | { tipo: "olvidar" }
  /** Otro cambió mi carta y ya se ve: la de la mesa. */
  | { tipo: "adoptar"; excelId: number; dinastia: DinastiaLE | null };

export function sincronizarIdentidad(
  mio: MiAsiento | null,
  miAsiento: AsientoCompartido | undefined,
  versionMesa: number,
  guarda: GuardaEscrituras
): SincronizacionIdentidad {
  if (mio === null || miAsiento === undefined) return { tipo: "nada" };
  if (guarda.enVuelo > 0 || versionMesa <= guarda.minima) return { tipo: "nada" };
  if (!miAsiento.reclamado) return { tipo: "olvidar" };
  if (miAsiento.excelId !== null && miAsiento.excelId !== mio.excelId) {
    return { tipo: "adoptar", excelId: miAsiento.excelId, dinastia: miAsiento.dinastia };
  }
  return { tipo: "nada" };
}

/** Los roles, con los códigos de la BD (puntuaciones.rol). */
export type RolMesa = "R" | "L" | "V" | "A";

/**
 * La mano propia en la mesa automática (leer_mano, script 34): la del rey la
 * reparte la BD al identificarse; la del resto, al poner el rol.
 */
export interface ManoMesa {
  /** La mano del mazo general. */
  mano: number[];
  /** Sólo el rey: sus cartas del mazo de reyes. */
  manoRey: number[];
}

const listaEnteros = (v: unknown): number[] =>
  Array.isArray(v)
    ? v.filter((x): x is number => entero(x) !== null && (x as number) > 0)
    : [];

/**
 * Null si aún no hay mano (falta el rol), el asiento no está reclamado, la
 * mesa no es automática o no existe, o la respuesta no se entiende.
 */
export function parsearMano(json: unknown): ManoMesa | null {
  if (typeof json !== "object" || json === null || Array.isArray(json)) return null;
  const r = json as Record<string, unknown>;
  if (!Array.isArray(r.mano)) return null;
  return { mano: listaEnteros(r.mano), manoRey: listaEnteros(r.mano_rey) };
}

export const NOMBRE_ROL: Readonly<Record<RolMesa, string>> = {
  R: "Rey",
  L: "Leal",
  V: "Rebelde",
  A: "Espía",
};

/** Los roles que pone un jugador en la mesa (el rey no elige). */
export type RolElegible = Exclude<RolMesa, "R">;
/**
 * Las cartas de "Elige tu rol", en el orden en que salen, relativas a
 * `BASE_URL` (sin `/` delante). Respetar las mayúsculas: Cloudflare las
 * distingue. Un test comprueba que los ficheros existen, porque con el modo
 * SPA una ruta mala no da 404.
 */
export const IMAGEN_CARTA_ROL: ReadonlyArray<{ rol: RolElegible; imagen: string }> = [
  { rol: "A", imagen: "img/roles/Spy.webp" },
  { rol: "V", imagen: "img/roles/Rebel.webp" },
  { rol: "L", imagen: "img/roles/Loyalist.webp" },
];

/**
 * ¿Hay que pedirle el rol a este jugador? En las dos mesas (script 34), si no
 * es el rey, si tiene el asiento y si aún no tiene rol (`rolPuesto`). Es
 * obligatorio: sin él no se elige personaje, y en la automática es lo que
 * decide la mano.
 */
export function pedirRol(
  mesa: Pick<MesaCompartida, "rey" | "asientos">,
  mio: Pick<MiAsiento, "posicion"> | null
): boolean {
  if (mio === null || mio.posicion === mesa.rey) return false;
  const a = mesa.asientos.find((x) => x.posicion === mio.posicion);
  return a !== undefined && a.reclamado && !a.rolPuesto;
}

/** Lo que leer_final_mesa devuelve al host (script 33). */
export interface FinalMesa {
  /** La partida ha terminado según la BD; sin terminar, `roles` va vacío. */
  terminada: boolean;
  /** El rol de cada asiento que lo tiene (el rey siempre, como R). */
  roles: { posicion: number; rol: RolMesa }[];
}

/** Null si la mesa no existe, la clave no vale o la respuesta no se entiende. */
export function parsearFinalMesa(json: unknown): FinalMesa | null {
  if (typeof json !== "object" || json === null || Array.isArray(json)) return null;
  const f = json as Record<string, unknown>;
  if (typeof f.terminada !== "boolean" || !Array.isArray(f.roles)) return null;
  const roles: FinalMesa["roles"] = [];
  for (const crudo of f.roles) {
    if (typeof crudo !== "object" || crudo === null) return null;
    const r = crudo as Record<string, unknown>;
    const posicion = entero(r.posicion);
    if (posicion === null || (r.rol !== "R" && r.rol !== "L" && r.rol !== "V" && r.rol !== "A")) {
      return null;
    }
    roles.push({ posicion, rol: r.rol });
  }
  return { terminada: f.terminada, roles: f.terminada ? roles : [] };
}

/** Por qué "Tu personaje" no deja elegir ahora. */
export type BloqueoPersonaje =
  /** Falta el rol (no siendo el rey). */
  | "sinRol"
  /** El rey aún no ha elegido. */
  | "esperaRey"
  /** Soy el rey y ya elegí: sólo una vez (sólo en la automática). */
  | "reyYaEligio"
  /** La mesa está revelada: ya no se cambia (sólo en la automática). */
  | "revelada";

/**
 * Lo que rechaza `elegir_mi_personaje` de la BD (script 34), en las dos
 * mesas: el rey primero y una sola vez; el resto, con su rol puesto, cuando
 * ha elegido el rey y hasta la revelación. Un rey stealth ya ha elegido
 * aunque la mesa no enseñe su carta (`oculto`).
 */
function bloqueoDeLaBD(
  mesa: Pick<MesaCompartida, "rey" | "asientos" | "fase">,
  miPosicion: number,
  rolRecienPuesto: boolean
): BloqueoPersonaje | null {
  const rey = mesa.asientos.find((a) => a.posicion === mesa.rey);
  const reyEligio = rey?.excelId != null || rey?.oculto === true;
  if (miPosicion === mesa.rey) return reyEligio ? "reyYaEligio" : null;
  const yo = mesa.asientos.find((a) => a.posicion === miPosicion);
  if (!yo?.rolPuesto && !rolRecienPuesto) return "sinRol";
  if (!reyEligio) return "esperaRey";
  if (mesa.fase === "revelada") return "revelada";
  return null;
}

/**
 * ¿Puedo elegir (o cambiar) mi personaje desde "Tu personaje"?
 *
 * - Automática: las reglas de la BD tal cual. Una carta equivocada se
 *   arregla reiniciando la mesa desde Ranking.
 * - Compartida (decisión del cliente, 2026-12-09): además se puede corregir
 *   la carta en cualquier momento, también el rey tras elegir y todos tras
 *   la revelación (hay varias cartas con el mismo nombre y es fácil
 *   equivocarse). Siguen el rol y la espera al rey. Esas correcciones no
 *   pasan por `elegir_mi_personaje`, que las rechazaría: ver `esCorreccion`.
 *
 * `rolRecienPuesto`: la BD acaba de aceptar mi rol y la mesa leída todavía es
 * de antes (no lo sabe). Sin esto, el panel diría un momento "Primero pon tu
 * rol." justo después de ponerlo.
 */
export function puedeElegirMiPersonaje(
  mesa: Pick<MesaCompartida, "rey" | "asientos" | "fase" | "modo">,
  miPosicion: number,
  rolRecienPuesto = false
): BloqueoPersonaje | null {
  const b = bloqueoDeLaBD(mesa, miPosicion, rolRecienPuesto);
  if (mesa.modo === "compartida" && (b === "reyYaEligio" || b === "revelada")) return null;
  return b;
}

/**
 * ¿Es una corrección? Sólo en la compartida: lo que `elegir_mi_personaje`
 * rechazaría por "el rey ya eligió" o "la mesa está revelada". Entonces el
 * panel llama a `elegir_personaje` (sin reglas, script 29) en vez de a
 * `elegir_mi_personaje`. Tiene que coincidir con lo que rechaza la BD: si
 * marca de menos, la BD rechaza la corrección; si marca de más, una elección
 * normal se saltaría las reglas de la BD.
 */
export function esCorreccion(
  mesa: Pick<MesaCompartida, "rey" | "asientos" | "fase" | "modo">,
  miPosicion: number
): boolean {
  if (mesa.modo !== "compartida") return false;
  const b = bloqueoDeLaBD(mesa, miPosicion, false);
  return b === "reyYaEligio" || b === "revelada";
}

/** Qué enseña el panel "Tu personaje". */
export interface ControlesJugador {
  /**
   * Pedir la dinastía (la carta elegida es LE, DE, WEST o híbrida: `esLe`,
   * ver cartaMesa.ts).
   */
  pedirDinastia: boolean;
  /**
   * La dinastía ya no se elige: la mesa está revelada (decisión del cliente).
   * El selector se enseña deshabilitado, con la que tiene la mesa. No hay
   * riesgo de bloquear la mesa: no se revela mientras una carta que elige no
   * tenga dinastía. La BD no lo comprueba (elegir_dinastia); sólo lo hace la
   * web.
   */
  dinastiaBloqueada: boolean;
  /**
   * Con la mesa revelada, un híbrido cambia de dinastía con los botones del
   * selector, activos (decisión del cliente): las de `opcionesCambioDinastia`
   * (las cinco, o LE y DE para un "LE&DE"). Null si no toca: la mesa no está
   * revelada, la carta no es un híbrido (LE, DE y WEST siguen bloqueadas) o
   * no hay al menos dos opciones. Sólo con `dinastiaBloqueada`.
   */
  cambioDinastia: readonly DinastiaLE[] | null;
  /** Recordar que los demás no ven la carta (stealth). */
  avisoStealth: boolean;
  /**
   * Botón "Revelar mi personaje". Es la única forma de revelar: Gestionar ya
   * no revela a otros (decisión del cliente), así que no puede depender de
   * que este móvil recuerde la carta.
   */
  puedeRevelar: boolean;
}

/**
 * `opcionesCambio`: a qué dinastías puede cambiar mi carta tras la
 * revelación (opcionesCambioDinastia de dinastias.ts).
 */
export function controlesJugador(
  carta: { esStealth?: boolean; esLe: boolean } | null,
  asiento: AsientoCompartido | undefined,
  fase: FaseMesa,
  opcionesCambio: readonly DinastiaLE[] = []
): ControlesJugador {
  const pedirDinastia = carta?.esLe === true;
  const dinastiaBloqueada = fase === "revelada";
  const cambioDinastia =
    pedirDinastia && dinastiaBloqueada && opcionesCambio.length >= 2 ? opcionesCambio : null;
  // Si la mesa ya enseña mi carta, nadie ve "Stealth": es el rey stealth que
  // se reveló antes de la revelación general (la mesa enmascarada sólo manda
  // `revelado: true` en la fase revelada, pero ya manda su carta).
  const cartaVisible = asiento !== undefined && asiento.excelId !== null && !asiento.oculto;
  if (asiento === undefined || asiento.revelado || cartaVisible) {
    return {
      pedirDinastia,
      dinastiaBloqueada,
      cambioDinastia,
      avisoStealth: false,
      puedeRevelar: false,
    };
  }
  // Revelar tiene sentido cuando la carta se vería si no fuera stealth: en
  // la fase revelada (o siendo el rey, cuya carta se ve desde el principio).
  // La BD marca `oculto` justo en ese momento, y basta con eso: tras "No soy
  // X" o en otro navegador el móvil no conoce la carta (la BD no la devuelve
  // hasta revelarla), pero la mesa sí dice que mi asiento está oculto.
  const oculto = asiento.oculto === true;
  return {
    pedirDinastia,
    dinastiaBloqueada,
    cambioDinastia,
    avisoStealth: carta?.esStealth === true || oculto,
    puedeRevelar: oculto,
  };
}

const CLAVE_IDENTIDAD = "mesaIdentidad-v1";

type Identidades = Record<string, MiAsiento & { fecha: string }>;

function leerIdentidades(): Identidades {
  try {
    const crudo = JSON.parse(window.localStorage.getItem(CLAVE_IDENTIDAD) ?? "{}");
    return typeof crudo === "object" && crudo !== null && !Array.isArray(crudo)
      ? (crudo as Identidades)
      : {};
  } catch {
    return {};
  }
}

export function leerMiAsiento(mesaId: string): MiAsiento | null {
  const a = leerIdentidades()[mesaId];
  if (!a || entero(a.posicion) === null) return null;
  return {
    posicion: a.posicion,
    excelId: entero(a.excelId),
    dinastia: esDinastiaLEValida(a.dinastia) ? a.dinastia : null,
  };
}

/** Guarda (o borra, con null) el asiento propio. Las de más de 15 días se tiran. */
export function guardarMiAsiento(mesaId: string, asiento: MiAsiento | null): void {
  try {
    const limite = Date.now() - 15 * 24 * 3600 * 1000;
    const todas = Object.fromEntries(
      Object.entries(leerIdentidades()).filter(
        ([id, a]) => id !== mesaId && Date.parse(a.fecha) > limite
      )
    ) as Identidades;
    if (asiento) todas[mesaId] = { ...asiento, fecha: new Date().toISOString() };
    window.localStorage.setItem(CLAVE_IDENTIDAD, JSON.stringify(todas));
  } catch {
    // Sin almacenamiento: el asiento dura lo que la pestaña.
  }
}
