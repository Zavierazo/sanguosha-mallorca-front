/**
 * Lógica pura de la Mesa compartida (`/mesa?m=<id>`, BD/migration/pg/27).
 *
 * La base de datos decide QUÉ se puede ver (leer_mesa devuelve la mesa ya
 * enmascarada); aquí sólo se interpreta esa respuesta: se valida, se traduce a
 * lo que pinta cada asiento y se decide qué controles tiene el jugador.
 */
import { esDinastiaLEValida, type DinastiaLE } from "./dinastias";
import type { AsientoMesa } from "./mesa";

export type FaseMesa = "eligiendo" | "revelada";

export interface AsientoCompartido {
  posicion: number;
  jugador: string;
  reclamado: boolean;
  /** Tiene carta y, si es LE, dinastía. No dice cuál ni si es stealth. */
  listo: boolean;
  /** La carta, si se puede ver. */
  excelId: number | null;
  /** Stealth sin revelar, en un momento en que la carta se vería. */
  oculto: boolean;
  /** La dinastía elegida por un LE, si se puede ver. */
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
   * El mazo de la mesa (columna IMPRESO: qué cartas se ofrecen, ver
   * ../data/mazos.ts), o null: "Todos". Null también en las mesas creadas
   * antes del script 35.
   */
  impreso: string | null;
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
  /** Soy el rey y ya elegí: sólo una vez. */
  | "reyYaEligio"
  /** La mesa está revelada: ya no se cambia. */
  | "revelada";

/**
 * ¿Puedo elegir (o cambiar) mi personaje desde "Tu personaje"? Las mismas
 * reglas en las dos mesas (script 34): el rey primero y una sola vez; el resto,
 * con su rol puesto, cuando ha elegido el rey y hasta la revelación. Después ya
 * no se cambia: Gestionar no toca cartas (decisión del cliente) y la salida es
 * reiniciar la mesa desde Ranking. La BD lo comprueba igual
 * (elegir_mi_personaje): esto sólo decide qué se enseña.
 *
 * Un rey stealth ya ha elegido aunque la mesa no enseñe su carta (`oculto`).
 *
 * `rolRecienPuesto`: la BD acaba de aceptar mi rol y la mesa leída todavía es
 * de antes (no lo sabe). Sin esto, el panel diría un momento "Primero pon tu
 * rol." justo después de ponerlo.
 */
export function puedeElegirMiPersonaje(
  mesa: Pick<MesaCompartida, "rey" | "asientos" | "fase">,
  miPosicion: number,
  rolRecienPuesto = false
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

/** Qué enseña el panel "Tu personaje". */
export interface ControlesJugador {
  /** Pedir la dinastía (la carta elegida es LE). */
  pedirDinastia: boolean;
  /**
   * La dinastía ya no se cambia: la mesa está revelada (decisión del cliente).
   * El selector se enseña deshabilitado, con la que tiene la mesa. No hay
   * riesgo de bloquear la mesa: no se revela mientras un LE no tenga dinastía.
   * La BD no lo comprueba (elegir_dinastia); sólo lo hace la web.
   */
  dinastiaBloqueada: boolean;
  /** Recordar que los demás no ven la carta (stealth). */
  avisoStealth: boolean;
  /**
   * Botón "Revelar mi personaje". Es la única forma de revelar: Gestionar ya
   * no revela a otros (decisión del cliente), así que no puede depender de
   * que este móvil recuerde la carta.
   */
  puedeRevelar: boolean;
}

export function controlesJugador(
  carta: { esStealth?: boolean; esLe: boolean } | null,
  asiento: AsientoCompartido | undefined,
  fase: FaseMesa
): ControlesJugador {
  const pedirDinastia = carta?.esLe === true;
  const dinastiaBloqueada = fase === "revelada";
  // Si la mesa ya enseña mi carta, nadie ve "Stealth": es el rey stealth que
  // se reveló antes de la revelación general (la mesa enmascarada sólo manda
  // `revelado: true` en la fase revelada, pero ya manda su carta).
  const cartaVisible = asiento !== undefined && asiento.excelId !== null && !asiento.oculto;
  if (asiento === undefined || asiento.revelado || cartaVisible) {
    return { pedirDinastia, dinastiaBloqueada, avisoStealth: false, puedeRevelar: false };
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
