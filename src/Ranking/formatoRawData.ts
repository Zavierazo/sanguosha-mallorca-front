/**
 * El "Raw data" de la pantalla de Ranking: un texto que se lee a ojo y se
 * vuelve a cargar en la página.
 *
 * Existe porque quien apunta la partida no siempre es organizador, y no puede
 * insertar. Ese jugador copia este texto, lo manda al grupo de Telegram, y un
 * organizador lo pega en el campo de importación y le da al botón.
 *
 * De ahí las dos exigencias del formato, que tiran en direcciones opuestas:
 *
 *   - Legible por una persona en un mensaje de Telegram. Nadie va a leer JSON
 *     en el móvil, y si el texto no se entiende no se detectan los errores
 *     antes de meterlos en la base de datos.
 *   - Parseable sin ambigüedad, y tolerante con lo que Telegram y el
 *     copiar/pegar le hacen al texto: líneas de más, la URL que el compartir
 *     añade al final, sangrías que se pierden.
 *
 * La solución es una cabecera de `Campo: valor` y filas separadas por `|` con
 * relleno para que queden en columnas. El relleno es decorativo: el parseador
 * recorta cada campo. Y cualquier línea que no encaje en ningún patrón se
 * ignora, que es lo que permite pegar el mensaje de Telegram entero.
 *
 * El nivel y el "ranked" son de cada partida (`partidas.nivel` y
 * `partidas.is_ranked` lo son en la base de datos), así que van en la línea de
 * la partida y no en la cabecera:
 *
 *     Partida 2 · Nivel 7
 *     Partida 3 · Nivel 8 · no ranked
 *
 * "no ranked" sólo se escribe cuando toca: lo raro es lo que tiene que saltar a
 * la vista. Cada partida DEBE traer su nivel en la línea.
 *
 * El personaje, OPCIONAL, va como una columna más con el `excelID` de
 * characters.xlsm (`Personaje.excelId`):
 *
 *     Arcan  | Rey     | 5 | gana | #123
 *     Miquel | Leal    | 3 | #45
 *     AliG   | Rebelde | 0 | muere
 *
 * Sólo el número, sin nombre (decisión del cliente): es lo que identifica la
 * carta y no hay dos fuentes que puedan discrepar. A partir de la cuarta
 * columna, un trozo `#número` es el personaje y cualquier otro son marcas
 * (`gana`, `muere`), así que el orden y la ausencia de cualquiera de los dos dan
 * igual. Una fila sin carta no lleva esa columna: no apuntar el personaje es
 * lo normal.
 *
 * Nota: los nombres de jugador no pueden contener `,` ni `|`. La lista de
 * jugadores va separada por comas y las filas por barras. Ningún nombre de la
 * base de datos los tiene (son apodos), pero el selector permite teclear
 * cualquier cosa, así que `formatRawData` los rechaza en voz alta en lugar de
 * emitir un texto que no se puede volver a leer.
 */

/**
 * Versión del formato. Va escrita en la primera línea.
 *
 * Sólo se importa esta versión: un texto de otra no se interpreta a medias
 * con las reglas de hoy, el parseador se niega. Hace falta también hacia
 * atrás: un texto de una versión anterior puede encajar en la gramática de
 * hoy y cargarse sin lo que le falta (el v2 no llevaba personajes). Subirla
 * sólo cuando cambie la gramática de forma incompatible.
 */
export const RAW_DATA_VERSION = 3;

/** Una fila del texto: un jugador en una ronda. */
export interface RawDataFila {
  /** `partidas.num_partida`, empezando en 1. */
  numPartida: number;
  jugador: string;
  /** La abreviatura que guarda la base de datos: R, L, V o A. */
  rol: string;
  puntos: number;
  /** `puntuaciones.ganada`. */
  gana: boolean;
  /**
   * Si el jugador sobrevivió. No se guarda en la base de datos: sólo pinta el
   * nombre en rojo y siembra el formulario de la ronda. Se conserva en el texto
   * porque, si no, reabrir una ronda importada recalcularía los puntos como si
   * no hubiera muerto nadie.
   */
  vive: boolean;
  /**
   * `excelID` de characters.xlsm del personaje que llevaba, o null si no se
   * apuntó (lo normal en muchas partidas). Al leer, un id que no está en el
   * catálogo se convierte en null con un aviso.
   */
  excelIdPersonaje: number | null;
  /**
   * Sólo al formatear, y opcional: el nombre del personaje apuntado. Sirve para
   * denunciar una fila con personaje pero sin `excelIdPersonaje`, que en el
   * texto saldría sin carta. `parseRawData` no lo rellena.
   */
  nombrePersonaje?: string | null;
}

/** Lo que es de cada ronda y no de cada jugador: `partidas.nivel` e `is_ranked`. */
export interface RawDataRonda {
  numPartida: number;
  nivel: number;
  isRanked: boolean;
}

/** Todo lo que hace falta para reconstruir la pantalla y guardar la partida. */
export interface RawDataPartida {
  /** `YYYY-MM-DD`. */
  fecha: string;
  /** `torneo.scoring_system`: con qué reglamento se calcularon estos puntos. */
  scoringSystem: string;
  /** null es "torneo nuevo"; un número, la continuación de ese torneo. */
  torneoId: number | null;
  descripcion: string;
  /** En orden de asiento. Es el orden de las columnas de la tabla. */
  jugadores: string[];
  /**
   * Nivel y ranked de cada ronda que tiene filas, ordenadas por número. Al
   * formatear, una ronda sin entrada aquí sale con "Nivel ?", que el parseador
   * rechaza: mejor un texto que no se puede importar que uno que se inventa el
   * nivel.
   */
  rondas: RawDataRonda[];
  filas: RawDataFila[];
}

export interface OpcionesParseo {
  /**
   * Los `scoring_system` con que la pantalla sabe puntuar, el actual primero
   * (SISTEMAS_CON_REGLAS de ../RankingModal/sistemas.ts). Un texto con otro se
   * rechaza: no se podría seguir puntuando ese torneo. Uno que no es el actual
   * sólo vale con torneo, porque un torneo nuevo es siempre del actual (y
   * `crear_torneo` comprueba que el de la continuación sea el del torneo).
   */
  sistemasValidos: readonly string[];
  /** Las opciones del desplegable de nivel (NIVELES_PARTIDA de ./niveles.ts). */
  nivelesValidos: readonly number[];
  /**
   * Los `excelId` del catálogo cargado, o null si characters.xlsm no ha
   * cargado. Un personaje que no esté aquí se importa como "sin personaje" y se
   * avisa: no es un error, porque el personaje no afecta a los puntos.
   */
  excelIdsValidos: ReadonlySet<number> | null;
}

export type ResultadoParseo =
  | {
      ok: true;
      partida: RawDataPartida;
      avisos: string[];
      /**
       * Las filas cuyo `#excelID` se ha descartado porque la lista de
       * personajes no había cargado (`excelIdsValidos` null). 0 si no faltaba
       * la lista. ImportarRawData lo usa para esperar a la lista en vez de
       * cargar la partida sin esos personajes.
       */
      personajesSinCatalogo: number;
    }
  | { ok: false; errores: string[]; avisos: string[] };

/** Abreviatura de la base de datos -> etiqueta que se escribe en el texto. */
const ETIQUETA_ROL: Record<string, string> = {
  R: "Rey",
  L: "Leal",
  V: "Rebelde",
  A: "Espía",
};

/**
 * Todo lo que se acepta al leer un rol, ya normalizado (sin tildes, minúsculas).
 *
 * Se aceptan la abreviatura de la base de datos, la etiqueta en castellano y el
 * nombre en inglés del formulario de la ronda, porque las tres circulan por el
 * proyecto y quien reescriba una fila a mano usará la que tenga a mano.
 */
const ROL_POR_ETIQUETA: Record<string, string> = {
  r: "R",
  rey: "R",
  king: "R",
  l: "L",
  leal: "L",
  lealista: "L",
  loyalist: "L",
  v: "V",
  rebelde: "V",
  rebel: "V",
  a: "A",
  espia: "A",
  spy: "A",
};

const etiquetaRol = (rol: string): string => ETIQUETA_ROL[rol] ?? rol;

/** Minúsculas y sin diacríticos, para comparar "Espía" con "espia". */
const normalizar = (texto: string): string =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLocaleLowerCase();

/** `partidas.nivel` es numeric: 9.0 debe verse "9", pero existe el nivel 6.5. */
export const formatearNivel = (nivel: number): string => String(Number(nivel));

/**
 * "Partida 2 · Nivel 7", o "Partida 3 · Nivel 8 · no ranked".
 *
 * Es la misma etiqueta en el Raw Data, en el resumen de guardar y (copiada, no
 * importada) en el aviso de Telegram.
 */
export function etiquetaRonda(
  numPartida: number,
  datos: { nivel: number | null; isRanked: boolean | null } | null | undefined
): string {
  const nivel =
    datos?.nivel === null || datos?.nivel === undefined
      ? "?"
      : formatearNivel(datos.nivel);
  const ranked = datos?.isRanked === false ? " · no ranked" : "";
  return `Partida ${numPartida} · Nivel ${nivel}${ranked}`;
}

/**
 * El texto que se copia y se comparte.
 *
 * `partida.filas` tiene que venir de `emparejarFilas()` y `partida.rondas` de
 * `datosDePartidas()`: son exactamente lo que se enviaría a la base de datos,
 * así que lo que se lee en el texto y lo que se inserta no pueden discrepar.
 */
export function formatRawData(partida: RawDataPartida): string {
  const conflictivos = partida.jugadores.filter((nombre) =>
    /[,|]/.test(nombre)
  );

  const lineas: string[] = [
    `Sanguosha Mallorca · Puntuaciones (formato v${RAW_DATA_VERSION})`,
    `Fecha: ${partida.fecha}`,
    `Sistema: ${partida.scoringSystem}`,
    `Torneo: ${
      partida.torneoId === null
        ? "nuevo"
        : `${partida.torneoId} (continuación)`
    }`,
    `Descripción: ${partida.descripcion.trim() || "-"}`,
    `Jugadores: ${partida.jugadores.join(", ")}`,
  ];

  if (conflictivos.length > 0) {
    // No se calla: un texto con estos nombres no se puede volver a leer, y
    // descubrirlo al importar, con la partida ya jugada, es tarde.
    lineas.push(
      "",
      `!! Estos nombres llevan una coma o una barra y rompen el formato: ${conflictivos.join(
        " / "
      )}. Corrígelos en el selector antes de compartir.`
    );
  }

  // Un personaje apuntado sin carta identificable saldría en el texto como "sin
  // personaje". Pasa si la ronda se apuntó con un catálogo que ya no tiene esa
  // fila; GuardarPartida tampoco deja guardarlo. Se dice, como los nombres.
  const sinId = partida.filas.filter(
    (f) => f.excelIdPersonaje === null && Boolean(f.nombrePersonaje?.trim())
  );
  if (sinId.length > 0) {
    lineas.push(
      "",
      `!! Estos personajes no se encuentran en la lista y no van en el texto: ${sinId
        .map((f) => `${f.jugador} (partida ${f.numPartida}, ${f.nombrePersonaje})`)
        .join(" / ")}. Vuelve a elegirlos en la ronda antes de compartir.`
    );
  }

  if (partida.filas.length === 0) {
    lineas.push("", "(sin rondas nuevas que apuntar)");
    return lineas.join("\n");
  }

  // El relleno alinea las columnas. Es decorativo: al leer se recorta cada
  // campo, así que da igual si alguien reescribe la fila sin respetarlo.
  const ancho = (valores: string[]) =>
    valores.reduce((max, valor) => Math.max(max, valor.length), 0);
  const anchoJugador = ancho(partida.filas.map((fila) => fila.jugador));
  const anchoRol = ancho(partida.filas.map((fila) => etiquetaRol(fila.rol)));
  const anchoPuntos = ancho(partida.filas.map((fila) => String(fila.puntos)));

  const rondas = Array.from(
    new Set(partida.filas.map((fila) => fila.numPartida))
  ).sort((a, b) => a - b);
  const datosRonda = new Map(partida.rondas.map((r) => [r.numPartida, r]));

  for (const ronda of rondas) {
    lineas.push("", etiquetaRonda(ronda, datosRonda.get(ronda)));
    for (const fila of partida.filas.filter((f) => f.numPartida === ronda)) {
      const marcas = [fila.gana ? "gana" : null, fila.vive ? null : "muere"]
        .filter(Boolean)
        .join(", ");
      const columnas = [
        fila.jugador.padEnd(anchoJugador),
        etiquetaRol(fila.rol).padEnd(anchoRol),
        String(fila.puntos).padStart(anchoPuntos),
      ];
      if (marcas) columnas.push(marcas);
      if (fila.excelIdPersonaje !== null) columnas.push(`#${fila.excelIdPersonaje}`);
      lineas.push(`  ${columnas.join(" | ")}`);
    }
  }

  return lineas.join("\n");
}

/** `Campo: valor`, tolerando sangría, comillas de cita y negritas de Markdown. */
const CAMPO = /^[>*\s]*([A-Za-zÁÉÍÓÚáéíóúÑñ]+)\s*:\s*(.*?)[*\s]*$/;
/** `Partida N` y lo que siga en la línea (nivel, ranked). */
const RONDA = /^[>*\s]*partida\s+(\d+)(.*)$/i;
/**
 * El nivel dentro de la línea de la ronda. Admite `6.5` y `6,5`, y cualquier
 * separador delante (`·`, `-`, `,`). Si lo que sigue a "Nivel" no es un número
 * se captura igual, para poder decir qué no se ha entendido.
 */
const NIVEL_EN_RONDA = /nivel\s*:?\s*(\d+(?:[.,]\d+)?|[^\s·|,]+)/i;
/** La marca "no ranked" en la línea de la partida. Sin ella, la partida es ranked. */
const NO_RANKED = /\bno[\s-]*ranked\b/i;
const VERSION = /formato\s*v(\d+)/i;
/** El personaje de una fila: `#` y el `excelID` de characters.xlsm. */
const PERSONAJE = /^#\s*(\d+)$/;

/**
 * Los campos de la cabecera, ya normalizados.
 *
 * La lista es cerrada a propósito: una línea se trata como cabecera sólo si su
 * nombre está aquí. Si se aceptara cualquier `algo: valor`, una descripción con
 * una barra ("Descripción: liga | jornada 3") competiría con el patrón de fila,
 * y al revés, un comentario suelto de Telegram con dos puntos se colaría como
 * campo.
 *
 * El nivel y el ranked NO van aquí: son de cada partida y viajan en su línea
 * ("Partida N · Nivel X [· no ranked]").
 */
const CAMPOS_CABECERA = new Set([
  "fecha",
  "sistema",
  "torneo",
  "descripcion",
  "jugadores",
]);

/** Lo que trae la línea de una partida, sin validar todavía. */
interface LineaRonda {
  nivelTexto: string | null;
  /** false si lleva "no ranked"; si no, null (= ranked). */
  isRanked: boolean | null;
}

/**
 * Lee un Raw Data pegado y lo convierte en algo que se puede cargar y guardar.
 *
 * Devuelve errores en lugar de lanzar: al importar interesan TODOS los fallos a
 * la vez, no el primero. Los avisos no impiden cargar, sólo señalan algo raro
 * que la persona tiene que confirmar mirando la mesa.
 *
 * Ninguna línea desconocida es un error. Un mensaje reenviado por Telegram
 * llega con la URL de la web al final, con líneas de cita, y a veces con un
 * comentario de quien lo manda; nada de eso debería impedir la importación.
 */
export function parseRawData(
  texto: string,
  opciones: OpcionesParseo
): ResultadoParseo {
  const errores: string[] = [];
  const avisos: string[] = [];

  const lineas = texto.split(/\r?\n/);

  const campos = new Map<string, string>();
  const lineasRonda = new Map<number, LineaRonda>();
  const filas: RawDataFila[] = [];
  let version: number | null = null;
  let rondaActual: number | null = null;
  let filasSinRonda = 0;

  for (const linea of lineas) {
    if (version === null) {
      const marca = VERSION.exec(linea);
      if (marca) version = Number(marca[1]);
    }

    const ronda = RONDA.exec(linea);
    if (ronda) {
      rondaActual = Number(ronda[1]);
      // Como con la cabecera, se queda la primera aparición: en un mensaje
      // citado la ronda sale dos veces y la de arriba es la del original.
      if (!lineasRonda.has(rondaActual)) {
        const resto = ronda[2] ?? "";
        const nivel = NIVEL_EN_RONDA.exec(resto);
        lineasRonda.set(rondaActual, {
          nivelTexto: nivel ? nivel[1] : null,
          // Sólo "no ranked" baja a false; cualquier otra cosa es ranked.
          isRanked: NO_RANKED.test(resto) ? false : null,
        });
      }
      continue;
    }

    // La cabecera se prueba primero, y sólo con los nombres conocidos, para que
    // una descripción con una barra no se confunda con una fila.
    const campo = CAMPO.exec(linea);
    if (campo && CAMPOS_CABECERA.has(normalizar(campo[1]))) {
      const clave = normalizar(campo[1]);
      // Se queda el primer valor de cada campo: si el mensaje viene citado, la
      // cabecera aparece dos veces y la de arriba es la del texto original.
      if (!campos.has(clave)) campos.set(clave, campo[2].trim());
      continue;
    }

    if (linea.includes("|")) {
      const partes = linea
        .replace(/^[>\s]*/, "")
        .split("|")
        .map((parte) => parte.trim());
      if (partes.length < 3) continue;

      const [jugador, etiqueta, puntosTexto, ...resto] = partes;
      const rol = ROL_POR_ETIQUETA[normalizar(etiqueta)];

      // A partir de la cuarta columna: `#número` es el personaje, lo demás son
      // marcas. Así da igual el orden y que falte cualquiera de los dos.
      let excelIdPersonaje: number | null = null;
      const trozosMarcas: string[] = [];
      for (const trozo of resto) {
        const id = PERSONAJE.exec(trozo);
        if (id) {
          excelIdPersonaje = Number(id[1]);
        } else if (trozo.startsWith("#")) {
          avisos.push(
            `No se entiende el personaje "${trozo}" de ${jugador || "una fila"}: se esperaba "#" y el número de la lista. Se importa sin personaje.`
          );
        } else {
          trozosMarcas.push(trozo);
        }
      }
      const marcas = trozosMarcas.join(", ");
      const puntos = Number(puntosTexto);

      if (!jugador || rol === undefined || !/^-?\d+$/.test(puntosTexto)) {
        // Una fila de una tabla de Markdown ("---|---") cae aquí, y también una
        // fila escrita a mano con una errata. Se avisa sólo en el segundo caso,
        // que es el que tiene un nombre reconocible delante.
        if (jugador && !/^[-\s:]*$/.test(jugador)) {
          avisos.push(`No se ha entendido la fila: "${linea.trim()}"`);
        }
        continue;
      }

      if (rondaActual === null) {
        filasSinRonda += 1;
        continue;
      }

      const normalizadas = normalizar(marcas);
      filas.push({
        numPartida: rondaActual,
        jugador,
        rol,
        puntos,
        gana: /gan|win/.test(normalizadas),
        vive: !/muer|dead/.test(normalizadas),
        excelIdPersonaje,
      });
    }
  }

  // Un mensaje reenviado con cita lleva el bloque entero dos veces. Las filas
  // idénticas se descartan sin decir nada; las que repiten jugador y ronda con
  // valores distintos sí son un conflicto, y se denuncian más abajo.
  const vistas = new Set<string>();
  const filasUnicas = filas.filter((fila) => {
    const huella = JSON.stringify(fila);
    if (vistas.has(huella)) return false;
    vistas.add(huella);
    return true;
  });
  filas.length = 0;
  filas.push(...filasUnicas);

  // El personaje es opcional y no afecta a los puntos: uno que no se puede
  // identificar no impide importar, la fila entra sin carta y se avisa. Se
  // mira después de quitar los duplicados para no avisar dos veces.
  const conPersonaje = filas.filter((f) => f.excelIdPersonaje !== null);
  let personajesSinCatalogo = 0;
  if (conPersonaje.length > 0 && opciones.excelIdsValidos === null) {
    personajesSinCatalogo = conPersonaje.length;
    avisos.push(
      `La lista de personajes no ha cargado: se importa sin los ${conPersonaje.length} personaje(s) que trae el texto. Cuando cargue la lista, vuelve a cargar el texto para tenerlos.`
    );
    for (const f of conPersonaje) f.excelIdPersonaje = null;
  } else if (opciones.excelIdsValidos !== null) {
    for (const f of conPersonaje) {
      if (opciones.excelIdsValidos.has(f.excelIdPersonaje as number)) continue;
      avisos.push(
        `El personaje #${f.excelIdPersonaje} de ${f.jugador} (partida ${f.numPartida}) no está en la lista de personajes: se importa sin personaje.`
      );
      f.excelIdPersonaje = null;
    }
  }

  // Otra versión, más vieja o más nueva: ver RAW_DATA_VERSION.
  if (version !== null && version !== RAW_DATA_VERSION) {
    return {
      ok: false,
      avisos: [],
      errores: [
        `Este texto es del formato v${version} y esta página lee el v${RAW_DATA_VERSION}: no lo ha copiado la misma versión de la web. Recarga esta página y, si sigue saliendo esto, pide que lo vuelvan a copiar.`,
      ],
    };
  }
  if (version === null) {
    avisos.push(
      "El texto no lleva la línea de formato. Se intenta leer igual, pero comprueba los datos cargados."
    );
  }

  if (filasSinRonda > 0) {
    errores.push(
      `Hay ${filasSinRonda} fila(s) antes de la primera línea "Partida N": no se sabe a qué partida pertenecen.`
    );
  }

  // ----------------------------------------------------------------- cabecera
  const sistemaActual = opciones.sistemasValidos[0];
  const sistemaTexto = campos.get("sistema");
  let sistema = sistemaActual;
  if (sistemaTexto === undefined) {
    avisos.push(
      `El texto no dice con qué sistema de puntuación se calculó. Se dará por hecho que es ${sistemaActual}.`
    );
  } else if (!opciones.sistemasValidos.includes(sistemaTexto)) {
    errores.push(
      `Los puntos se calcularon con el sistema ${sistemaTexto}, y esta pantalla no sabe puntuar con él. No se pueden guardar aquí.`
    );
  } else {
    sistema = sistemaTexto;
  }

  const fecha = campos.get("fecha") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    errores.push(
      fecha
        ? `La fecha "${fecha}" no tiene el formato AAAA-MM-DD.`
        : "Falta la fecha."
    );
  }

  const descripcionCruda = campos.get("descripcion") ?? "";
  const descripcion = descripcionCruda === "-" ? "" : descripcionCruda;

  const torneoTexto = campos.get("torneo") ?? "";
  let torneoId: number | null = null;
  if (torneoTexto && !/nuevo/i.test(torneoTexto)) {
    const numero = /(\d+)/.exec(torneoTexto);
    if (numero) {
      torneoId = Number(numero[1]);
    } else {
      errores.push(
        `No se entiende "Torneo: ${torneoTexto}": se esperaba "nuevo" o el número del torneo.`
      );
    }
  }
  // Otro sistema sólo en una continuación: un torneo nuevo es del actual.
  if (sistema !== sistemaActual && torneoId === null) {
    errores.push(
      `Los puntos son del sistema ${sistema} y el texto no dice de qué torneo son: un torneo nuevo es siempre del sistema ${sistemaActual}. Si es la continuación de un torneo, falta su número en la línea "Torneo".`
    );
  }

  // ---------------------------------------------------------------- jugadores
  // La lista de la cabecera es la que manda: es el orden de asiento, y de él
  // depende que continuar el torneo más adelante reordene bien la mesa. Si no
  // está, se deduce del orden de aparición en la primera ronda, que es el mismo
  // orden con el que se escribieron las filas.
  const listados = (campos.get("jugadores") ?? "")
    .split(",")
    .map((nombre) => nombre.trim())
    .filter((nombre) => nombre.length > 0);

  let jugadores = listados;
  if (jugadores.length === 0) {
    if (filas.length > 0) {
      const primera = Math.min(...filas.map((fila) => fila.numPartida));
      jugadores = Array.from(
        new Set(
          filas
            .filter((fila) => fila.numPartida === primera)
            .map((fila) => fila.jugador)
        )
      );
      avisos.push(
        `No hay línea "Jugadores": se ha tomado el orden en que aparecen en la partida ${primera}.`
      );
    }
  }

  if (jugadores.length === 0) {
    errores.push("No se ha encontrado ningún jugador.");
  } else if (jugadores.length < 5 || jugadores.length > 10) {
    errores.push(
      `Hay ${jugadores.length} jugadores y la pantalla admite entre 5 y 10.`
    );
  }

  const duplicados = jugadores.filter(
    (nombre, indice) => jugadores.indexOf(nombre) !== indice
  );
  if (duplicados.length > 0) {
    errores.push(
      `Estos jugadores aparecen dos veces en la mesa: ${Array.from(
        new Set(duplicados)
      ).join(", ")}.`
    );
  }

  // ------------------------------------------------------------------- rondas
  if (filas.length === 0) {
    errores.push(
      'No se ha encontrado ninguna fila de puntuaciones. Cada partida va tras una línea "Partida N", con filas "Jugador | Rol | Puntos".'
    );
  }

  const desconocidos = Array.from(
    new Set(
      filas
        .map((fila) => fila.jugador)
        .filter((nombre) => !jugadores.includes(nombre))
    )
  );
  if (desconocidos.length > 0) {
    errores.push(
      `Estas filas son de jugadores que no están en la mesa: ${desconocidos.join(
        ", "
      )}.`
    );
  }

  const rondas = Array.from(
    new Set(filas.map((fila) => fila.numPartida))
  ).sort((a, b) => a - b);

  // El número de partida es el índice de la ronda en la tabla de la pantalla
  // (rawDataPantalla.ts): tiene que estar entre 1 y el número de jugadores.
  for (const ronda of rondas) {
    if (ronda < 1 || (jugadores.length > 0 && ronda > jugadores.length)) {
      errores.push(
        `No existe la partida ${ronda}: con ${jugadores.length} jugadores van de la 1 a la ${jugadores.length}.`
      );
    }
  }

  // Nivel y ranked salen de la línea de cada partida ("Partida N · Nivel X [·
  // no ranked]"). Un nivel que no está en el desplegable no se corrige en
  // silencio: multiplica la experiencia de toda la mesa. Sin marca "no ranked",
  // la partida cuenta como ranked.
  const datosRondas: RawDataRonda[] = [];
  for (const ronda of rondas) {
    const propia = lineasRonda.get(ronda);
    const nivelTexto = propia?.nivelTexto ?? null;
    const nivel = nivelTexto === null ? NaN : Number(nivelTexto.replace(",", "."));

    if (nivelTexto === null) {
      errores.push(
        `Falta el nivel de la partida ${ronda}: se esperaba "Partida ${ronda} · Nivel N".`
      );
    } else if (!Number.isFinite(nivel)) {
      errores.push(
        `El nivel de la partida ${ronda} ("${nivelTexto}") no es un número.`
      );
    } else if (!opciones.nivelesValidos.includes(nivel)) {
      errores.push(
        `El nivel ${nivel} de la partida ${ronda} no es válido. Valores admitidos: ${opciones.nivelesValidos.join(", ")}.`
      );
    }

    datosRondas.push({ numPartida: ronda, nivel, isRanked: propia?.isRanked !== false });
  }

  for (const ronda of rondas) {
    const deLaRonda = filas.filter((fila) => fila.numPartida === ronda);

    const repetidos = deLaRonda
      .map((fila) => fila.jugador)
      .filter((nombre, indice, todos) => todos.indexOf(nombre) !== indice);
    if (repetidos.length > 0) {
      errores.push(
        `En la partida ${ronda} hay filas repetidas de: ${Array.from(
          new Set(repetidos)
        ).join(", ")}.`
      );
    }

    // Los tres avisos siguientes son cosas que la base de datos rechazaría (el
    // trigger valida la distribución de roles) o que delatan una fila perdida al
    // copiar. Se avisa y se deja continuar: quien importa tiene la mesa delante.
    if (jugadores.length > 0 && deLaRonda.length !== jugadores.length) {
      avisos.push(
        `La partida ${ronda} tiene ${deLaRonda.length} filas y hay ${jugadores.length} jugadores.`
      );
    }
    const reyes = deLaRonda.filter((fila) => fila.rol === "R").length;
    if (reyes !== 1) {
      avisos.push(`La partida ${ronda} tiene ${reyes} reyes; debería tener uno.`);
    }
    if (!deLaRonda.some((fila) => fila.gana)) {
      avisos.push(`En la partida ${ronda} no gana nadie.`);
    }
  }

  // Aviso y no error: se puede cargar para revisarlo en la pantalla.
  // crear_torneo rechaza una partida sin la anterior (BD/migration/pg/31).
  if (rondas.length > 0 && rondas[0] !== 1 && torneoId === null) {
    avisos.push(
      `Las rondas empiezan en la ${rondas[0]} y el torneo es nuevo: la base de datos no lo aceptará al guardar, porque falta la partida 1. Si es la continuación de un torneo, falta su número en la línea "Torneo": pide que vuelvan a copiar el Raw Data después de pulsar 🏆 Continue Tournament.`
    );
  }

  // Un nivel de cabecera mal puesto saldría una vez por ronda.
  const erroresUnicos = Array.from(new Set(errores));
  // Y un aviso de fila, dos veces si el mensaje llega citado.
  const avisosUnicos = Array.from(new Set(avisos));
  if (erroresUnicos.length > 0) {
    return { ok: false, errores: erroresUnicos, avisos: avisosUnicos };
  }

  return {
    ok: true,
    avisos: avisosUnicos,
    personajesSinCatalogo,
    partida: {
      fecha,
      scoringSystem: sistema,
      torneoId,
      descripcion,
      jugadores,
      rondas: datosRondas,
      filas,
    },
  };
}
