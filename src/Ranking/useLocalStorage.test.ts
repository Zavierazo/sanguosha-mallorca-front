import { afterEach, describe, expect, it, vi } from "vitest";
import { guardarJuntas, leerValorGuardado, textoParaGuardar } from "./useLocalStorage";

/*
 * El hook propio sustituyó al de @uidotdev/usehooks sin cambiar las claves
 * (playerScore-v4, gameScore-v4, mesasRonda-v1...). Los móviles de los hosts
 * tienen partidas a medias escritas por usehooks, que guardaba
 * `JSON.stringify(valor)` tal cual. Si el hook nuevo leyera o escribiera otro
 * formato (un envoltorio, cadenas sin JSON), al publicar la web esas partidas
 * se verían vacías. Los textos de abajo son literalmente lo que hay guardado.
 */
describe("useLocalStorage: compatibilidad con lo que escribía usehooks", () => {
  it("lee las rondas de playerScore-v4", () => {
    const guardado =
      '[[{"role":"R","score":46,"alive":true,"personaje":"Cao Cao","excelIdPersonaje":610,' +
      '"winner":true,"imported":false},{"role":null,"score":0,"alive":true,"winner":false,' +
      '"imported":false}]]';
    expect(leerValorGuardado(guardado, [])).toEqual([
      [
        {
          role: "R",
          score: 46,
          alive: true,
          personaje: "Cao Cao",
          excelIdPersonaje: 610,
          winner: true,
          imported: false,
        },
        { role: null, score: 0, alive: true, winner: false, imported: false },
      ],
    ]);
  });

  it("lee el objeto de mesasRonda-v1", () => {
    const guardado =
      '{"2":{"id":"0c6f","claveHost":"k","canal":"c","modo":"automatico",' +
      '"jugadores":["Arcan","Miquel"],"nivel":6.5,"isRanked":false,"creada":"2026-12-06T20:00:00.000Z"}}';
    expect(leerValorGuardado(guardado, {})).toEqual({
      "2": {
        id: "0c6f",
        claveHost: "k",
        canal: "c",
        modo: "automatico",
        jugadores: ["Arcan", "Miquel"],
        nivel: 6.5,
        isRanked: false,
        creada: "2026-12-06T20:00:00.000Z",
      },
    });
  });

  it("lee las cadenas como JSON (gameDescription-v1, lastTorneoId-v1)", () => {
    expect(leerValorGuardado('"Liga \\"jornada 3\\" | mesa 2"', "")).toBe(
      'Liga "jornada 3" | mesa 2'
    );
    expect(leerValorGuardado('""', "x")).toBe("");
    expect(leerValorGuardado('"1087"', "")).toBe("1087");
  });

  it("escribe lo mismo que usehooks, y lo vuelve a leer igual", () => {
    const rondas = [[{ role: "V", score: 9, alive: false, winner: false, imported: true }]];
    expect(textoParaGuardar(rondas)).toBe(JSON.stringify(rondas));
    expect(textoParaGuardar("1087")).toBe('"1087"');
    expect(leerValorGuardado(textoParaGuardar(rondas), [])).toEqual(rondas);
  });

  it("sin nada guardado, o con un texto roto, devuelve el inicial", () => {
    const inicial: string[] = [];
    expect(leerValorGuardado(null, inicial)).toBe(inicial);
    // Un texto roto antes tumbaba la página entera durante el render.
    expect(leerValorGuardado('[{"role":"R"', inicial)).toBe(inicial);
    // Una cadena guardada sin JSON (no la escribía usehooks, pero puede
    // haberla puesto otra cosa) tampoco tumba nada.
    expect(leerValorGuardado("Arcan", inicial)).toBe(inicial);
  });
});

/*
 * Las puntuaciones de cada jugador (playerScore-v4) y los datos de cada ronda
 * (gameScore-v4: ganador, nivel, ranked) se leen por el mismo índice. Si una se
 * guarda y la otra no (almacenamiento lleno), la ronda queda con puntos y sin
 * nivel, y GuardarPartida la da por incompleta sin que se sepa por qué. Estos
 * tests fallan si guardarJuntas deja de deshacer lo ya escrito.
 */
describe("guardarJuntas: o todas las claves o ninguna", () => {
  function almacen(inicial: Record<string, string>, fallaEn?: string) {
    const datos = new Map(Object.entries(inicial));
    const localStorage = {
      getItem: (clave: string) => datos.get(clave) ?? null,
      setItem: (clave: string, valor: string) => {
        if (clave === fallaEn) throw new Error("QuotaExceededError");
        datos.set(clave, valor);
      },
      removeItem: (clave: string) => {
        datos.delete(clave);
      },
    };
    vi.stubGlobal("window", { localStorage, dispatchEvent: vi.fn() });
    // Node no tiene StorageEvent; basta con algo que se pueda construir.
    vi.stubGlobal("StorageEvent", class {});
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    return datos;
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("escribe todas con el formato de siempre", () => {
    const datos = almacen({ "gameScore-v4": "[]" });
    const ok = guardarJuntas([
      ["playerScore-v4", [[{ role: "R", score: 46 }]]],
      ["gameScore-v4", [{ winner: "King", nivel: 7 }]],
      ["borrame", null],
    ]);
    expect(ok).toBe(true);
    expect(datos.get("playerScore-v4")).toBe('[[{"role":"R","score":46}]]');
    expect(leerValorGuardado(datos.get("gameScore-v4") ?? null, [])).toEqual([
      { winner: "King", nivel: 7 },
    ]);
    expect(datos.has("borrame")).toBe(false);
  });

  it("si falla la segunda, la primera vuelve exactamente a lo que tenía", () => {
    const datos = almacen(
      { "playerScore-v4": '[["ronda 1"]]', "gameScore-v4": '[{"nivel":7}]' },
      "gameScore-v4"
    );
    const ok = guardarJuntas([
      ["playerScore-v4", [["ronda 1"], ["ronda 2"]]],
      ["gameScore-v4", [{ nivel: 7 }, { nivel: 8 }]],
    ]);
    expect(ok).toBe(false);
    expect(datos.get("playerScore-v4")).toBe('[["ronda 1"]]');
    expect(datos.get("gameScore-v4")).toBe('[{"nivel":7}]');
  });

  it("una clave que no existía se borra al deshacer", () => {
    const datos = almacen({}, "gameScore-v4");
    expect(guardarJuntas([["playerScore-v4", []], ["gameScore-v4", []]])).toBe(false);
    expect(datos.has("playerScore-v4")).toBe(false);
  });
});
