import { describe, expect, it } from "vitest";
import { createAjv } from "@jsonforms/core";
import { playerScoreVacio } from "../Ranking/rawDataPantalla";
import type { PlayerScore } from "../Ranking/tipos";
import {
  datosConBorrador,
  datosConEspias,
  datosInicialesJugadores,
  esquemaDatosAdicionales,
  jugadoresParaBorrador,
  PROPIEDADES_DATOS_ADICIONALES,
  uiEsquemaDatosAdicionales,
  uiEsquemaJugadores,
} from "./formularioRonda";
import {
  CAMPO_MATADOS_POR_ESPIA,
  camposDatosAdicionales,
  claveEspia,
  nombresEspias,
  puntuarRonda,
  type DatosAdicionales,
  type JugadorRonda,
} from "./puntos";

/*
 * El formulario de jugadores del modal de ronda. Dos acoplamientos que no se
 * ven desde este fichero:
 *
 * - RankingModal.css pone a ancho completo el TERCER control de cada fila
 *   (`.MuiGrid-direction-xs-row > :nth-child(3)`) para que, en el móvil,
 *   Personaje baje a su línea y Role y Alive compartan la de arriba. Si el
 *   orden cambia o se añade un control, esa regla se aplica a otro campo.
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
    const campos = camposDatosAdicionales(jugadores, "Rebel");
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
    const puntos = puntuarRonda(jugadores, "Rebel", marcados).map((p) => p.puntos);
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
    const rey = camposDatosAdicionales(jugadores, "King");
    expect(rey).not.toContain(CAMPO_MATADOS_POR_ESPIA);
    expect(ajv.validate(esquemaDatosAdicionales(rey, espias), conHueco)).toBe(true);

    // Ganan los rebeldes: se preguntan, y vacío no vale 0.
    const rebelde = camposDatosAdicionales(jugadores, "Rebel");
    expect(rebelde).toContain(CAMPO_MATADOS_POR_ESPIA);
    expect(ajv.validate(esquemaDatosAdicionales(rebelde, espias), conHueco)).toBe(false);
    expect(ajv.validate(esquemaDatosAdicionales(rebelde, espias), datos)).toBe(true);
  });

  it("con un solo espía, el formulario es el de siempre", () => {
    const jugadores = mesa("Rebel");
    const espias = nombresEspias(jugadores);
    const campos = camposDatosAdicionales(jugadores, "Rebel");
    expect(esquemaDatosAdicionales(campos, espias).properties).toBe(PROPIEDADES_DATOS_ADICIONALES);
    expect(scopes(uiEsquemaDatosAdicionales(campos, espias))).toEqual(
      campos.map((c) => `#/properties/${c}`)
    );
    expect(datosConEspias(base, espias)).toBe(base);
  });
});
