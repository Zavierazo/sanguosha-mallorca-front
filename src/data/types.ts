/**
 * Contrato de lectura de datos.
 *
 * Una sola implementación (Supabase, ./supabaseSource.ts). Si no responde, la
 * web lo dice y ofrece reintentar: no hay copia de respaldo, porque servir
 * datos viejos sin que se note es peor que un error a la vista. Ver ./index.ts.
 *
 * El contrato describe lo que la web necesita en sus propios términos y no en
 * los de la base de datos: es lo que mantiene los detalles de PostgREST
 * (paginación, nombres de columna, nulos) dentro de ./supabaseSource.ts y
 * fuera de Ranking.tsx.
 */

/** Un jugador y la última vez que jugó. Alimenta el selector de jugadores. */
export interface PlayerActivity {
  nombre: string;
  /**
   * `YYYY-MM-DD`, o null si no consta. Null cuenta como jugador activo: ante
   * la duda, el jugador sale en el selector. Hoy no hay ninguna fila así.
   */
  ultimaPartida: string | null;
}

/** Nivel efectivo de un jugador, para autoseleccionar el nivel de la partida. */
export interface PlayerLevel {
  nombre: string;
  /**
   * `max_nivel_jugado`: el nivel más alto que el jugador ha jugado en mesa. Es
   * el número que propone el desplegable de nivel. Null cuando no tiene nivel
   * todavía.
   */
  nivel: number | null;
  /**
   * `nivel_desbloqueado`: el nivel más alto cuyo umbral de experiencia ya ha
   * superado el jugador, con independencia de lo que haya jugado.
   *
   * Sólo se usa para avisar de que un jugador está "al 100 %", que es
   * exactamente `nivel_desbloqueado > max_nivel_jugado`, la misma condición que
   * `v_nivel_jugadores.completo` (ver BD/migration/pg/09_v_nivel_jugadores.sql).
   * No es `porcentaje >= 100`: ese llega a 100 por redondeo sin serlo.
   *
   * Null significa que no ha desbloqueado ningún nivel todavía.
   */
  nivelDesbloqueado: number | null;
}

/** Resumen de un torneo. La web avisa si los jugadores ya han jugado juntos. */
export interface TournamentSummary {
  /** Se maneja como cadena porque es la clave con la que compara la web. */
  torneoId: string;
  /** Alfabético, para comparar conjuntos de jugadores. */
  jugadores: string[];
  /** Orden de primera aparición, que es el orden de asiento en la mesa. */
  jugadoresOrdenOriginal: string[];
  maxNumPartida: number;
  numJugadores: number;
  isCompleted: boolean;
  /** `YYYY-MM-DD` del sistema de puntuación vigente, o null. */
  scoringSystem: string | null;
}

/** Una celda de la tabla de un torneo ya jugado. */
export interface RoundEntry {
  role: string;
  score: number;
  winner: boolean;
  /**
   * `partidas.nivel` e `is_ranked` de esa ronda: el mismo valor en todas las
   * celdas de la ronda. Sirven para que la ronda nueva de un torneo continuado
   * herede el nivel y el ranked de la última jugada. Null en partidas antiguas.
   */
  nivel: number | null;
  isRanked: boolean | null;
}

/** numPartida -> jugador -> resultado. Lo convierte `rondasDeTorneo` (Ranking/continuarTorneo.ts). */
export type TournamentRounds = Map<number, Map<string, RoundEntry>>;

/**
 * Una entrada del catálogo de personajes.
 *
 * El mismo nombre puede aparecer en varios niveles (Sūn Quán está en cinco), así
 * que el nombre NO identifica una fila. Lo que identifica la carta, también en
 * la base de datos (`personajes_clave_key`, BD/migration/pg/28), es la
 * combinación (codigo, servidor, expansion, version, nombre), sin el nivel; al
 * guardar se manda esa combinación con el `excelId` y `puntuaciones.personaje`
 * guarda el id de la fila.
 */
export interface Personaje {
  /** Columna `code` del Excel. No es única por sí sola. */
  codigo?: string | null;
  nombre: string;
  nombreDorso?: string | null;
  /**
   * Columna opcional `Prefijo_ZH`: prefijos de `name_ZH` separados por `|`
   * (`★|神`) que se quitan para enlazar a Moegirl (src/Mesa/enlacesChinos.ts).
   * Sin la clave si la celda está vacía. Fuera de la clave de la carta en la BD.
   */
  prefijoZh?: string;
  /**
   * Columna opcional `Prefijo_EN` ("SP", "OL SP"): va delante, con un espacio,
   * del nombre que se enseña (Name_Pinyin o Name_EN; ver
   * src/data/nombrePersonaje.ts). Sólo para mostrar: `nombre` no lo lleva,
   * porque es la clave de la carta en la BD y lo que se empareja con lo
   * guardado. Sin la clave si la celda está vacía.
   */
  prefijoEn?: string;
  /** Entero de 1 a 15, o 6.5. */
  nivel: number;
  dinastia?: string | null;
  /**
   * Columna `excelID` de characters.xlsm: identificador único por línea (el
   * lector falla si falta, se repite o no es un entero positivo). Es la
   * identidad de la carta en el front (mesa, borrador, selector). No es el
   * número de fila: ése cambia al reordenar la hoja.
   */
  excelId: number;
  hp?: string | null;
  shield?: string | null;
  charges?: string | null;
  skills?: string | null;
  additionalSkills?: string | null;
  faq?: string | null;
  lore?: string | null;
  /** Columna opcional `shortLore` del Excel: texto plano, sin formato. */
  shortLore?: string | null;
  /** Columna opcional `alternative versions` del Excel: texto plano. */
  alternativeVersions?: string | null;
  /**
   * Columna opcional `Name_Pinyin`: el nombre con tonos que enseña la Mesa.
   * Sólo para mostrar; la clave de la carta en la BD sigue siendo `nombre`
   * (`Name_EN`).
   */
  nombrePinyin?: string | null;
  /**
   * Columna opcional `image`: nombre del fichero (con extensión) dentro del
   * bucket público `character_illustrations` de Supabase Storage.
   */
  imagen?: string | null;
  /**
   * Columna opcional `isStealth`: el personaje tiene stealth y la Mesa lo
   * enseña como "Stealth" hasta que su dueño lo revela. Fuera de la clave de la
   * carta en la BD.
   */
  esStealth?: boolean;
  /**
   * Columna opcional `isRuler`: carta del mazo de reyes. En la mesa con reparto
   * automático el rey recibe 5 de ellas (además de 3 del mazo general).
   */
  esRuler?: boolean;
  /**
   * Columna opcional `Práctico offline`: si tiene algo escrito, la carta no es
   * práctica en la mesa física: no se ofrece en ningún selector de la mesa ni
   * entra en el reparto automático (ver ./mazos.ts).
   */
  practicoOffline?: string | null;
  /**
   * Columna opcional `Impreso_Por`: los jugadores que tienen esta carta impresa
   * (separados por "," en el Excel), recortados y sin repetir (sin distinguir
   * mayúsculas). Sin la clave si la celda está vacía: la carta sólo sale con el
   * mazo "Todos". Ver ./mazos.ts.
   */
  impreso?: string[];
  servidor?: string | null;
  expansion?: string | null;
  version?: string | null;
  skillsRichText?: PersonajeFragmentoTexto[] | null;
  additionalSkillsRichText?: PersonajeFragmentoTexto[] | null;
  faqRichText?: PersonajeFragmentoTexto[] | null;
  loreRichText?: PersonajeFragmentoTexto[] | null;
}

/** Fragmento de texto y formato de fuente procedentes de una celda de Excel. */
export interface PersonajeFragmentoTexto {
  texto: string;
  negrita?: boolean;
  cursiva?: boolean;
  subrayado?: "single" | "double" | "dotted" | "dashed" | "wavy";
  tachado?: boolean;
  familiaFuente?: string;
  tamanoFuentePuntos?: number;
  color?: string;
  alineacionVertical?: "superscript" | "subscript";
}

export interface DataSource {
  fetchPlayerActivity(): Promise<PlayerActivity[]>;
  fetchPlayerLevels(): Promise<PlayerLevel[]>;
  fetchTournaments(): Promise<TournamentSummary[]>;
  fetchTournamentRounds(torneoId: string): Promise<TournamentRounds>;
}
