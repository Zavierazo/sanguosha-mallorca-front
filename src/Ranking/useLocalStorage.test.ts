import { describe, expect, it } from "vitest";
import { leerValorGuardado, textoParaGuardar } from "./useLocalStorage";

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
