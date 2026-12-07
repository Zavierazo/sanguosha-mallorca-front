import { afterEach, describe, expect, it, vi } from "vitest";
import { guardarJuntas, leerValorGuardado, textoParaGuardar } from "./useLocalStorage";

/*
 * El hook lee lo que escribe `guardarJuntas` (las claves de la partida en
 * curso se escriben con ella y se leen con el hook). Si uno cambiara el
 * formato sin el otro, la tabla se vería vacía tras cada Submit.
 */
describe("useLocalStorage: lo que se escribe se vuelve a leer igual", () => {
  it("rondas, objetos y cadenas", () => {
    const celda = { role: null, score: 0, alive: true, winner: false, imported: false };
    const rondas = [
      [
        { ...celda, role: "R", score: 46, winner: true, personaje: "Cao Cao", excelIdPersonaje: 610 },
        { ...celda, personaje: null, excelIdPersonaje: null },
      ],
    ];
    const mesas = {
      "2": { id: "0c6f", claveHost: "k", jugadores: ["Arcan", "Miquel"], nivel: 6.5, isRanked: false },
    };
    for (const valor of [rondas, mesas, 'Liga "jornada 3" | mesa 2', "", "1087"]) {
      expect(leerValorGuardado(textoParaGuardar(valor), null)).toEqual(valor);
    }
    // Sin envoltorio: lo guardado es el JSON del valor, tal cual.
    expect(textoParaGuardar("1087")).toBe('"1087"');
  });

  it("sin nada guardado, o con un texto roto, devuelve el inicial", () => {
    const inicial: string[] = [];
    expect(leerValorGuardado(null, inicial)).toBe(inicial);
    // Un texto roto no tumba la página durante el render.
    expect(leerValorGuardado('[{"role":"R"', inicial)).toBe(inicial);
    // Ni una cadena guardada sin JSON.
    expect(leerValorGuardado("Arcan", inicial)).toBe(inicial);
  });
});

/*
 * Las puntuaciones de cada jugador (playerScore-v5) y los datos de cada ronda
 * (gameScore-v5: ganador, nivel, ranked) se leen por el mismo índice. Si una se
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
    const datos = almacen({ "gameScore-v5": "[]" });
    const ok = guardarJuntas([
      ["playerScore-v5", [[{ role: "R", score: 46 }]]],
      ["gameScore-v5", [{ winner: "King", nivel: 7 }]],
      ["borrame", null],
    ]);
    expect(ok).toBe(true);
    expect(datos.get("playerScore-v5")).toBe('[[{"role":"R","score":46}]]');
    expect(leerValorGuardado(datos.get("gameScore-v5") ?? null, [])).toEqual([
      { winner: "King", nivel: 7 },
    ]);
    expect(datos.has("borrame")).toBe(false);
  });

  it("si falla la segunda, la primera vuelve exactamente a lo que tenía", () => {
    const datos = almacen(
      { "playerScore-v5": '[["ronda 1"]]', "gameScore-v5": '[{"nivel":7}]' },
      "gameScore-v5"
    );
    const ok = guardarJuntas([
      ["playerScore-v5", [["ronda 1"], ["ronda 2"]]],
      ["gameScore-v5", [{ nivel: 7 }, { nivel: 8 }]],
    ]);
    expect(ok).toBe(false);
    expect(datos.get("playerScore-v5")).toBe('[["ronda 1"]]');
    expect(datos.get("gameScore-v5")).toBe('[{"nivel":7}]');
  });

  it("una clave que no existía se borra al deshacer", () => {
    const datos = almacen({}, "gameScore-v5");
    expect(guardarJuntas([["playerScore-v5", []], ["gameScore-v5", []]])).toBe(false);
    expect(datos.has("playerScore-v5")).toBe(false);
  });
});
