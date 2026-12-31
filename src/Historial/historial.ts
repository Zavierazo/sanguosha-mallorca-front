/**
 * Historial de partidas (/historial): la respuesta de
 * `fn_historial_partidas` (BD/migration/pg/40_historial_ultima_fecha.sql) y
 * cómo se juntan las tandas de «Ver más». Lógica pura, con tests.
 *
 * La función devuelve un único jsonb por tanda (PostgREST corta en 1000 filas
 * también las funciones que devuelven filas):
 *   {hay_mas, torneos: [{torneo_id, fecha, ultima_fecha, descripcion,
 *     rondas: [{num_partida, fecha, filas: [{jugador, rol, excel_id, nombre,
 *       expansion, version, muerto}]}]}]}
 * Torneos por la última vez que se jugaron (`ultima_fecha`, la ronda más
 * reciente de las que se enseñan) y, a igualdad, por id, los dos de más
 * nuevo a más viejo: un torneo que se continúa meses después vuelve arriba.
 * El cursor de la tanda siguiente es el par (ultima_fecha, id) del último.
 */

/** R = Rey, L = Leal, V = Rebelde, A = Espía (el mapeo de la BD). */
export type RolHistorial = "R" | "L" | "V" | "A";

export const NOMBRE_ROL: Record<RolHistorial, string> = {
  R: "Rey",
  L: "Leal",
  V: "Rebelde",
  A: "Espía",
};

export interface FilaHistorial {
  jugador: string;
  /** Null si la BD trae un rol desconocido (no debería: el trigger lo impide). */
  rol: RolHistorial | null;
  /** La carta: `nombre` null = no se apuntó personaje. */
  excelId: number | null;
  nombre: string | null;
  expansion: string | null;
  version: string | null;
  /** Había muerto al acabar. Null = no se sabe (guardada antes del script 39). */
  muerto: boolean | null;
}

export interface RondaHistorial {
  numPartida: number;
  /** "AAAA-MM-DD": coalesce(partidas.fecha, torneo.fecha), o null. */
  fecha: string | null;
  /** En orden de asiento. */
  filas: FilaHistorial[];
}

export interface TorneoHistorial {
  torneoId: number;
  /** "AAAA-MM-DD" del torneo (el día de la primera ronda), o null. */
  fecha: string | null;
  /** "AAAA-MM-DD" de su ronda más reciente: la clave del orden. */
  ultimaFecha: string;
  descripcion: string | null;
  rondas: RondaHistorial[];
}

/** Lo cargado hasta ahora, o una tanda suelta. */
export interface Historial {
  torneos: TorneoHistorial[];
  hayMas: boolean;
}

/** Lo que pide la tanda siguiente: `p_antes_fecha` y `p_antes_torneo`. */
export interface CursorHistorial {
  fecha: string;
  torneoId: number;
}

const esObjeto = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const enteroPositivo = (v: unknown): number | null =>
  typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null;

const texto = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t;
};

const fechaValida = (v: unknown): string | null => {
  const t = texto(v);
  return t !== null && /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null;
};

const esRol = (v: unknown): v is RolHistorial =>
  v === "R" || v === "L" || v === "V" || v === "A";

function parsearFila(v: unknown): FilaHistorial | null {
  if (!esObjeto(v)) return null;
  const jugador = texto(v.jugador);
  if (jugador === null) return null;
  // `rol` es char(1) en la BD: llega como "R", pero se recorta por si acaso.
  const rol = typeof v.rol === "string" ? v.rol.trim() : v.rol;
  return {
    jugador,
    rol: esRol(rol) ? rol : null,
    excelId: enteroPositivo(v.excel_id),
    nombre: texto(v.nombre),
    expansion: texto(v.expansion),
    version: texto(v.version),
    muerto: typeof v.muerto === "boolean" ? v.muerto : null,
  };
}

/**
 * La ronda sabe quién murió: alguna fila trae el dato. Las guardadas antes del
 * script 39 no lo traen en ninguna, y entonces no se enseña la columna (toda
 * llena de "no se sabe" no diría nada).
 */
export function rondaConMuertos(ronda: RondaHistorial): boolean {
  return ronda.filas.some((f) => f.muerto !== null);
}

function parsearRonda(v: unknown): RondaHistorial | null {
  if (!esObjeto(v)) return null;
  const numPartida = enteroPositivo(v.num_partida);
  if (numPartida === null || !Array.isArray(v.filas)) return null;
  const filas = v.filas.map(parsearFila).filter((f): f is FilaHistorial => f !== null);
  return filas.length === 0 ? null : { numPartida, fecha: fechaValida(v.fecha), filas };
}

function parsearTorneo(v: unknown): TorneoHistorial | null {
  if (!esObjeto(v)) return null;
  const torneoId = enteroPositivo(v.torneo_id);
  // Sin `ultima_fecha` no se sabe dónde va ni sirve de cursor.
  const ultimaFecha = fechaValida(v.ultima_fecha);
  if (torneoId === null || ultimaFecha === null || !Array.isArray(v.rondas)) return null;
  const rondas = v.rondas
    .map(parsearRonda)
    .filter((r): r is RondaHistorial => r !== null);
  if (rondas.length === 0) return null;
  return {
    torneoId,
    fecha: fechaValida(v.fecha),
    ultimaFecha,
    descripcion: texto(v.descripcion),
    rondas,
  };
}

/**
 * Una tanda de `fn_historial_partidas`. Un torneo, ronda o fila mal formado
 * se descarta sin tumbar el resto; una respuesta sin `torneos` lanza (es otra
 * función, o una BD sin el script 38).
 */
export function parsearHistorial(json: unknown): Historial {
  if (!esObjeto(json) || !Array.isArray(json.torneos)) {
    throw new Error("La base de datos no ha devuelto el historial de partidas.");
  }
  return {
    torneos: json.torneos
      .map(parsearTorneo)
      .filter((t): t is TorneoHistorial => t !== null),
    hayMas: json.hay_mas === true,
  };
}

/**
 * Negativo si `a` va antes que `b` en la lista: la última vez que se jugó
 * más reciente primero y, a igualdad, el id mayor. Es el orden de la BD
 * (`order by ultima desc, id desc`); las fechas "AAAA-MM-DD" se comparan
 * como texto.
 */
function compararClave(a: CursorHistorial, b: CursorHistorial): number {
  if (a.fecha !== b.fecha) return a.fecha < b.fecha ? 1 : -1;
  return b.torneoId - a.torneoId;
}

const claveDe = (t: TorneoHistorial): CursorHistorial => ({
  fecha: t.ultimaFecha,
  torneoId: t.torneoId,
});

/**
 * Junta una tanda nueva con lo cargado: sin repetir torneos (dos toques en
 * «Ver más», una respuesta que llega tarde) y siempre en el orden de la BD.
 * `hayMas` es el de la tanda que llega más lejos: una respuesta vieja no
 * vuelve a enseñar «Ver más» cuando ya se llegó al final.
 */
export function anadirTanda(cargado: Historial | null, tanda: Historial): Historial {
  if (cargado === null) return tanda;
  const porId = new Map<number, TorneoHistorial>();
  for (const t of cargado.torneos) porId.set(t.torneoId, t);
  for (const t of tanda.torneos) if (!porId.has(t.torneoId)) porId.set(t.torneoId, t);
  const torneos = Array.from(porId.values()).sort((a, b) =>
    compararClave(claveDe(a), claveDe(b))
  );

  const ultimoCargado = cursorSiguiente(cargado);
  const ultimoTanda = cursorSiguiente(tanda);
  let hayMas: boolean;
  if (ultimoTanda === null) {
    // Tanda vacía: pedida tras el último, no queda nada más.
    hayMas = cargado.hayMas && tanda.hayMas;
  } else if (ultimoCargado === null || compararClave(ultimoTanda, ultimoCargado) > 0) {
    hayMas = tanda.hayMas;
  } else {
    hayMas = cargado.hayMas;
  }
  return { torneos, hayMas };
}

/** El cursor de la tanda siguiente: la clave del último cargado. */
export function cursorSiguiente(h: Historial): CursorHistorial | null {
  return h.torneos.length === 0 ? null : claveDe(h.torneos[h.torneos.length - 1]);
}

/**
 * La fecha que se pinta junto a «Ronda N»: sólo si no es la del torneo (una
 * continuación otro día, o una sesión que pasa de medianoche).
 */
export function fechaDeRonda(torneo: TorneoHistorial, ronda: RondaHistorial): string | null {
  return ronda.fecha !== null && ronda.fecha !== torneo.fecha ? ronda.fecha : null;
}

/**
 * El torneo de `?torneo=N`: el enlace que pone el aviso de Telegram de
 * `avisar-partida` al guardar. Sólo dígitos y mayor que 0; cualquier otra
 * cosa es como no traer parámetro.
 */
export function leerTorneoEnlace(search: string): number | null {
  const valor = new URLSearchParams(search).get("torneo");
  if (valor === null || !/^\d+$/.test(valor)) return null;
  const n = Number(valor);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

const FORMATO_FECHA = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/**
 * "12 dic 2026". La fecha de la BD es un día del calendario (Europe/Madrid),
 * sin hora: se pinta en UTC para que el huso del móvil no la mueva un día.
 */
export function fechaLegible(fecha: string | null): string | null {
  if (fecha === null) return null;
  const [a, m, d] = fecha.split("-").map(Number);
  return FORMATO_FECHA.format(new Date(Date.UTC(a, m - 1, d)));
}
