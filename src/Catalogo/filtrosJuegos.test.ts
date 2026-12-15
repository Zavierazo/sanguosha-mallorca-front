import { describe, expect, it } from "vitest";
import {
  conFiltros,
  filtrarJuegos,
  hayFiltros,
  leerFiltros,
  SIN_FILTROS,
  TRAMOS_PERSONAJES,
  vecinosDe,
  type FiltrosJuegos,
} from "./filtrosJuegos";
import { JUEGOS, PROPIETARIOS, type Juego } from "./juegos";

const juego = (id: string, j: Partial<Juego> = {}): Juego => ({
  id,
  nombre: id,
  tipo: "oficial",
  personajes: 100,
  ui: "Nueva",
  precio: 30,
  imagen: `${id}.webp`,
  ...j,
});
const filtros = (f: Partial<FiltrosJuegos>): FiltrosJuegos => ({ ...SIN_FILTROS, juego: null, ...f });
const ids = (js: Juego[]) => js.map((j) => j.id);

describe("filtrarJuegos: límites de los tramos", () => {
  const porPrecio = [0, 19.99, 20, 50, 50.01].map((precio) => juego(`p${precio}`, { precio }));
  const porPrecioYNull = [...porPrecio, juego("sin-precio", { precio: null })];

  it("precio: 20 y 50 entran en 20–50; 0 entra en menos de 20 (no hay tramo gratis)", () => {
    const de = (precio: FiltrosJuegos["precio"]) => ids(filtrarJuegos(porPrecioYNull, filtros({ precio })));
    expect(de("menos20")).toEqual(["p0", "p19.99"]);
    expect(de("20a50")).toEqual(["p20", "p50"]);
    expect(de("mas50")).toEqual(["p50.01"]);
  });

  it("un juego sin precio sólo sale con el precio en Todos", () => {
    expect(ids(filtrarJuegos(porPrecioYNull, filtros({})))).toContain("sin-precio");
    expect(ids(filtrarJuegos(porPrecioYNull, filtros({ tipo: "oficial" })))).toContain("sin-precio");
  });

  it("personajes: 150 y 300 entran en 150–300; 500 en 301–500", () => {
    const js = [149, 150, 300, 301, 500, 501].map((personajes) => juego(`n${personajes}`, { personajes }));
    const de = (personajes: FiltrosJuegos["personajes"]) => ids(filtrarJuegos(js, filtros({ personajes })));
    expect(de("menos150")).toEqual(["n149"]);
    expect(de("150a300")).toEqual(["n150", "n300"]);
    expect(de("300a500")).toEqual(["n301", "n500"]);
    expect(de("mas500")).toEqual(["n501"]);
  });

  it("con la lista real, cada juego cae en un solo tramo de personajes y ninguno queda vacío", () => {
    for (const j of JUEGOS) {
      const tramos = TRAMOS_PERSONAJES.filter((t) => t.cumple(j.personajes)).map((t) => t.id);
      expect(tramos, `${j.id} (${j.personajes})`).toHaveLength(1);
    }
    for (const t of TRAMOS_PERSONAJES) {
      expect(filtrarJuegos(JUEGOS, filtros({ personajes: t.id })).length, t.id).toBeGreaterThan(0);
    }
  });

  it("combina los filtros con Y", () => {
    const js = [
      juego("a", { tipo: "oficial", ui: "Móvil", precio: 10 }),
      juego("b", { tipo: "semioficial", ui: "Móvil", precio: 10 }),
      juego("c", { tipo: "oficial", ui: "Clásica", precio: 10 }),
      juego("d", { tipo: "oficial", ui: "Móvil", precio: 60 }),
    ];
    expect(ids(filtrarJuegos(js, filtros({ tipo: "oficial", ui: "Móvil", precio: "menos20" })))).toEqual(["a"]);
  });

  it("propietario: los juegos que lo tienen; uno sin propietarios sólo con Todos", () => {
    const js = [
      juego("a", { propietarios: ["Qtus", "Elías"] }),
      juego("b", { propietarios: ["Elías"] }),
      juego("c"),
    ];
    expect(ids(filtrarJuegos(js, filtros({ propietario: "Elías" })))).toEqual(["a", "b"]);
    expect(ids(filtrarJuegos(js, filtros({ propietario: "Qtus" })))).toEqual(["a"]);
    expect(ids(filtrarJuegos(js, filtros({})))).toEqual(["a", "b", "c"]);
  });

  it("con la lista real, Qtus tiene sus tres juegos y cada propietario deja alguno", () => {
    expect(ids(filtrarJuegos(JUEGOS, filtros({ propietario: "Qtus" }))).sort()).toEqual(
      ["brush-and-ink", "edicion-god-zhang-fei", "todos-los-personajes"]
    );
    expect(PROPIETARIOS.length).toBeGreaterThan(0);
    for (const p of PROPIETARIOS)
      expect(filtrarJuegos(JUEGOS, filtros({ propietario: p })).length, p).toBeGreaterThan(0);
  });

  it("PROPIETARIOS sin repetir y en orden alfabético", () => {
    expect(new Set(PROPIETARIOS).size).toBe(PROPIETARIOS.length);
    expect([...PROPIETARIOS].sort((a, b) => a.localeCompare(b, "es"))).toEqual(PROPIETARIOS);
  });

  it("los superados sólo se quitan con la casilla marcada", () => {
    const js = [juego("vigente"), juego("viejo", { superado: true })];
    expect(ids(filtrarJuegos(js, filtros({})))).toEqual(["vigente", "viejo"]);
    expect(ids(filtrarJuegos(js, filtros({ ocultarSuperados: true })))).toEqual(["vigente"]);
  });
});

describe("leerFiltros / conFiltros", () => {
  it("ignora valores desconocidos", () => {
    expect(leerFiltros("?tipo=pirata&ui=movil&precio=caro&personajes=9&juego=%20")).toEqual(filtros({}));
  });

  it("los tramos retirados se leen como Todos", () => {
    for (const viejo of ["menos50", "50a150", "mas150"]) {
      expect(leerFiltros(`?personajes=${viejo}`).personajes).toBeNull();
    }
    expect(leerFiltros("?precio=gratis").precio).toBeNull();
  });

  it("propietario: uno de la lista se lee (con tildes); otro, como Todos", () => {
    expect(leerFiltros(conFiltros("", { propietario: "Elías" })).propietario).toBe("Elías");
    expect(leerFiltros("?propietario=Nadie").propietario).toBeNull();
    // Exacto: las opciones del selector son los nombres tal cual.
    expect(leerFiltros("?propietario=qtus").propietario).toBeNull();
    expect(conFiltros("?propietario=Qtus&tipo=oficial", { propietario: null })).toBe("?tipo=oficial");
  });

  it("lee los válidos, con tildes", () => {
    const search = conFiltros("", { tipo: "semioficial", ui: "Móvil", precio: "20a50", personajes: "mas500", juego: "sgs-ol" });
    expect(leerFiltros(search)).toEqual({
      tipo: "semioficial", ui: "Móvil", precio: "20a50", personajes: "mas500",
      propietario: null, ocultarSuperados: false, juego: "sgs-ol",
    });
  });

  it("ocultarSuperados: sólo «1» la marca; desmarcarla quita el parámetro", () => {
    expect(leerFiltros("?ocultarSuperados=1").ocultarSuperados).toBe(true);
    expect(leerFiltros("").ocultarSuperados).toBe(false);
    expect(leerFiltros("?ocultarSuperados=true").ocultarSuperados).toBe(false);
    expect(conFiltros("?tipo=oficial", { ocultarSuperados: true })).toBe("?tipo=oficial&ocultarSuperados=1");
    expect(conFiltros("?ocultarSuperados=1&tipo=oficial", { ocultarSuperados: false })).toBe("?tipo=oficial");
  });

  it("hayFiltros cuenta la casilla y SIN_FILTROS la desmarca", () => {
    expect(hayFiltros(filtros({ ocultarSuperados: true }))).toBe(true);
    expect(hayFiltros(filtros({ propietario: "Qtus" }))).toBe(true);
    expect(hayFiltros(filtros({}))).toBe(false);
    expect(conFiltros("?ocultarSuperados=1&tipo=oficial&propietario=Qtus", SIN_FILTROS)).toBe("");
  });

  it("cambiar un filtro conserva el juego abierto y los parámetros ajenos", () => {
    const search = conFiltros("?juego=sgs-ol&utm=x&ui=Nueva", { tipo: "oficial", ui: null });
    const p = new URLSearchParams(search);
    expect(p.get("juego")).toBe("sgs-ol");
    expect(p.get("utm")).toBe("x");
    expect(p.get("tipo")).toBe("oficial");
    expect(p.has("ui")).toBe(false);
  });

  it("Todos no se escribe: sin filtros la URL queda limpia", () => {
    expect(conFiltros("?tipo=oficial&juego=x", { tipo: null, juego: null })).toBe("");
  });
});

describe("vecinosDe", () => {
  const lista = [juego("a"), juego("b"), juego("c")];
  const de = (l: Juego[], id: string | null) => {
    const v = vecinosDe(l, id);
    return [v.anterior?.id ?? null, v.siguiente?.id ?? null];
  };

  it("en medio, el de antes y el de después", () => {
    expect(de(lista, "b")).toEqual(["a", "c"]);
  });

  it("sin dar la vuelta en los extremos", () => {
    expect(de(lista, "a")).toEqual([null, "b"]);
    expect(de(lista, "c")).toEqual(["b", null]);
    expect(de([juego("a")], "a")).toEqual([null, null]);
  });

  it("un juego que no está en la lista (o ninguno) no tiene vecinos", () => {
    expect(de(lista, "z")).toEqual([null, null]);
    expect(de(lista, null)).toEqual([null, null]);
    expect(de([], "a")).toEqual([null, null]);
  });
});
