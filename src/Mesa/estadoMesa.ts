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
}

/**
 * "compartida": cada jugador apunta el personaje que eligió offline.
 * "automatico": la BD reparte rol y mano a cada uno (script 29).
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
    });
  }
  asientos.sort((x, y) => x.posicion - y.posicion);
  if (asientos.length < 5 || asientos.length > 10 || rey >= asientos.length) return null;
  return {
    id: m.id.toLowerCase(),
    canal: m.canal.toLowerCase(),
    version,
    // Sin `modo` (servidor anterior al 29) la mesa es la compartida.
    modo: m.modo === "automatico" ? "automatico" : "compartida",
    nivel,
    isRanked: m.is_ranked !== false,
    numPartida: entero(m.num_partida),
    torneoId: entero(m.torneo_id),
    rey,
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
    posicion: a.posicion,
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
  /**
   * Sólo en la mesa con reparto automático: la clave del asiento que devolvió
   * reclamar_asiento_reparto. Es lo que deja leer el rol y la mano propios.
   */
  clave?: string;
}

/*
 * La identidad en la URL: `?m=<mesa>&yo=<posición>[.<clave>]`.
 *
 * Para cambiar de navegador sin perder el asiento (típico: se entra desde el
 * navegador de Telegram y luego "Abrir en el navegador"). La identidad de cada
 * dispositivo vive en localStorage, que no viaja entre navegadores; la URL sí.
 *
 * - Mesa automática: posición y clave del asiento. La clave es lo único que
 *   deja leer el rol y la mano (leer_mi_asiento), así que esta URL es
 *   PERSONAL: quien la abra ve ese rol.
 * - Mesa compartida: sólo la posición (no hay clave ni nada secreto).
 *
 * Nunca lleva la carta: delataría un stealth o la elección antes de revelar.
 */
export interface YoUrl {
  posicion: number;
  /** Sólo en la mesa automática. */
  clave?: string;
}

const PARAMETRO_YO = "yo";

/** El `yo` de la URL, o null si falta o no tiene la forma `N` / `N.<uuid>`. */
export function leerYoDeUrl(search: string): YoUrl | null {
  const valor = new URLSearchParams(search).get(PARAMETRO_YO);
  const partes = valor === null ? null : /^(\d{1,2})(?:\.(.+))?$/.exec(valor);
  if (!partes) return null;
  const posicion = Number(partes[1]);
  if (partes[2] === undefined) return { posicion };
  return esUuid(partes[2]) ? { posicion, clave: partes[2].toLowerCase() } : null;
}

/**
 * El search con el `yo` de `mio` (o sin él, con null), conservando el resto
 * (`m`, `ficha`...). La clave sólo se escribe en la mesa automática; una
 * identidad automática sin clave no sirve para nada en otro navegador, así que
 * se quita.
 */
export function conYo(search: string, mio: MiAsiento | null, modo: ModoMesa): string {
  const parametros = new URLSearchParams(search);
  if (mio === null || (modo === "automatico" && !mio.clave)) {
    parametros.delete(PARAMETRO_YO);
  } else {
    parametros.set(
      PARAMETRO_YO,
      modo === "automatico" ? `${mio.posicion}.${mio.clave}` : String(mio.posicion)
    );
  }
  const resultado = parametros.toString();
  return resultado ? `?${resultado}` : "";
}

/**
 * Mesa compartida: el asiento que dice la URL, si existe y sigue reclamado (si
 * lo liberaron, ya no es de nadie y el enlace no debe dárselo a quien lo abra).
 * En la automática no se decide aquí: manda leer_mi_asiento con la clave.
 */
export function asientoAdoptable(
  mesa: Pick<MesaCompartida, "asientos">,
  yo: YoUrl
): AsientoCompartido | null {
  const a = mesa.asientos.find((x) => x.posicion === yo.posicion);
  return a?.reclamado ? a : null;
}

/*
 * Mi identidad frente a la mesa que llega.
 *
 * El panel compara mi asiento con cada mesa leída: si lo liberaron (Gestionar)
 * dejo de ser ese jugador, y si otro me cambió la carta y ya se ve, la adopto.
 * Pero una mesa leída ANTES de que mi escritura se aplique no sabe nada de
 * ella, y compararla deshace lo recién hecho: al identificarme a la vez que
 * otro, la lectura de su cambio llegaba antes que mi respuesta, con mi asiento
 * aún libre, y me borraba la identidad (en la mesa automática, con la clave y
 * el rol). Por eso, mientras una escritura propia está en vuelo no se mira
 * ninguna mesa, y después sólo las que tienen la versión que devolvió la BD
 * (`mesa_cambiada`) o una posterior.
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

/** Lo que leer_mi_asiento devuelve del asiento propio (mesa automática). */
export interface MiReparto {
  /** null si el asiento se liberó tras repartir (rolOculto). */
  rol: RolMesa | null;
  /** La mano del mazo general. */
  mano: number[];
  /** Sólo el rey: sus cartas del mazo de reyes. */
  manoRey: number[];
  /** El asiento se liberó después de repartir: ni rol ni mano a la vista. */
  rolOculto: boolean;
}

const listaEnteros = (v: unknown): number[] =>
  Array.isArray(v)
    ? v.filter((x): x is number => entero(x) !== null && (x as number) > 0)
    : [];

/** Null si la clave ya no vale (asiento liberado) o la mesa no existe. */
export function parsearMiReparto(json: unknown): MiReparto | null {
  if (typeof json !== "object" || json === null || Array.isArray(json)) return null;
  const r = json as Record<string, unknown>;
  const rolOculto = r.rol_oculto === true;
  const rol = r.rol === "R" || r.rol === "L" || r.rol === "V" || r.rol === "A" ? r.rol : null;
  if (!rolOculto && rol === null) return null;
  return {
    rol: rolOculto ? null : rol,
    mano: rolOculto ? [] : listaEnteros(r.mano),
    manoRey: rolOculto ? [] : listaEnteros(r.mano_rey),
    rolOculto,
  };
}

/**
 * Las imágenes de `public/img/roles/`, relativas a `BASE_URL` (sin `/` delante).
 * Respetar las mayúsculas: Cloudflare las distingue. Un test comprueba que los
 * ficheros existen, porque con el modo SPA una ruta mala no da 404.
 */
export const IMAGEN_ROL: Readonly<Record<RolMesa, string>> = {
  R: "img/roles/King-icon.png",
  L: "img/roles/Loyalist-icon.png",
  V: "img/roles/Rebel-icon.png",
  A: "img/roles/Spy-icon.png",
};
/** La máscara: el rol tapado (mesa revelada, o rol desconocido en este dispositivo). */
export const IMAGEN_DORSO_ROL = "img/roles/Mask-icon.png";
export const NOMBRE_ROL: Readonly<Record<RolMesa, string>> = {
  R: "Rey",
  L: "Leal",
  V: "Rebelde",
  A: "Espía",
};

/**
 * Qué icono de rol se enseña en el asiento propio: el rol mientras se elige;
 * la máscara en cuanto la mesa se revela (salvo los segundos en que el jugador
 * la toca para mirarlo); y siempre la máscara si este dispositivo no conoce el rol.
 */
export function imagenRol(rol: RolMesa | null, fase: FaseMesa, mirando: boolean): string {
  if (rol === null) return IMAGEN_DORSO_ROL;
  return fase === "revelada" && !mirando ? IMAGEN_DORSO_ROL : IMAGEN_ROL[rol];
}

/**
 * ¿Puede elegir ya de su mano? El rey, mientras no haya elegido (después, su
 * carta sólo se cambia desde Gestionar); el resto, cuando ya ha elegido el
 * rey. La BD lo comprueba igual (elegir_de_mano): esto sólo decide los botones.
 */
export function puedeElegirDeMano(
  mesa: Pick<MesaCompartida, "rey" | "asientos">,
  miPosicion: number
): { puede: boolean; motivo: "esperaRey" | "reyYaEligio" | null } {
  const rey = mesa.asientos.find((a) => a.posicion === mesa.rey);
  if (miPosicion === mesa.rey) {
    return rey?.excelId != null || rey?.oculto
      ? { puede: false, motivo: "reyYaEligio" }
      : { puede: true, motivo: null };
  }
  return rey?.excelId != null || rey?.oculto
    ? { puede: true, motivo: null }
    : { puede: false, motivo: "esperaRey" };
}

/** Qué enseña el panel "Tu personaje". */
export interface ControlesJugador {
  /** Pedir la dinastía (la carta elegida es LE). */
  pedirDinastia: boolean;
  /** Recordar que los demás no ven la carta (stealth). */
  avisoStealth: boolean;
  /** Botón "Revelar mi personaje". */
  puedeRevelar: boolean;
}

export function controlesJugador(
  carta: { esStealth?: boolean; esLe: boolean } | null,
  asiento: AsientoCompartido | undefined,
): ControlesJugador {
  const stealthSinRevelar =
    carta?.esStealth === true && asiento !== undefined && !asiento.revelado;
  return {
    pedirDinastia: carta?.esLe === true,
    avisoStealth: stealthSinRevelar,
    // Revelar tiene sentido cuando la carta se vería si no fuera stealth: en
    // la fase revelada (o siendo el rey, cuya carta se ve desde el principio).
    // La BD marca `oculto` justo en ese momento.
    puedeRevelar: stealthSinRevelar && asiento?.oculto === true,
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
    ...(esUuid(a.clave) ? { clave: a.clave } : {}),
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
