import { getSupabase } from "./client";
import type { PlayerScore } from "../Ranking/tipos";
import type { Personaje } from "../data/types";
import { leerConReintento } from "../data";
import { fetchAllPages } from "../data/supabaseSource";

/**
 * La carta de personaje tal como la identifica la base de datos: los cinco
 * campos de la clave única `personajes_clave_key`
 * (BD/migration/pg/28_personajes_sin_nivel.sql), más el `excel_id`.
 * crear_torneo() reutiliza la fila si la combinación existe y si no la inserta;
 * `puntuaciones.personaje` guarda el id. Los campos van tal cual salen del
 * Excel (recortados, vacío es null): cualquier otra limpieza crearía una fila
 * duplicada por la diferencia.
 *
 * El nivel NO va: cambia en el Excel sin que cambie el personaje, y el de la
 * partida ya viaja en `PartidaPayload`. `excel_id` tampoco es clave: sólo se
 * guarda al crear la carta, y si la carta ya existe no se actualiza.
 */
export interface CartaPersonaje {
  codigo: string | null;
  servidor: string | null;
  expansion: string | null;
  version: string | null;
  nombre: string;
  excel_id: number;
}

/** Lo común a la fila que se envía y a la que se muestra. */
interface FilaBase {
  num_partida: number;
  jugador: string;
  rol: string;
  puntos: number;
  ganada: boolean;
}

/** Una fila de puntuaciones, tal cual las espera crear_torneo(). */
export interface FilaPuntuacion extends FilaBase {
  /** La carta que llevaba, o null si no se apuntó. */
  personaje: CartaPersonaje | null;
  /**
   * Había muerto al acabar la partida (`puntuaciones.muerto`, desde
   * BD/migration/pg/39_puntuaciones_muerto.sql). Una BD anterior al 39 lo
   * ignora.
   */
  muerto: boolean;
}

/**
 * Lo que es de cada partida y no de cada jugador: va a `public.partidas`.
 *
 * Desde BD/migration/pg/23_datos_por_partida.sql, crear_torneo() exige una
 * entrada por cada `num_partida` de `filas`, ni una más ni una menos, y ya no
 * lee `nivel` ni `is_ranked` de la raíz del payload.
 */
export interface PartidaPayload {
  num_partida: number;
  nivel: number;
  is_ranked: boolean;
}

export interface CrearTorneoPayload {
  /** null crea un torneo nuevo; un id continúa uno existente. */
  torneo_id: number | null;
  descripcion: string;
  fecha: string;
  scoring_system: string;
  partidas: PartidaPayload[];
  filas: FilaPuntuacion[];
}

/** Lo que devuelve crear_torneo(): el equivalente a los SELECT finales del script. */
export interface CrearTorneoResultado {
  torneo_id: number;
  torneo_creado: boolean;
  descripcion: string | null;
  fecha: string;
  scoring_system: string;
  /** Los números de partida insertados. Es lo que recibe avisarPartida(). */
  partidas: number[];
  /** Lo que quedó guardado de cada una. */
  partidas_detalle: PartidaPayload[];
  puntuaciones_insertadas: number;
  /** Cartas que no estaban en `personajes` y se han insertado. */
  personajes_creados: number;
  jugadores_creados: string[];
  /**
   * true si este mismo envío ya se había guardado antes (la respuesta de aquel
   * intento no llegó): no se ha insertado nada y `torneo_id` es el de
   * entonces. Huella del envío: torneos nuevos desde BD/migration/pg/31 y
   * continuaciones desde el 32.
   */
  repetido: boolean;
}

/** Lo que se espera a crear_torneo antes de dar el envío por perdido. */
export const TIEMPO_CREAR_TORNEO_MS = 20_000;
/** Lo que se espera a las Edge Functions de aviso. */
const TIEMPO_AVISO_MS = 15_000;

/**
 * crear_torneo no ha contestado a tiempo. No se sabe si se guardó: la
 * petición pudo llegar y confirmarse con la respuesta perdida por el camino.
 * Reintentar es seguro (la base de datos reconoce el mismo envío y devuelve el
 * torneo ya guardado: el 31 para torneos nuevos y el 32 para continuaciones),
 * así que el mensaje lo dice.
 */
export class CrearTorneoSinRespuestaError extends Error {
  constructor(segundos: number) {
    super(
      `La base de datos no ha contestado en ${segundos} s, así que no se sabe si se ha guardado. ` +
        "Vuelve a pulsar el botón sin cambiar nada: si ya estaba guardado no se duplica, y te lo dirá."
    );
    this.name = "CrearTorneoSinRespuestaError";
  }
}

/** El nivel y el ranked que la pantalla tiene apuntados para una ronda. */
export interface DatosRonda {
  nivel: number | null | undefined;
  isRanked: boolean | null | undefined;
}

export interface DatosDePartidas {
  partidas: PartidaPayload[];
  /** Rondas con filas pero sin nivel o sin ranked: no se puede guardar. */
  incompletas: number[];
}

/**
 * Nivel y ranked de cada partida que se va a enviar.
 *
 * La lista sale de los `num_partida` de las FILAS, no de recorrer todas las
 * rondas de la pantalla. Es lo que hace que una ronda importada con Continue
 * Tournament (que `buildFilas` descarta) no se reenvíe como partida: si se
 * enviara, crear_torneo() la rechazaría por "ronda con nivel pero ninguna
 * puntuación", o por "ya tiene registrada la partida".
 *
 * Una ronda sin nivel o sin ranked va a `incompletas` en vez de rellenarse con
 * un valor por defecto: el nivel multiplica la experiencia de toda la mesa, y
 * un valor inventado entraría en la base de datos sin que nadie lo note.
 */
export function datosDePartidas(
  filas: readonly { num_partida: number }[],
  datosDe: (numPartida: number) => DatosRonda | null | undefined
): DatosDePartidas {
  const numeros = Array.from(new Set(filas.map((f) => f.num_partida))).sort(
    (a, b) => a - b
  );
  const partidas: PartidaPayload[] = [];
  const incompletas: number[] = [];

  for (const num_partida of numeros) {
    const datos = datosDe(num_partida);
    const nivel = datos?.nivel;
    const isRanked = datos?.isRanked;
    if (
      typeof nivel !== "number" ||
      !Number.isFinite(nivel) ||
      typeof isRanked !== "boolean"
    ) {
      incompletas.push(num_partida);
      continue;
    }
    partidas.push({ num_partida, nivel, is_ranked: isRanked });
  }

  return { partidas, incompletas };
}

/**
 * Una fila tal como la muestra la pantalla (resumen, Raw Data, aviso).
 *
 * `vive` sale de `alive` del modal (o de la Mesa, o del "muere" del Raw Data).
 * Se guarda como `muerto` (su contrario) desde el script 39: `buildFilas` lo
 * traduce. El personaje va como nombre y excelID; `buildFilas` lo convierte en
 * la carta.
 */
export interface FilaPuntuacionDetalle extends FilaBase {
  vive: boolean;
  /** Nombre del personaje, para mostrar. */
  personaje: string | null;
  /** `excelID` de characters.xlsm: lo que `buildFilas` traduce a la carta. */
  excelIdPersonaje: number | null;
}

/**
 * Convierte la matriz ronda x jugador del componente en filas.
 *
 * El emparejamiento nombre-puntuación se hace ANTES de filtrar. Si se filtra
 * primero, el índice que llega al map es el del array ya filtrado y los nombres
 * se desplazan: en un torneo continuado, donde las filas ya guardadas se
 * descartan, los puntos acabarían asignados al jugador equivocado.
 *
 * Es la ÚNICA implementación de ese emparejado, y de ahí salen las tres salidas
 * de la pantalla: el envío a la base de datos, el bloque de Raw Data que se
 * comparte y el resumen de "qué se va a guardar". Así no pueden divergir.
 */
export function emparejarFilas(
  playerScores: PlayerScore[][],
  players: string[]
): FilaPuntuacionDetalle[] {
  return playerScores.flatMap((round, roundIndex) =>
    (round ?? [])
      .map((score, playerIndex) => ({ score, jugador: players[playerIndex] }))
      .filter(
        ({ score, jugador }) =>
          Boolean(jugador) &&
          score != null &&
          score.role !== null &&
          !score.imported
      )
      .map(({ score, jugador }) => ({
        num_partida: roundIndex + 1,
        jugador,
        rol: score.role as string,
        puntos: score.score,
        ganada: Boolean(score.winner),
        // Una cadena vacía es "sin apuntar", y sin nombre no se guarda la carta.
        personaje: score.personaje?.trim() || null,
        excelIdPersonaje: score.personaje?.trim() ? score.excelIdPersonaje : null,
        vive: score.alive !== false,
      }))
  );
}

/** La carta de una fila del catálogo: los cinco campos de la clave y su excelID. */
function cartaDe(personaje: Personaje): CartaPersonaje {
  return {
    codigo: personaje.codigo ?? null,
    servidor: personaje.servidor ?? null,
    expansion: personaje.expansion ?? null,
    version: personaje.version ?? null,
    nombre: personaje.nombre,
    excel_id: personaje.excelId,
  };
}

function porExcelId(catalogo: readonly Personaje[] | null): Map<number, Personaje> {
  return new Map((catalogo ?? []).map((p) => [p.excelId, p]));
}

/**
 * Las mismas filas, con sólo las columnas que acepta crear_torneo().
 *
 * El personaje se traduce de `excelIdPersonaje` a la carta con el catálogo
 * cargado. Una fila con personaje que no se puede traducir (sin catálogo, o la
 * fila ya no existe) sale con personaje null: `personajesSinResolver` las
 * enumera y GuardarPartida no deja guardar mientras haya alguna, para que el
 * null no llegue a la base de datos como "no se apuntó".
 */
export function buildFilas(
  playerScores: PlayerScore[][],
  players: string[],
  catalogo: readonly Personaje[] | null
): FilaPuntuacion[] {
  const cartas = porExcelId(catalogo);
  return emparejarFilas(playerScores, players).map(
    ({ num_partida, jugador, rol, puntos, ganada, excelIdPersonaje, vive }) => {
      const personaje = excelIdPersonaje === null ? undefined : cartas.get(excelIdPersonaje);
      return {
        num_partida,
        jugador,
        rol,
        puntos,
        ganada,
        personaje: personaje ? cartaDe(personaje) : null,
        muerto: !vive,
      };
    }
  );
}

/** Una fila con personaje apuntado que no se puede traducir a una carta. */
export interface PersonajeSinResolver {
  num_partida: number;
  jugador: string;
  personaje: string;
}

/**
 * Las filas con personaje apuntado que `buildFilas` no sabe traducir: el
 * catálogo no ha cargado, la ronda no guardó la fila del Excel, o esa fila ya
 * no está. Impiden guardar.
 */
export function personajesSinResolver(
  playerScores: PlayerScore[][],
  players: string[],
  catalogo: readonly Personaje[] | null
): PersonajeSinResolver[] {
  const cartas = porExcelId(catalogo);
  return emparejarFilas(playerScores, players)
    .filter(
      (f) =>
        f.personaje !== null &&
        (f.excelIdPersonaje === null || !cartas.has(f.excelIdPersonaje))
    )
    .map(({ num_partida, jugador, personaje }) => ({
      num_partida,
      jugador,
      personaje: personaje as string,
    }));
}

/**
 * Qué nombres del lote no están en la tabla de jugadores.
 *
 * El selector de la página permite teclear nombres nuevos, así que una errata
 * ("Miqel") crearía un jugador y sus puntos desaparecerían del ranking real.
 * crear_torneo() se niega en ese caso, pero conviene avisar antes de que el
 * usuario le dé al botón.
 *
 * La comparación ignora mayúsculas porque la columna es citext: en la base de
 * datos 'AliG' y 'Alig' son el mismo jugador, y aquí tiene que serlo también.
 */
export async function jugadoresDesconocidos(
  nombres: string[]
): Promise<string[]> {
  const buscados = Array.from(
    new Map(
      nombres
        .map((n) => n.trim())
        .filter((n) => n.length > 0)
        .map((n) => [n.toLocaleLowerCase(), n])
    ).values()
  );

  if (buscados.length === 0) return [];

  // Con el tope de 10 s y el reintento de las demás lecturas: sin tope, con
  // mala red la petición podía no volver nunca, y GuardarPartida se quedaba
  // en "Comprobando los nombres…" sin dejar guardar. Por páginas, por el
  // corte de 1000 filas de PostgREST (hoy son ~180).
  const filas = await leerConReintento("jugadoresDesconocidos", () =>
    fetchAllPages((desde, hasta, signal) =>
      getSupabase()
        .from("v_jugadores")
        .select("nombre")
        .order("id", { ascending: true })
        .range(desde, hasta)
        .abortSignal(signal)
    )
  );

  const conocidos = new Set(
    filas
      .map((row) => row.nombre)
      .filter((n): n is string => Boolean(n))
      .map((n) => n.trim().toLocaleLowerCase())
  );

  return buscados.filter((n) => !conocidos.has(n.toLocaleLowerCase()));
}

/** Un jugador que murió en una ronda, para pintar "muere" en el aviso. */
export interface MuertoAviso {
  num_partida: number;
  jugador: string;
}

/**
 * Avisa al grupo de Telegram de que se acaba de guardar una partida.
 *
 * El id del torneo y los números de partida son la parte que la Edge Function
 * recompone leyendo la base de datos: jugadores, roles, puntos y quién insertó
 * salen de las tablas, no del navegador, para que quien inserta no pueda
 * guardar una cosa y anunciar otra.
 *
 * `muertos` es la excepción: hasta el script 39 quién sobrevivió no se
 * guardaba en `puntuaciones`, y la función (desplegada antes) no lo lee de
 * ahí. Viaja desde el cliente y es sólo informativo (contexto del estado final
 * de la mesa): no afecta al ranking. Sale de las mismas filas que el
 * `muerto` que se guarda, así que dicen lo mismo.
 *
 * `web` es la otra: la dirección de esta web, de la que la función monta el
 * enlace «Ver en el historial» (`/historial?torneo=N`). Sólo decide adónde
 * apunta el enlace, no lo que se anuncia; es la misma regla que el enlace de
 * la mesa (MesaDeRonda), y desde localhost enlaza a localhost.
 *
 * El token del bot vive en los secretos de Edge Functions, nunca aquí: todo lo
 * que empieza por `VITE_` acaba en el bundle, y el bundle está en un repositorio
 * público.
 *
 * Lanza si no se ha podido avisar. Quien llama tiene que tratarlo como un aviso,
 * no como un fallo al guardar: cuando esto se ejecuta la partida ya está en la
 * base de datos y no hay vuelta atrás.
 */
export async function avisarPartida(
  torneoId: number,
  partidas: number[],
  muertos: MuertoAviso[]
): Promise<void> {
  const { error } = await getSupabase().functions.invoke("avisar-partida", {
    body: {
      torneo_id: torneoId,
      partidas,
      muertos,
      web: new URL(import.meta.env.BASE_URL, window.location.origin).toString(),
    },
    timeout: TIEMPO_AVISO_MS,
  });

  if (error) throw new Error(await detalleErrorFuncion(error));
}

/**
 * Los muertos de las filas que se van a guardar, para `avisarPartida`.
 *
 * Sale de las MISMAS filas que el resto del aviso (`emparejarFilas`, vía
 * `FilaPuntuacionDetalle.vive`), así que lo que se anuncia muerto es lo que el
 * organizador marcó muerto en el modal. Las filas importadas ya están excluidas
 * de `filas`, igual que en el envío a la base de datos.
 */
export function muertosDeFilas(filas: FilaPuntuacionDetalle[]): MuertoAviso[] {
  return filas
    .filter((f) => !f.vive)
    .map((f) => ({ num_partida: f.num_partida, jugador: f.jugador }));
}

/**
 * Publica el enlace a una mesa en el tema de "mesas" del grupo de Telegram.
 *
 * A diferencia de avisarPartida, el **texto lo compone el cliente**: una mesa
 * planificada (quién se sienta y con qué personaje) no está en la base de datos,
 * así que la Edge Function no puede recomponerla. Por eso `avisar-mesa` recibe
 * el mensaje ya hecho y sólo comprueba que quien llama es organizador antes de
 * enviarlo. La función publica en el tema `telegramThreadMesaId`, distinto del
 * de los avisos de partida guardada.
 *
 * Lanza si no se ha podido publicar; quien llama lo trata como un aviso: el
 * enlace ya está copiado en el portapapeles, así que el envío al grupo es un
 * extra, no el camino crítico.
 */
export async function avisarMesa(texto: string): Promise<void> {
  const { error } = await getSupabase().functions.invoke("avisar-mesa", {
    body: { texto },
    timeout: TIEMPO_AVISO_MS,
  });

  if (error) throw new Error(await detalleErrorFuncion(error));
}

/**
 * Saca el motivo de verdad de un error de functions.invoke.
 *
 * functions.invoke no lee el cuerpo de una respuesta de error: deja la Response
 * en `context` y devuelve un mensaje genérico ("Edge Function returned a non-2xx
 * status code"), que no dice nada. El motivo real (falta un secreto, el chat_id
 * no es el del grupo, el bot fue expulsado, el tema no existe) va en el JSON.
 */
async function detalleErrorFuncion(error: {
  message: string;
  context?: unknown;
}): Promise<string> {
  let detalle = error.message;
  const contexto = error.context;
  if (contexto instanceof Response) {
    try {
      const cuerpo = (await contexto.json()) as { error?: string };
      if (cuerpo?.error) detalle = cuerpo.error;
    } catch {
      // Respuesta sin JSON (un 502 del gateway, por ejemplo): se queda el
      // mensaje genérico, que al menos dice que la llamada no llegó.
    }
  }
  return detalle;
}

/**
 * Da de alta la sesión de juego. Una llamada, una transacción.
 *
 * Todo lo que el script de SSMS hacía entre BEGIN y COMMIT pasa dentro de la
 * función de PostgreSQL: si cualquier paso falla, no queda nada a medias.
 *
 * Con tope de tiempo: supabase-js no trae ninguno, y una petición colgada
 * dejaba el botón en "Guardando..." para siempre, con la tentación de recargar
 * y reintentar. postgrest-js no reintenta los POST por su cuenta (sólo GET y
 * HEAD), así que el único reintento es el del usuario, y la huella del envío
 * en la base de datos lo hace seguro.
 */
export async function crearTorneo(
  payload: CrearTorneoPayload,
  crearJugadores = false
): Promise<CrearTorneoResultado> {
  const signal = AbortSignal.timeout(TIEMPO_CREAR_TORNEO_MS);
  const { data, error } = await getSupabase()
    .rpc("crear_torneo", {
      p_payload: payload as unknown as never,
      p_crear_jugadores: crearJugadores,
    })
    .abortSignal(signal);

  // El aborto no lanza: llega como error. Se reconoce por la señal, no por el
  // nombre del error (ver la nota de fetchAllPages en ../data/supabaseSource.ts).
  if (error && signal.aborted) {
    throw new CrearTorneoSinRespuestaError(TIEMPO_CREAR_TORNEO_MS / 1000);
  }

  if (error) {
    // Los mensajes de las excepciones de crear_torneo() ya están redactados
    // para leerse tal cual; details/hint sólo aparecen en fallos inesperados.
    const extra = [error.details, error.hint].filter(Boolean).join(" ");
    throw new Error(extra ? `${error.message} ${extra}` : error.message);
  }

  return data as unknown as CrearTorneoResultado;
}
