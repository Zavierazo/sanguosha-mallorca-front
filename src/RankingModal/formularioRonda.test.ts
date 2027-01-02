import { describe, expect, it } from "vitest";
import { createAjv, isEnabled, type UISchemaElement } from "@jsonforms/core";
import { playerScoreVacio } from "../Ranking/rawDataPantalla";
import type { GameScore, PlayerScore } from "../Ranking/tipos";
import {
  conRey,
  datosConBorrador,
  datosConEspias,
  datosConUltimosCuatro,
  datosInicialesJugadores,
  esquemaDatosAdicionales,
  jugadoresParaBorrador,
  killsDelFormulario,
  PROPIEDADES_DATOS_ADICIONALES,
  uiEsquemaDatosAdicionales,
  uiEsquemaJugadores,
  datosConAsesino,
} from "./formularioRonda";
import {
  CAMPO_MATADOS_POR_ESPIA,
  CAMPO_QUIEN_MATO_AL_REY,
  camposDatosAdicionales,
  claveEspia,
  fasesEspiaDeRonda,
  ultimosCuatroImplicitoDeRonda,
  nombresEspias,
  nombresRebeldes,
  puntuarRonda,
  SIN_ASESINO,
  type DatosAdicionales,
  type JugadorRonda,
} from "./puntos";
import { reglasDe } from "./sistemas";

// Por su id y no REGLAS_ACTUALES: el actual pasa a ser 2026 el 1 de enero de 2027.
const R2024 = reglasDe("2024-01-01")!;

/*
 * El formulario de jugadores del modal de ronda. Dos acoplamientos que no se
 * ven desde este fichero:
 *
 * - RankingModal.css pone a ancho completo el ÚLTIMO control de cada fila
 *   (`.MuiGrid-direction-xs-row > :last-child`) para que, en el móvil,
 *   Personaje baje a su línea y Role y Alive (y en 2011 Kills) compartan la de
 *   arriba. Si Personaje deja de ser el último, esa regla se aplica a otro
 *   campo.
 * - `personajeControlTester` elige el renderer del personaje por
 *   `options.personaje === true`, y PersonajeControl saca el jugador de
 *   `options.jugador`. Sin ellas el campo sale como texto libre.
 */

interface Control {
  type: string;
  scope?: string;
  options?: Record<string, unknown>;
}

describe("uiEsquemaJugadores", () => {
  const ui = uiEsquemaJugadores(["Ana", "Bob"]);
  const filas = (ui.elements as { type: string; elements?: Control[] }[])
    .filter((e) => e.type === "HorizontalLayout")
    .map((e) => ({ elements: e.elements ?? [] }));

  it("cada fila lleva Role, Alive y Personaje, en ese orden", () => {
    expect(filas).toHaveLength(2);
    expect(filas[0].elements.map((c) => c.scope)).toEqual([
      "#/properties/Ana_role",
      "#/properties/Ana_alive",
      "#/properties/Ana_personaje",
    ]);
    expect(filas[1].elements).toHaveLength(3);
  });

  it("el control de Personaje lleva lo que leen el tester y el renderer", () => {
    expect(filas[1].elements[2].options).toEqual({ personaje: true, jugador: "Bob" });
  });

  // El Alive que llega de la Mesa no se edita aquí. Si el readonly cayera en
  // otro control (el orden de la fila importa, ver arriba), se bloquearía el
  // rol o el personaje en vez de Alive.
  it("con la Mesa, sólo el Alive de esos jugadores sale en sólo lectura", () => {
    const conMesa = (uiEsquemaJugadores(["Ana", "Bob"], new Set(["Bob"])).elements as {
      type: string;
      elements?: Control[];
    }[]).filter((e) => e.type === "HorizontalLayout");
    const soloLectura = conMesa.flatMap((f) =>
      (f.elements ?? []).filter((c) => c.options?.readonly === true).map((c) => c.scope)
    );
    expect(soloLectura).toEqual(["#/properties/Bob_alive"]);
  });
});

/*
 * 2011 (`killsPorJugador`): la fila lleva Kills entre Alive y Personaje. El
 * CSS del móvil pone a todo el ancho el ÚLTIMO control (Personaje), y el
 * campo se oculta si el jugador es espía: si la regla cayera en otro control,
 * se ocultaría el rol o el personaje del espía.
 */
describe("uiEsquemaJugadores con kills (2011)", () => {
  const filas = (uiEsquemaJugadores(["Ana"], new Set(), true).elements as {
    type: string;
    elements?: (Control & { rule?: { effect: string; condition: { scope: string; schema: unknown } } })[];
  }[]).filter((e) => e.type === "HorizontalLayout");

  it("Role, Alive, Kills y Personaje, el personaje el último", () => {
    expect(filas[0].elements?.map((c) => c.scope)).toEqual([
      "#/properties/Ana_role",
      "#/properties/Ana_alive",
      "#/properties/Ana_kills",
      "#/properties/Ana_personaje",
    ]);
    expect(filas[0].elements?.at(-1)?.options).toEqual({ personaje: true, jugador: "Ana" });
  });

  it("Kills se oculta cuando el rol del jugador es Spy", () => {
    const conRegla = (filas[0].elements ?? []).filter((c) => c.rule);
    expect(conRegla.map((c) => [c.scope, c.rule])).toEqual([
      [
        "#/properties/Ana_kills",
        { effect: "HIDE", condition: { scope: "#/properties/Ana_role", schema: { const: "Spy" } } },
      ],
    ]);
  });

  it("unas kills vaciadas no vuelven desde la ronda enviada al reabrir", () => {
    const jugadores = ["Ana", "Bob", "Cid", "Dan", "Eva"];
    const previo = { killsPorJugador: { Ana: 2, Bob: 1 } } as unknown as GameScore;
    const inicial = datosInicialesJugadores(jugadores, undefined, previo, 1, true) as Record<string, unknown>;
    expect([inicial.Ana_kills, inicial.Bob_kills, inicial.Cid_kills]).toEqual([2, 1, 0]);
    const editado = { ...inicial };
    delete editado.Ana_kills;
    const guardado = JSON.parse(
      JSON.stringify(jugadoresParaBorrador(jugadores, editado, true))
    ) as Record<string, unknown>;
    const reabierto = datosConBorrador(
      datosInicialesJugadores(jugadores, undefined, previo, 1, true) as Record<string, unknown>,
      guardado
    );
    expect("Ana_kills" in reabierto).toBe(false);
    expect(reabierto.Bob_kills).toBe(1);
    expect(killsDelFormulario(jugadores, reabierto)).toEqual({ Ana: 0, Bob: 1, Cid: 0, Dan: 0, Eva: 0 });
  });
});

/*
 * "Who killed the King?" (2011, victoria rebelde): el campo lo pide la tabla
 * de 2011 (`required`), sus opciones son los rebeldes marcados, y el valor
 * que queda tiene que ser una de ellas o JsonForms no deja enviar.
 */
describe("quién mató al Rey (2011)", () => {
  const R2011 = reglasDe("2011-01-01")!;
  const mesa: JugadorRonda[] = [
    { rol: "King", vivo: false, nombre: "Rey" },
    { rol: "Loyalist", vivo: false, nombre: "Leal" },
    { rol: "Rebel", vivo: true, nombre: "Dr. V" },
    { rol: "Rebel", vivo: false, nombre: "V2" },
    { rol: "Spy", vivo: false, nombre: "Espia" },
  ];

  it("se pregunta sólo cuando ganan los rebeldes, con los rebeldes de opciones", () => {
    expect(camposDatosAdicionales(R2011, mesa, "King")).not.toContain(CAMPO_QUIEN_MATO_AL_REY);
    const campos = camposDatosAdicionales(R2011, mesa, "Rebel");
    expect(campos).toContain(CAMPO_QUIEN_MATO_AL_REY);
    const schema = esquemaDatosAdicionales(campos, [], nombresRebeldes(mesa));
    const propiedad = (schema.properties as unknown as Record<string, { oneOf: { const: string }[] }>)[
      CAMPO_QUIEN_MATO_AL_REY
    ];
    expect(propiedad.oneOf.map((o) => o.const)).toEqual(["Dr. V", "V2", SIN_ASESINO]);
  });

  it("un asesino que ya no es rebelde vuelve a None, y entonces el schema lo admite", () => {
    const base = { loyalDeathOnLastRebelDeath: 0, spyRebelKilled: 0, spyFinalDuel: false,
      spyFinalTrio: false, spyDeadFinalTrio: false } satisfies DatosAdicionales;
    const viejo = { ...base, quienMatoAlRey: "Leal" };
    const arreglado = datosConAsesino(viejo, nombresRebeldes(mesa));
    expect(arreglado.quienMatoAlRey).toBe(SIN_ASESINO);
    const bueno = { ...base, quienMatoAlRey: "Dr. V" };
    expect(datosConAsesino(bueno, nombresRebeldes(mesa))).toBe(bueno);

    const campos = camposDatosAdicionales(R2011, mesa, "Rebel");
    const ajv = createAjv();
    const schema = esquemaDatosAdicionales(campos, [], nombresRebeldes(mesa));
    expect(ajv.validate(schema, arreglado)).toBe(true);
    expect(ajv.validate(schema, viejo)).toBe(false);
  });
});

describe("datosInicialesJugadores", () => {
  const jugadores = ["Ana", "Bob", "Cid", "Dan", "Eva"];

  it("sin nada guardado: el jugador de la ronda es Rey, el resto rebeldes, gana el Rey", () => {
    const datos = datosInicialesJugadores(jugadores, undefined, undefined, 2) as Record<
      string,
      unknown
    >;

    expect(datos.winner).toBe("King");
    expect(datos.Bob_role).toBe("King");
    expect(datos.Ana_role).toBe("Rebel");
    expect(datos.Eva_alive).toBe(true);
  });

  it("con la ronda guardada traduce R/L/V/A y no crea la clave de un personaje vacío", () => {
    const celda = (role: string, parcial: Partial<PlayerScore> = {}): PlayerScore => ({
      ...playerScoreVacio(),
      role,
      ...parcial,
    });
    const guardada = [
      celda("V", { alive: false }),
      celda("R", { personaje: "Cao Cao" }),
      celda("L"),
      celda("A", { personaje: "" }),
      celda("V"),
    ];

    const datos = datosInicialesJugadores(jugadores, guardada, undefined, 1) as Record<
      string,
      unknown
    >;

    expect([datos.Ana_role, datos.Bob_role, datos.Cid_role, datos.Dan_role]).toEqual([
      "Rebel",
      "King",
      "Loyalist",
      "Spy",
    ]);
    expect(datos.Ana_alive).toBe(false);
    expect(datos.Bob_personaje).toBe("Cao Cao");
    // Un null (o una cadena vacía) como valor rompería la validación de
    // JsonForms: el schema dice "string". La clave no tiene que existir.
    expect("Dan_personaje" in datos).toBe(false);
    expect("Ana_personaje" in datos).toBe(false);
  });
});

/*
 * Lo que protege: al vaciar el personaje, JsonForms quita la clave del data, y
 * JSON.stringify tampoco escribe una clave undefined. Si el borrador no deja
 * una marca, al reabrir la ronda (Save & Close o una recarga del móvil) se
 * mezcla encima de los datos de la ronda enviada y el personaje borrado vuelve.
 */
/*
 * El rey de la mesa y, sin mesa, el del paso «Mesa de la ronda» entran en el
 * formulario con la misma función. Si quedaran dos King, `validarRonda`
 * rechazaría la ronda; si se tocara otro rol, se perdería lo marcado.
 */
describe("conRey", () => {
  const players = ["Ana", "Bea", "Carl"];
  const datos = {
    winner: "King",
    Ana_role: "King",
    Ana_alive: true,
    Bea_role: "Spy",
    Bea_alive: false,
    Carl_role: "Loyalist",
    Carl_alive: true,
  };

  it("deja un único King y no toca los demás roles", () => {
    expect(conRey(datos, players, "Carl")).toEqual({
      ...datos,
      Ana_role: "Rebel",
      Carl_role: "King",
    });
    expect(conRey(datos, players, "Ana")).toEqual(datos);
  });

  it("un rey que no está en la mesa no cambia nada", () => {
    expect(conRey(datos, players, "Zoe")).toBe(datos);
  });
});

describe("personaje vaciado en el borrador", () => {
  const jugadores = ["Ana", "Bob", "Cid", "Dan", "Eva"];
  const celda = (role: string, personaje: string | null = null): PlayerScore => ({
    ...playerScoreVacio(),
    role,
    personaje,
  });
  const enviada = [
    celda("R", "Cao Cao"),
    celda("L", "Liu Bei"),
    celda("V"),
    celda("V"),
    celda("A"),
  ];

  it("no reaparece desde la ronda enviada al reabrir", () => {
    const inicial = datosInicialesJugadores(jugadores, enviada, undefined, 1) as Record<
      string,
      unknown
    >;
    // Lo que deja JsonForms tras vaciar el campo de Ana: sin la clave.
    const editado = { ...inicial };
    delete editado.Ana_personaje;

    const guardado = JSON.parse(
      JSON.stringify(jugadoresParaBorrador(jugadores, editado))
    ) as Record<string, unknown>;
    const reabierto = datosConBorrador(
      datosInicialesJugadores(jugadores, enviada, undefined, 1) as Record<string, unknown>,
      guardado
    );

    expect("Ana_personaje" in reabierto).toBe(false);
    expect(reabierto.Bob_personaje).toBe("Liu Bei");
    expect(reabierto.Ana_role).toBe("King");
  });
});

/*
 * Lo que se protege: con dos espías, los datos de cada uno pasan por tres
 * sitios que tienen que usar la misma clave: el `scope` de cada control
 * (uischema), los datos que completa `datosConEspias` y lo que lee
 * `puntuarRonda` (puntos.ts). Si uno cambia la clave (por ejemplo, el nombre
 * tal cual, que con un punto rompe la ruta de JsonForms), la casilla se marca
 * y el espía no cobra, sin ningún error.
 */
describe("datos de cada espía: del formulario a los puntos", () => {
  /** Mesa de 8, gana el rebelde (V1 vive); el último jugador es espía o no. */
  const mesa = (rolUltimo: string): JugadorRonda[] => [
    { rol: "King", vivo: false, nombre: "Rey" },
    { rol: "Loyalist", vivo: false, nombre: "L1" },
    { rol: "Loyalist", vivo: false, nombre: "L2" },
    { rol: "Rebel", vivo: true, nombre: "V1" },
    { rol: "Rebel", vivo: false, nombre: "V2" },
    { rol: "Rebel", vivo: false, nombre: "V3" },
    { rol: "Spy", vivo: false, nombre: "Ana" },
    { rol: rolUltimo, vivo: false, nombre: "Dr. Bea" },
  ];
  const base: DatosAdicionales = {
    loyalDeathOnLastRebelDeath: 0,
    spyRebelKilled: 0,
    spyFinalDuel: false,
    spyFinalTrio: false,
    spyDeadFinalTrio: false,
  };
  /** Lo que JsonForms saca del scope de un control: la ruta del dato. */
  const ruta = (scope: string) =>
    scope.replace(/^#\//, "").split("/").filter((_, i) => i % 2 === 1);
  const en = (obj: unknown, camino: string[]): unknown =>
    camino.reduce<unknown>((o, s) => (o as Record<string, unknown> | undefined)?.[s], obj);
  const scopes = (ui: { elements: unknown[] }) =>
    (ui.elements as { type: string; scope?: string }[])
      .filter((e) => e.type === "Control")
      .map((e) => e.scope as string);

  it("con dos espías, cada control apunta a un dato que existe y que cuenta en los puntos", () => {
    const jugadores = mesa("Spy");
    const espias = nombresEspias(jugadores);
    const campos = camposDatosAdicionales(R2024, jugadores, "Rebel");
    const schema = esquemaDatosAdicionales(campos, espias);
    const datos = datosConEspias(base, espias);
    const rutas = scopes(uiEsquemaDatosAdicionales(campos, espias)).map(ruta);

    // El trío y los rebeldes matados, de Ana y de "Dr. Bea".
    expect(rutas).toHaveLength(4);
    for (const r of rutas) {
      // JsonForms une la ruta con "." y la vuelve a partir.
      expect(r.every((s) => !s.includes("."))).toBe(true);
      expect(en(schema.properties, [r[0], "properties", r[1]])).toBeDefined();
      expect(en(datos, r)).toBeDefined();
    }

    // Marcar el trío de "Dr. Bea" en su control le da el bonus a ella sola.
    const trioBea = rutas.find((r) => r[0] === "trioFinalPorEspia" && r[1] !== "Ana")!;
    const marcados = {
      ...datos,
      trioFinalPorEspia: { ...datos.trioFinalPorEspia, [trioBea[1]]: true },
    };
    const puntos = puntuarRonda(R2024, jugadores, "Rebel", marcados).map((p) => p.puntos);
    expect(puntos[7] - puntos[6]).toBe(15);
  });

  /*
   * JsonForms valida el data entero contra el schema (con este mismo
   * `createAjv`), también los campos que el uischema no enseña. Si el schema
   * exige los rebeldes matados de cada espía cuando el bando ganador no los
   * pregunta, un campo vaciado y luego oculto (se cambió el ganador) deja
   * Submit bloqueado con "Hay campos vacíos o no válidos" y nada en rojo.
   */
  it("los rebeldes matados por espía sólo se exigen cuando se preguntan", () => {
    const ajv = createAjv();
    const jugadores = mesa("Spy");
    const espias = nombresEspias(jugadores);
    const datos = datosConEspias(base, espias);
    // El host vació el campo de Ana: JsonForms quita la clave.
    const { [claveEspia("Ana")]: _vaciado, ...resto } = datos.rebeldesMatadosPorEspia ?? {};
    void _vaciado;
    const conHueco = { ...datos, rebeldesMatadosPorEspia: resto };

    // Gana el Rey: en la mesa de 8 no se preguntan.
    const rey = camposDatosAdicionales(R2024, jugadores, "King");
    expect(rey).not.toContain(CAMPO_MATADOS_POR_ESPIA);
    expect(ajv.validate(esquemaDatosAdicionales(rey, espias), conHueco)).toBe(true);

    // Ganan los rebeldes: se preguntan, y vacío no vale 0.
    const rebelde = camposDatosAdicionales(R2024, jugadores, "Rebel");
    expect(rebelde).toContain(CAMPO_MATADOS_POR_ESPIA);
    expect(ajv.validate(esquemaDatosAdicionales(rebelde, espias), conHueco)).toBe(false);
    expect(ajv.validate(esquemaDatosAdicionales(rebelde, espias), datos)).toBe(true);
  });

  it("con un solo espía, el formulario es el de siempre", () => {
    const jugadores = mesa("Rebel");
    const espias = nombresEspias(jugadores);
    const campos = camposDatosAdicionales(R2024, jugadores, "Rebel");
    expect(esquemaDatosAdicionales(campos, espias).properties).toBe(PROPIEDADES_DATOS_ADICIONALES);
    expect(scopes(uiEsquemaDatosAdicionales(campos, espias))).toEqual(
      campos.map((c) => `#/properties/${c}`)
    );
    expect(datosConEspias(base, espias)).toBe(base);
  });
});

/*
 * Lo que se protege (sistema 2026): las opciones de "How far did the spy get?"
 * salen de la tabla de cada mesa (el duelo sólo en 5 y 6, el trío con leal de
 * 7 a 10), y con dos espías los controles de cada uno apuntan a datos que
 * existen, que el schema acepta y que cuentan en los puntos. Si el desplegable
 * ofreciera una fase que la tabla no paga, el espía se quedaría sin sus puntos
 * y sólo lo diría la validación.
 */
describe("2026: las preguntas del espía en el formulario", () => {
  const R2026 = reglasDe("2026-12-01")!;
  const opciones = (schema: { properties: object }, campo: string) =>
    ((schema.properties as Record<string, { oneOf: { const: string }[] }>)[campo]?.oneOf ?? []).map(
      (o) => o.const
    );
  const mesaRey = (n: number, espias: number): JugadorRonda[] =>
    Array.from({ length: n }, (_, i) => ({
      rol: i === 0 ? "King" : i > n - 1 - espias ? "Spy" : i === 1 ? "Loyalist" : i === 2 && n >= 7 ? "Loyalist" : "Rebel",
      vivo: i === 0,
      nombre: i > n - 1 - espias ? (i === n - 1 ? "Dr. Bea" : "Ana") : `J${i}`,
    }));

  it("la fase: duelo en 6, trío con leal en 8, y None siempre", () => {
    for (const [n, menor] of [[6, "Duel"], [8, "KingLoyalSpy"]] as const) {
      const m = mesaRey(n, 1);
      const campos = camposDatosAdicionales(R2026, m, "King");
      const fases = fasesEspiaDeRonda(R2026, n, "King");
      const schema = esquemaDatosAdicionales(campos, [], [], fases);
      expect(opciones(schema, "spyFinalStage")).toEqual([menor, "KingSpyRebel", "None"]);
      expect(createAjv().validate(schema, { ...base2026, spyFinalStage: "KingSpyRebel" })).toBe(true);
    }
  });

  it("con dos espías, cada control apunta a un dato que existe y la fase de uno sólo le cuenta a él", () => {
    const m = mesaRey(8, 2);
    const espias = nombresEspias(m);
    const campos = camposDatosAdicionales(R2026, m, "King");
    const schema = esquemaDatosAdicionales(campos, espias, [], fasesEspiaDeRonda(R2026, 8, "King"));
    const datos = datosConEspias(base2026, espias);
    const ui = uiEsquemaDatosAdicionales(campos, espias);
    const rutas = (ui.elements as { type: string; scope?: string }[])
      .filter((e) => e.type === "Control")
      .map((e) => (e.scope as string).replace(/^#\//, "").split("/").filter((_, i) => i % 2 === 1));
    for (const r of rutas) {
      const propiedad = r.length === 2
        ? (schema.properties as unknown as Record<string, { properties: Record<string, unknown> }>)[r[0]].properties[r[1]]
        : (schema.properties as Record<string, unknown>)[r[0]];
      expect(propiedad).toBeDefined();
      expect(r.reduce<unknown>((o, s) => (o as Record<string, unknown>)[s], datos)).toBeDefined();
    }
    expect(createAjv().validate(schema, datos)).toBe(true);

    const clave = claveEspia("Dr. Bea");
    const marcados = { ...datos, faseFinalPorEspia: { ...datos.faseFinalPorEspia, [clave]: "KingLoyalSpy" } };
    const puntos = puntuarRonda(R2026, m, "King", marcados).map((p) => p.puntos);
    expect(puntos.at(-1)! - puntos.at(-2)!).toBe(15);
  });
});

/*
 * Lo que se protege: "Spy reached the last four players with a loyalist
 * already dead?" se marca sola y queda bloqueada mientras la fase la implique
 * (decisión del cliente): el trío Rey + espía + rebelde de 7 a 10, el trío
 * Rey + leal + espía en 9 y 10, y el trío cuando ganan los rebeldes. La marca
 * (`datosConUltimosCuatro`) y el bloqueo (la regla del uischema) salen de la
 * misma tabla; si se separan, la casilla quedaría bloqueada sin marcar, o
 * marcada y editable.
 */
describe("2026: la casilla de los últimos cuatro, marcada y bloqueada por la fase", () => {
  const R2026 = reglasDe("2026-12-01")!;
  const ajv = createAjv();
  const control = (ui: { elements: unknown[] }, scope: string) =>
    (ui.elements as UISchemaElement[]).find((e) => (e as { scope?: string }).scope === scope)!;
  const bloqueada = (ui: { elements: unknown[] }, scope: string, datos: object) =>
    !isEnabled(control(ui, scope), datos, "", ajv, undefined);
  const mesa = (n: number, espias: number): JugadorRonda[] =>
    Array.from({ length: n }, (_, i) => ({
      rol: i === 0 ? "King" : i >= n - espias ? "Spy" : i <= (n >= 9 ? 3 : 2) ? "Loyalist" : "Rebel",
      vivo: i === 0,
      nombre: i >= n - espias ? (i === n - 1 ? "Dr. Bea" : "Ana") : `J${i}`,
    }));

  it.each([
    [7, "KingSpyRebel", true],
    [7, "KingLoyalSpy", false],
    [8, "KingSpyRebel", true],
    [8, "KingLoyalSpy", false],
    [9, "KingLoyalSpy", true],
    [10, "KingLoyalSpy", true],
    [10, "None", false],
  ])("gana el Rey, mesa de %i, fase %s: marcada y bloqueada = %s", (n, fase, implica) => {
    const m = mesa(n, 1);
    const implicito = ultimosCuatroImplicitoDeRonda(R2026, n, "King");
    const ui = uiEsquemaDatosAdicionales(camposDatosAdicionales(R2026, m, "King"), [], implicito);
    const datos = datosConUltimosCuatro(implicito, { ...base2026, spyFinalStage: fase });
    expect(datos.spyLastFourLoyalDead).toBe(implica);
    expect(bloqueada(ui, "#/properties/spyLastFourLoyalDead", datos)).toBe(implica);
  });

  it("ganan los rebeldes: el trío la marca y la bloquea; sin trío se puede tocar", () => {
    const m = mesa(8, 1);
    const implicito = ultimosCuatroImplicitoDeRonda(R2026, 8, "Rebel");
    const ui = uiEsquemaDatosAdicionales(camposDatosAdicionales(R2026, m, "Rebel"), [], implicito);
    const conTrio = datosConUltimosCuatro(implicito, { ...base2026, spyFinalTrio: true });
    expect(conTrio.spyLastFourLoyalDead).toBe(true);
    expect(bloqueada(ui, "#/properties/spyLastFourLoyalDead", conTrio)).toBe(true);
    expect(bloqueada(ui, "#/properties/spyLastFourLoyalDead", base2026)).toBe(false);
  });

  it("en 5 y 6 no hay casilla ni nada que marcar", () => {
    expect(ultimosCuatroImplicitoDeRonda(R2026, 6, "King")).toBeUndefined();
    const d = { ...base2026, spyFinalStage: "KingSpyRebel" };
    expect(datosConUltimosCuatro(undefined, d)).toBe(d);
  });

  it("con dos espías, cada casilla según la fase de su espía", () => {
    const m = mesa(8, 2);
    const espias = nombresEspias(m);
    const implicito = ultimosCuatroImplicitoDeRonda(R2026, 8, "King");
    const ui = uiEsquemaDatosAdicionales(camposDatosAdicionales(R2026, m, "King"), espias, implicito);
    const completos = datosConEspias(base2026, espias);
    const bea = claveEspia("Dr. Bea");
    const ana = claveEspia("Ana");
    const datos = datosConUltimosCuatro(
      implicito,
      { ...completos, faseFinalPorEspia: { ...completos.faseFinalPorEspia, [bea]: "KingSpyRebel" } },
      espias
    );
    expect(datos.ultimosCuatroPorEspia).toEqual({ [ana]: false, [bea]: true });
    expect(bloqueada(ui, `#/properties/ultimosCuatroPorEspia/properties/${bea}`, datos)).toBe(true);
    expect(bloqueada(ui, `#/properties/ultimosCuatroPorEspia/properties/${ana}`, datos)).toBe(false);
    // Ya marcada: los mismos datos (el efecto del modal no entra en bucle).
    expect(datosConUltimosCuatro(implicito, datos, espias)).toBe(datos);
  });
});

/*
 * Lo que se protege: con dos espías y victoria rebelde, "Rebels dead when X
 * died" sólo se enseña y se exige para el espía muerto. Si el schema lo
 * exigiera también para el vivo (cuyo control no se ve), un campo vaciado
 * bloquearía Submit sin nada en rojo.
 */
describe("2026: los rebeldes muertos de un espía vivo no se preguntan", () => {
  const R2026 = reglasDe("2026-12-01")!;
  it("con dos espías, sólo el control y el required del muerto", () => {
    const m: JugadorRonda[] = [
      { rol: "King", vivo: false, nombre: "Rey" },
      { rol: "Loyalist", vivo: false, nombre: "L1" },
      { rol: "Loyalist", vivo: false, nombre: "L2" },
      { rol: "Rebel", vivo: true, nombre: "V1" },
      { rol: "Rebel", vivo: false, nombre: "V2" },
      { rol: "Rebel", vivo: false, nombre: "V3" },
      { rol: "Spy", vivo: true, nombre: "Ana" },
      { rol: "Spy", vivo: false, nombre: "Dr. Bea" },
    ];
    const espias = nombresEspias(m);
    const campos = camposDatosAdicionales(R2026, m, "Rebel");
    const ui = uiEsquemaDatosAdicionales(campos, espias, undefined, ["Ana"]);
    const scopes = (ui.elements as { scope?: string }[]).map((e) => e.scope ?? "");
    expect(scopes).toContain(`#/properties/rebeldesMuertosPorEspia/properties/${claveEspia("Dr. Bea")}`);
    expect(scopes).not.toContain(`#/properties/rebeldesMuertosPorEspia/properties/${claveEspia("Ana")}`);

    const schema = esquemaDatosAdicionales(campos, espias, [], [], ["Ana"]);
    const datos = datosConEspias(base2026, espias);
    const { [claveEspia("Ana")]: _vaciado, ...soloBea } = datos.rebeldesMuertosPorEspia ?? {};
    void _vaciado;
    expect(createAjv().validate(schema, { ...datos, rebeldesMuertosPorEspia: soloBea })).toBe(true);
    expect(createAjv().validate(schema, { ...datos, rebeldesMuertosPorEspia: {} })).toBe(false);
  });
});

const base2026: DatosAdicionales = {
  loyalDeathOnLastRebelDeath: 0,
  spyRebelKilled: 0,
  spyFinalDuel: false,
  spyFinalTrio: false,
  spyDeadFinalTrio: false,
  firstRoundWin: false,
  spyFinalStage: "None",
  loyalDeathOnSpyDeath: 0,
  rebelDeathOnSpyDeath: 0,
  spyLastFourLoyalDead: false,
};
