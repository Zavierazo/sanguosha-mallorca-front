import { describe, expect, it } from "vitest";
import {
  formatRawData,
  parseRawData,
  RAW_DATA_VERSION,
  type OpcionesParseo,
  type RawDataFila,
  type RawDataPartida,
} from "./formatoRawData";
import { NIVELES_PARTIDA } from "./niveles";
import { SISTEMA_ACTUAL, SISTEMAS_CON_REGLAS } from "../RankingModal/sistemas";

/**
 * Tests del texto de Raw Data.
 *
 * Este formato es el camino por el que una partida apuntada por alguien que no
 * es organizador llega a la base de datos: se copia, se manda por Telegram, y un
 * organizador lo pega y lo guarda. Si el parseo falla en silencio, o interpreta
 * mal una fila, lo que se guarda no es lo que se jugó.
 *
 * Los casos no son inventados: cada uno corresponde a una regla que está
 * documentada en `formatoRawData.ts`, y sobre todo a las cosas que el texto
 * sufre de camino (líneas de cita, la URL que añade el compartir, el mensaje
 * duplicado al reenviarlo citado).
 */

const OPCIONES: OpcionesParseo = {
  sistemasValidos: SISTEMAS_CON_REGLAS,
  nivelesValidos: NIVELES_PARTIDA,
  // Los excelID que existen en el "catálogo" de estos tests.
  excelIdsValidos: new Set([101, 202, 303]),
};

const JUGADORES = ["Arcan", "Miquel", "AliG", "Zatara", "Han Jin"];

const fila = (parcial: Partial<RawDataFila> = {}): RawDataFila => ({
  numPartida: 1,
  jugador: "Arcan",
  rol: "V",
  puntos: 0,
  gana: false,
  vive: true,
  excelIdPersonaje: null,
  ...parcial,
});

/** Una mesa de 5 con una ronda completa y distribución de roles válida. */
const partidaBase = (parcial: Partial<RawDataPartida> = {}): RawDataPartida => ({
  fecha: "2026-09-01",
  scoringSystem: SISTEMA_ACTUAL,
  torneoId: null,
  descripcion: "",
  jugadores: JUGADORES,
  rondas: [{ numPartida: 1, nivel: 5, isRanked: true }],
  filas: [
    fila({ jugador: "Arcan", rol: "R", puntos: 5, gana: true }),
    fila({ jugador: "Miquel", rol: "L", puntos: 3, gana: true }),
    fila({ jugador: "AliG", rol: "V", puntos: 0, vive: false }),
    fila({ jugador: "Zatara", rol: "V", puntos: 0, vive: false }),
    fila({ jugador: "Han Jin", rol: "A", puntos: 1 }),
  ],
  ...parcial,
});

/** Atajo: formatear y volver a leer. Es la garantía que de verdad importa. */
const ciclo = (partida: RawDataPartida) =>
  parseRawData(formatRawData(partida), OPCIONES);

/**
 * Construye un texto a mano, con la cabecera válida y el cuerpo que se le pase.
 *
 * Para los casos con filas mal escritas no sirve retocar la salida de
 * `formatRawData` con `.replace`: los nombres de los jugadores aparecen también
 * en la línea `Jugadores:`, y el reemplazo acaba tocando la cabecera en lugar de
 * la fila. Además el relleno de las columnas depende del nombre más largo de la
 * mesa, así que el texto exacto de una fila no es predecible.
 *
 * El nivel y el ranked NO van en la cabecera: son de cada partida y viajan en
 * su línea ("Partida N · Nivel X"). El cuerpo que se pase debe incluir esa
 * línea con su nivel.
 */
const CABECERA = [
  `Sanguosha Mallorca · Puntuaciones (formato v${RAW_DATA_VERSION})`,
  "Fecha: 2026-09-01",
  `Sistema: ${SISTEMA_ACTUAL}`,
  "Torneo: nuevo",
  "Descripción: -",
  `Jugadores: ${JUGADORES.join(", ")}`,
];
const conCuerpo = (cuerpo: string[]): string =>
  [...CABECERA, "", ...cuerpo].join("\n");

/** La línea de la partida 1 con su nivel, y las cinco filas completas. */
const PARTIDA_1 = "Partida 1 · Nivel 5";
const PARTIDA_1_COMPLETA = [
  "  Arcan | Rey | 5 | gana",
  "  Miquel | Leal | 3 | gana",
  "  AliG | Rebelde | 0 | muere",
  "  Zatara | Rebelde | 0 | muere",
  "  Han Jin | Espía | 1",
];

describe("ciclo completo: formatear y volver a leer", () => {
  it("devuelve exactamente los mismos datos", () => {
    const partida = partidaBase();
    const resultado = ciclo(partida);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida).toEqual(partida);
  });

  it("conserva la continuación de un torneo y sus números de ronda", () => {
    const partida = partidaBase({
      torneoId: 1009,
      rondas: [{ numPartida: 3, nivel: 5, isRanked: true }],
      filas: [
        fila({ numPartida: 3, jugador: "Arcan", rol: "R", puntos: 5, gana: true }),
        fila({ numPartida: 3, jugador: "Miquel", rol: "L", puntos: 3, gana: true }),
        fila({ numPartida: 3, jugador: "AliG", rol: "V", puntos: 0 }),
        fila({ numPartida: 3, jugador: "Zatara", rol: "V", puntos: 0 }),
        fila({ numPartida: 3, jugador: "Han Jin", rol: "A", puntos: 1 }),
      ],
    });

    const resultado = ciclo(partida);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.torneoId).toBe(1009);
    expect(resultado.partida.filas.map((f) => f.numPartida)).toEqual([
      3, 3, 3, 3, 3,
    ]);
  });

  it("conserva quién murió, que no se guarda en la base de datos", () => {
    // `vive` sólo sirve para sembrar el formulario y pintar el nombre en rojo.
    // Si se perdiera, reabrir una ronda importada recalcularía los puntos como
    // si no hubiera muerto nadie.
    const resultado = ciclo(partidaBase());

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.filas.map((f) => f.vive)).toEqual([
      true,
      true,
      false,
      false,
      true,
    ]);
  });

  it("conserva una ronda no ranked", () => {
    const resultado = ciclo(
      partidaBase({ rondas: [{ numPartida: 1, nivel: 5, isRanked: false }] })
    );

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.rondas).toEqual([
      { numPartida: 1, nivel: 5, isRanked: false },
    ]);
  });

  it("conserva nivel y ranked distintos en cada ronda", () => {
    // Por qué van en la línea de la ronda: alguien sube de nivel a mitad del
    // torneo, o una ronda se juega sin que cuente. Cada partida guarda lo suyo.
    const ronda2 = partidaBase().filas.map((f) => ({ ...f, numPartida: 2 }));
    const partida = partidaBase({
      rondas: [
        { numPartida: 1, nivel: 7, isRanked: true },
        { numPartida: 2, nivel: 8, isRanked: false },
      ],
      filas: [...partidaBase().filas, ...ronda2],
    });

    const resultado = ciclo(partida);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida).toEqual(partida);
    expect(resultado.avisos).toEqual([]);
  });

  it("conserva una descripción que contiene una barra", () => {
    // El peligro: la barra es el separador de las filas. La cabecera se prueba
    // antes y con una lista cerrada de campos justo para que esto no se lea
    // como una fila de puntuaciones.
    const partida = partidaBase({ descripcion: "liga | jornada 3" });
    const resultado = ciclo(partida);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.descripcion).toBe("liga | jornada 3");
    expect(resultado.partida.filas).toHaveLength(5);
  });

  it("trata la descripción vacía y el guion como lo mismo", () => {
    // formatRawData escribe "-" cuando no hay descripción, así que al leerlo
    // tiene que volver a ser cadena vacía y no un guion literal.
    expect(formatRawData(partidaBase())).toContain("Descripción: -");

    const resultado = ciclo(partidaBase({ descripcion: "   " }));
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.descripcion).toBe("");
  });

  it("conserva el nivel 6.5, que existe en los datos reales", () => {
    const resultado = ciclo(
      partidaBase({ rondas: [{ numPartida: 1, nivel: 6.5, isRanked: true }] })
    );

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.rondas[0].nivel).toBe(6.5);
  });
});

describe("el personaje, opcional, como #excelID", () => {
  /** La partida base con carta en Arcan (con marca) y en Han Jin (sin marcas). */
  const conCartas = () =>
    partidaBase({
      filas: partidaBase().filas.map((f) =>
        f.jugador === "Arcan"
          ? { ...f, excelIdPersonaje: 101 }
          : f.jugador === "Han Jin"
          ? { ...f, excelIdPersonaje: 202 }
          : f
      ),
    });

  it("vuelve con los mismos personajes, mezclados con filas sin carta", () => {
    const partida = conCartas();
    const resultado = ciclo(partida);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida).toEqual(partida);
    expect(resultado.avisos).toEqual([]);
  });

  it("escribe #id detrás de las marcas, o solo si no hay marcas", () => {
    const lineas = formatRawData(conCartas()).split("\n");

    // El relleno de las columnas depende del nombre más largo: se busca por patrón.
    expect(lineas.find((l) => /^\s*Arcan\s*\|/.test(l))).toMatch(/\| gana \| #101$/);
    expect(lineas.find((l) => /^\s*Han Jin\s*\|/.test(l))).toMatch(/\| 1 \| #202$/);
  });

  it("sin ningún personaje, las filas son las mismas que sin la columna", () => {
    // No apuntar el personaje es lo normal: ni columna vacía ni `| |` de más.
    const cuerpo = formatRawData(partidaBase()).split("\n").filter((l) => l.includes("|"));

    expect(cuerpo.some((l) => l.includes("#"))).toBe(false);
    expect(cuerpo.every((l) => !/\|\s*$/.test(l) && !/\|\s*\|/.test(l))).toBe(true);
  });

  it("un texto sin personajes se importa sin avisos de personaje", () => {
    const resultado = parseRawData(
      conCuerpo([PARTIDA_1, ...PARTIDA_1_COMPLETA]),
      OPCIONES
    );

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.avisos).toEqual([]);
    expect(resultado.partida.filas.every((f) => f.excelIdPersonaje === null)).toBe(true);
  });

  it("lee el #id en cualquier columna a partir de la cuarta", () => {
    const resultado = parseRawData(
      conCuerpo([
        PARTIDA_1,
        "  Arcan | Rey | 5 | #101 | gana",
        "  Miquel | Leal | 3 | gana | # 303",
        "  AliG | Rebelde | 0 | muere",
        "  Zatara | Rebelde | 0 | muere",
        "  Han Jin | Espía | 1 | #202",
      ]),
      OPCIONES
    );

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.filas.map((f) => f.excelIdPersonaje)).toEqual([
      101, 303, null, null, 202,
    ]);
    // Y el personaje no se come las marcas.
    expect(resultado.partida.filas.map((f) => f.gana)).toEqual([
      true, true, false, false, false,
    ]);
    expect(resultado.partida.filas.map((f) => f.vive)).toEqual([
      true, true, false, false, true,
    ]);
  });

  it("un id que no está en la lista entra sin personaje y avisa", () => {
    const partida = conCartas();
    partida.filas[0].excelIdPersonaje = 999;

    const resultado = ciclo(partida);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.filas[0].excelIdPersonaje).toBeNull();
    expect(resultado.partida.filas[4].excelIdPersonaje).toBe(202);
    expect(resultado.avisos).toHaveLength(1);
    expect(resultado.avisos[0]).toContain("#999");
    expect(resultado.avisos[0]).toContain("Arcan");
  });

  it("con la lista sin cargar, importa sin personajes y avisa una vez", () => {
    const resultado = parseRawData(formatRawData(conCartas()), {
      ...OPCIONES,
      excelIdsValidos: null,
    });

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.filas.every((f) => f.excelIdPersonaje === null)).toBe(true);
    expect(resultado.avisos).toHaveLength(1);
    expect(resultado.avisos[0]).toContain("no ha cargado");
  });

  /*
   * ImportarRawData espera a la lista de personajes cuando este número es > 0,
   * en vez de cargar la partida sin ellos. Si dejara de contarlos (o contara
   * también los que no están en el catálogo), se volverían a perder en
   * silencio al pegar antes de que cargue la lista, o se esperaría sin motivo.
   */
  it("cuenta los personajes descartados por no tener la lista, y sólo esos", () => {
    const conLista = parseRawData(formatRawData(conCartas()), OPCIONES);
    const sinLista = parseRawData(formatRawData(conCartas()), {
      ...OPCIONES,
      excelIdsValidos: null,
    });
    const desconocido = parseRawData(formatRawData(conCartas()), {
      ...OPCIONES,
      excelIdsValidos: new Set([303]),
    });

    expect(sinLista.ok && conLista.ok && desconocido.ok).toBe(true);
    if (!sinLista.ok || !conLista.ok || !desconocido.ok) return;
    const conCarta = conCartas().filas.filter((f) => f.excelIdPersonaje !== null).length;
    expect(conCarta).toBeGreaterThan(0);
    expect(sinLista.personajesSinCatalogo).toBe(conCarta);
    expect(conLista.personajesSinCatalogo).toBe(0);
    expect(desconocido.personajesSinCatalogo).toBe(0);
  });

  it("con la lista sin cargar y sin personajes en el texto, no avisa", () => {
    const resultado = ciclo(partidaBase());
    const sinLista = parseRawData(formatRawData(partidaBase()), {
      ...OPCIONES,
      excelIdsValidos: null,
    });

    expect(resultado.avisos).toEqual([]);
    expect(sinLista.avisos).toEqual([]);
  });

  it("un #algo mal escrito no es personaje ni marca, y avisa", () => {
    const resultado = parseRawData(
      conCuerpo([
        PARTIDA_1,
        "  Arcan | Rey | 5 | gana | #abc",
        ...PARTIDA_1_COMPLETA.slice(1),
      ]),
      OPCIONES
    );

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.filas[0].excelIdPersonaje).toBeNull();
    expect(resultado.partida.filas[0].gana).toBe(true);
    expect(resultado.avisos.some((a) => a.includes('"#abc"'))).toBe(true);
  });

  it("no repite avisos de personaje cuando el mensaje llega citado", () => {
    const partida = conCartas();
    partida.filas[0].excelIdPersonaje = 999;
    const original = formatRawData(partida);
    const citado = original.split("\n").map((l) => `> ${l}`).join("\n");

    const resultado = parseRawData(`${original}\n${citado}`, OPCIONES);

    expect(resultado.avisos).toHaveLength(1);
  });

  it("denuncia un personaje apuntado que no tiene carta", () => {
    const partida = partidaBase();
    partida.filas[1] = { ...partida.filas[1], nombrePersonaje: "Zhou Yu" };

    const texto = formatRawData(partida);

    expect(texto).toContain("!! Estos personajes no se encuentran");
    expect(texto).toContain("Miquel (partida 1, Zhou Yu)");
    // Y la línea de aviso no se lee como nada al importar.
    const resultado = parseRawData(texto, OPCIONES);
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.filas).toHaveLength(5);
  });

});

describe("nivel y ranked en la línea de la ronda", () => {
  it("escribe 'no ranked' sólo cuando toca, y nada en la cabecera", () => {
    const ronda2 = partidaBase().filas.map((f) => ({ ...f, numPartida: 2 }));
    const texto = formatRawData(
      partidaBase({
        rondas: [
          { numPartida: 1, nivel: 7, isRanked: true },
          { numPartida: 2, nivel: 8, isRanked: false },
        ],
        filas: [...partidaBase().filas, ...ronda2],
      })
    );
    const lineas = texto.split("\n");

    expect(lineas).toContain("Partida 1 · Nivel 7");
    expect(lineas).toContain("Partida 2 · Nivel 8 · no ranked");
    expect(lineas.some((l) => l.startsWith("Nivel:"))).toBe(false);
    expect(lineas.some((l) => l.startsWith("Ranked:"))).toBe(false);
  });

  it("una ronda sin datos sale con 'Nivel ?', que no se puede importar", () => {
    // Mejor un texto que se niega a cargar que uno que se inventa el nivel.
    const texto = formatRawData(partidaBase({ rondas: [] }));
    expect(texto).toContain("Partida 1 · Nivel ?");

    const resultado = parseRawData(texto, OPCIONES);
    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(resultado.errores.join(" ")).toContain("partida 1");
  });

  it("rechaza una partida cuya línea no trae el nivel", () => {
    const texto = [
      `Sanguosha Mallorca · Puntuaciones (formato v${RAW_DATA_VERSION})`,
      "Fecha: 2026-09-01",
      `Sistema: ${SISTEMA_ACTUAL}`,
      "Torneo: nuevo",
      `Jugadores: ${JUGADORES.join(", ")}`,
      "",
      "Partida 1",
      ...PARTIDA_1_COMPLETA,
    ].join("\n");

    const resultado = parseRawData(texto, OPCIONES);

    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(resultado.errores.join(" ")).toContain("Falta el nivel de la partida 1");
  });

  it("acepta coma decimal y otros separadores escritos a mano", () => {
    const texto = formatRawData(partidaBase()).replace(
      "Partida 1 · Nivel 5",
      "Partida 1, nivel 6,5 - No Ranked"
    );

    const resultado = parseRawData(texto, OPCIONES);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.rondas).toEqual([
      { numPartida: 1, nivel: 6.5, isRanked: false },
    ]);
  });

  it("sin marca 'no ranked' la partida es ranked, sin avisar", () => {
    const resultado = parseRawData(
      conCuerpo([PARTIDA_1, ...PARTIDA_1_COMPLETA]),
      OPCIONES
    );

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.rondas[0].isRanked).toBe(true);
    expect(resultado.avisos.some((a) => a.includes('"ranked"'))).toBe(false);
  });
});

describe("lo que el texto sufre de camino por Telegram", () => {
  it("ignora la URL que añade el compartir", () => {
    const texto = `${formatRawData(
      partidaBase()
    )}\nhttps://sanguosha-mallorca.pages.dev/ranking`;

    const resultado = parseRawData(texto, OPCIONES);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.filas).toHaveLength(5);
  });

  it("ignora comentarios sueltos, aunque lleven dos puntos", () => {
    const texto = `${formatRawData(partidaBase())}\nNota: jugamos en casa de Miquel`;

    const resultado = parseRawData(texto, OPCIONES);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.descripcion).toBe("");
  });

  it("lee un mensaje reenviado con las líneas citadas", () => {
    const texto = formatRawData(partidaBase())
      .split("\n")
      .map((linea) => `> ${linea}`)
      .join("\n");

    const resultado = parseRawData(texto, OPCIONES);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.jugadores).toEqual(JUGADORES);
    expect(resultado.partida.filas).toHaveLength(5);
  });

  it("no duplica las filas cuando el bloque aparece dos veces", () => {
    // Reenviar citando deja el texto original y la cita, uno detrás del otro.
    const original = formatRawData(partidaBase());
    const citado = original
      .split("\n")
      .map((linea) => `> ${linea}`)
      .join("\n");

    const resultado = parseRawData(`${original}\n${citado}`, OPCIONES);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.filas).toHaveLength(5);
  });

  it("ignora en silencio la línea separadora de una tabla de Markdown", () => {
    const texto = formatRawData(partidaBase()).replace(
      "Partida 1 · Nivel 5",
      "Partida 1 · Nivel 5\n---|---|---"
    );

    const resultado = parseRawData(texto, OPCIONES);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.filas).toHaveLength(5);
    expect(resultado.avisos).toEqual([]);
  });

  it("avisa de una fila que no entiende, si lleva un nombre delante", () => {
    const texto = conCuerpo([
      PARTIDA_1,
      "  Arcan | Rey | 5 | gana",
      "  Han Jin | Espía | tres",
    ]);

    const resultado = parseRawData(texto, OPCIONES);

    expect(
      resultado.avisos.some((aviso) => aviso.includes("No se ha entendido la fila"))
    ).toBe(true);
  });

  it("acepta las tres grafías del rol que circulan por el proyecto", () => {
    const texto = [
      ...CABECERA,
      "",
      PARTIDA_1,
      "  Arcan | King | 5 | gana",
      "  Miquel | Leal | 3 | gana",
      "  AliG | V | 0",
      "  Zatara | rebelde | 0",
      "  Han Jin | spy | 1",
    ].join("\n");

    const resultado = parseRawData(texto, OPCIONES);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.filas.map((f) => f.rol)).toEqual([
      "R",
      "L",
      "V",
      "V",
      "A",
    ]);
  });
});

describe("lo que se rechaza en vez de adivinar", () => {
  // También uno más viejo: un v2 encaja en la gramática de hoy y se cargaría
  // sin personajes sin avisar.
  it.each([RAW_DATA_VERSION - 1, RAW_DATA_VERSION + 1])(
    "rechaza un texto de otro formato (v%i)",
    (otra) => {
      const texto = formatRawData(partidaBase()).replace(
        `formato v${RAW_DATA_VERSION}`,
        `formato v${otra}`
      );

      const resultado = parseRawData(texto, OPCIONES);

      expect(resultado.ok).toBe(false);
      if (resultado.ok) return;
      expect(resultado.errores.join(" ")).toContain(`formato v${otra}`);
    }
  );

  it.each(["2019-01-01", "2099-01-01"])(
    "rechaza un sistema que la pantalla no sabe puntuar (%s)",
    (sistema) => {
      // Sin sus tablas no se podría seguir puntuando ese torneo; guardarlo
      // como si fuera de otro reglamento falsearía el ranking.
      const texto = formatRawData(partidaBase({ torneoId: 400 })).replace(
        `Sistema: ${SISTEMA_ACTUAL}`,
        `Sistema: ${sistema}`
      );

      const resultado = parseRawData(texto, OPCIONES);

      expect(resultado.ok).toBe(false);
      if (resultado.ok) return;
      expect(resultado.errores.join(" ")).toContain(sistema);
    }
  );

  /*
   * El sistema del texto es el que se apunta con el torneo y con el que el
   * modal puntúa las rondas siguientes; y `crear_torneo` lo compara con el del
   * torneo. Un torneo nuevo es siempre del sistema actual.
   */
  it("acepta una continuación de 2021 y conserva su sistema", () => {
    const partida = partidaBase({ scoringSystem: "2021-04-01", torneoId: 502 });
    const resultado = ciclo(partida);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida).toEqual(partida);
  });

  // Cuando el actual pasa de 2024 a 2026 (1 de enero de 2027), los torneos
  // empezados con 2024 se siguen continuando con 2024, y al revés.
  it.each(SISTEMAS_CON_REGLAS)("una continuación de %s conserva su sistema", (sistema) => {
    const partida = partidaBase({ scoringSystem: sistema, torneoId: 600 });
    const resultado = ciclo(partida);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.scoringSystem).toBe(sistema);
  });

  it("rechaza un torneo nuevo de 2021", () => {
    const resultado = ciclo(partidaBase({ scoringSystem: "2021-04-01", torneoId: null }));

    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(resultado.errores.join(" ")).toContain(`un torneo nuevo es siempre del sistema ${SISTEMA_ACTUAL}`);
  });

  it("sin línea de sistema, da por hecho el actual (y avisa)", () => {
    const texto = formatRawData(partidaBase()).replace(`Sistema: ${SISTEMA_ACTUAL}\n`, "");
    const resultado = parseRawData(texto, OPCIONES);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.scoringSystem).toBe(SISTEMA_ACTUAL);
    expect(resultado.avisos.join(" ")).toContain("sistema de puntuación");
  });

  it("rechaza un nivel fuera del rango del desplegable", () => {
    const texto = formatRawData(partidaBase()).replace("Nivel 5", "Nivel 99");

    const resultado = parseRawData(texto, OPCIONES);

    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(resultado.errores.join(" ")).toContain("99");
  });

  it("rechaza un decimal que no está en el desplegable (6.4)", () => {
    const texto = formatRawData(partidaBase()).replace("Nivel 5", "Nivel 6.4");

    const resultado = parseRawData(texto, OPCIONES);

    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(resultado.errores.join(" ")).toContain("6.4");
  });

  it("rechaza una fecha con otro formato", () => {
    const texto = formatRawData(partidaBase()).replace(
      "Fecha: 2026-09-01",
      "Fecha: 01/09/2026"
    );

    const resultado = parseRawData(texto, OPCIONES);

    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(resultado.errores.join(" ")).toContain("AAAA-MM-DD");
  });

  it("rechaza filas escritas antes de la primera línea Partida", () => {
    const texto = conCuerpo(["  Arcan | Rey | 5 | gana"]);

    const resultado = parseRawData(texto, OPCIONES);

    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(resultado.errores.join(" ")).toContain("Partida N");
  });

  it("rechaza una mesa con menos de cinco jugadores", () => {
    const resultado = ciclo(
      partidaBase({
        jugadores: ["Arcan", "Miquel", "AliG"],
        filas: [
          fila({ jugador: "Arcan", rol: "R", puntos: 5, gana: true }),
          fila({ jugador: "Miquel", rol: "V", puntos: 0 }),
          fila({ jugador: "AliG", rol: "A", puntos: 1 }),
        ],
      })
    );

    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(resultado.errores.join(" ")).toContain("entre 5 y 10");
  });

  it("rechaza un jugador repetido en la mesa", () => {
    const texto = formatRawData(partidaBase()).replace(
      `Jugadores: ${JUGADORES.join(", ")}`,
      "Jugadores: Arcan, Arcan, AliG, Zatara, Han Jin"
    );

    const resultado = parseRawData(texto, OPCIONES);

    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(resultado.errores.join(" ")).toContain("dos veces");
  });

  it("rechaza una fila de alguien que no está en la mesa", () => {
    const texto = formatRawData(partidaBase()).replace(
      "  Han Jin",
      "  Chirimoya"
    );

    const resultado = parseRawData(texto, OPCIONES);

    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(resultado.errores.join(" ")).toContain("Chirimoya");
  });

  it("rechaza un texto sin ninguna fila de puntuaciones", () => {
    const texto = CABECERA.join("\n");

    const resultado = parseRawData(texto, OPCIONES);

    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(resultado.errores.join(" ")).toContain("Partida N");
  });

  it("acumula todos los errores, no sólo el primero", () => {
    // Al importar interesan todos los fallos a la vez: quien pega el texto lo
    // corrige de una pasada en lugar de descubrirlos de uno en uno.
    const texto = formatRawData(partidaBase())
      .replace("Fecha: 2026-09-01", "Fecha: ayer")
      .replace("Nivel 5", "Nivel 99");

    const resultado = parseRawData(texto, OPCIONES);

    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(resultado.errores.length).toBeGreaterThanOrEqual(2);
  });
});

describe("avisos: cosas raras que no impiden importar", () => {
  it("avisa si falta la línea de formato", () => {
    const texto = formatRawData(partidaBase())
      .split("\n")
      .slice(1)
      .join("\n");

    const resultado = parseRawData(texto, OPCIONES);

    expect(resultado.ok).toBe(true);
    expect(
      resultado.avisos.some((aviso) => aviso.includes("no lleva la línea de formato"))
    ).toBe(true);
  });

  it("deduce el orden de asiento de la primera ronda si falta la cabecera", () => {
    // El orden importa: es el orden de asiento, y de él depende que continuar el
    // torneo más adelante reordene bien la mesa.
    const texto = formatRawData(partidaBase())
      .split("\n")
      .filter((linea) => !linea.startsWith("Jugadores:"))
      .join("\n");

    const resultado = parseRawData(texto, OPCIONES);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.partida.jugadores).toEqual(JUGADORES);
    expect(
      resultado.avisos.some((aviso) => aviso.includes("orden en que aparecen"))
    ).toBe(true);
  });

  it("avisa si una ronda no tiene exactamente un rey", () => {
    // Lo rechazaría el trigger de la base de datos, que valida la distribución
    // de roles contra `role_distributions`. Aquí sólo se avisa: quien importa
    // tiene la mesa delante y puede corregirlo.
    const texto = conCuerpo([
      PARTIDA_1,
      "  Arcan | Rey | 5 | gana",
      "  Miquel | Rey | 3 | gana",
      "  AliG | Rebelde | 0",
      "  Zatara | Rebelde | 0",
      "  Han Jin | Espía | 1",
    ]);

    const resultado = parseRawData(texto, OPCIONES);

    expect(resultado.avisos.some((aviso) => aviso.includes("2 reyes"))).toBe(
      true
    );
  });

  it("avisa si en una ronda no gana nadie", () => {
    const partida = partidaBase({
      filas: partidaBase().filas.map((f) => ({ ...f, gana: false })),
    });

    const resultado = ciclo(partida);

    expect(
      resultado.avisos.some((aviso) => aviso.includes("no gana nadie"))
    ).toBe(true);
  });

  it("avisa si el número de filas no cuadra con el de jugadores", () => {
    const partida = partidaBase();
    const resultado = ciclo(
      partidaBase({ filas: partida.filas.slice(0, 4) })
    );

    expect(
      resultado.avisos.some((aviso) => aviso.includes("y hay 5 jugadores"))
    ).toBe(true);
  });
});

describe("formatRawData: la salida", () => {
  it("denuncia los nombres que romperían el formato", () => {
    // Ningún apodo de la base de datos lleva coma ni barra, pero el selector
    // permite teclear cualquier cosa, y un texto con esos nombres no se puede
    // volver a leer. Mejor decirlo antes de compartirlo que al importarlo.
    const texto = formatRawData(
      partidaBase({
        jugadores: ["Arcan, el grande", "Mi|quel", "AliG", "Zatara", "Han Jin"],
      })
    );

    expect(texto).toContain("rompen el formato");
    expect(texto).toContain("Arcan, el grande");
    expect(texto).toContain("Mi|quel");
  });

  it("dice que no hay nada que apuntar cuando no hay filas", () => {
    const texto = formatRawData(partidaBase({ filas: [] }));

    expect(texto).toContain("sin rondas nuevas que apuntar");
  });

  it("agrupa las filas por ronda y en orden", () => {
    const texto = formatRawData(
      partidaBase({
        filas: [
          fila({ numPartida: 2, jugador: "Arcan", rol: "R", puntos: 5 }),
          fila({ numPartida: 1, jugador: "Miquel", rol: "R", puntos: 3 }),
        ],
      })
    );

    expect(texto.indexOf("Partida 1")).toBeLessThan(texto.indexOf("Partida 2"));

    // Se mira sólo a partir de la primera partida: la cabecera "Jugadores:" lleva
    // los mismos nombres, en otro orden, y falsearía la comparación.
    const cuerpo = texto.slice(texto.indexOf("Partida 1"));
    expect(cuerpo.indexOf("Miquel")).toBeLessThan(cuerpo.indexOf("Arcan"));
  });
});

/**
 * Lo que se protege: el número de partida se usa como índice de la tabla
 * (`playerScores[numPartida - 1]`). Una "Partida 0" pasaba el parseo y rompía
 * la importación con un TypeError que sólo se veía en la consola.
 */
describe("parseRawData: número de partida", () => {
  const filasDe = (n: number) => [
    `Partida ${n} · Nivel 5`,
    "Arcan | R | 5 | gana",
    "Miquel | L | 3 | gana",
    "AliG | V | 0 | muere",
    "Zatara | V | 0 | muere",
    "Han Jin | A | 1",
  ];

  it("una partida 0 es un error", () => {
    const r = parseRawData(conCuerpo(filasDe(0)), OPCIONES);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.join(" ")).toContain("partida 0");
  });

  it("una partida mayor que el número de jugadores es un error", () => {
    const r = parseRawData(conCuerpo(filasDe(6)), OPCIONES);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.join(" ")).toContain("partida 6");
  });

  it("la última partida posible se acepta", () => {
    expect(parseRawData(conCuerpo(filasDe(5)), OPCIONES).ok).toBe(true);
  });

  it("un torneo nuevo que empieza por la partida 2 avisa de que la base de datos lo rechazará", () => {
    const r = parseRawData(conCuerpo(filasDe(2)), OPCIONES);
    expect(r.ok).toBe(true);
    expect(r.avisos.join(" ")).toContain("no lo aceptará");
  });
});