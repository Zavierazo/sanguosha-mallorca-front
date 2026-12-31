import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { reglasDe, SISTEMAS_CON_REGLAS } from "./sistemas";
import { tablaDeJugadores } from "./tablaJugadores";

/*
 * Lo que se protege: que "📊 Puntos" (Mesa y Ranking) enseñe la tabla de la
 * mesa que toca y sólo ésa. Depende del marcado de las páginas de
 * public/docs, escritas a mano: si alguien quita un `<section id="jugadores-N">`
 * o cambia la tabla, el modal se quedaría sin nada que enseñar sin que nadie
 * lo note hasta abrirlo en una partida.
 */

const pagina = (secciones: string) => `<html><body><h1>x</h1>${secciones}</body></html>`;

describe("tablaDeJugadores", () => {
  const html = pagina(`
    <section id="jugadores-5">
      <h2>5 players</h2>
      <table>
        <tr><th></th><th>King wins</th><th>Spy wins</th></tr>
        <tr><td>King / Loyalist</td><td>48 (2),
          42 (1)</td><td>16</td></tr>
        <tr><td>Spy</td><td>6, +4 per loyalist dead,<br>+10 <b>final</b> duel</td><td>75 &amp; more</td></tr>
      </table>
    </section>
    <section id="jugadores-50"><table><tr><th>otra</th></tr><tr><td>no</td></tr></table></section>
  `);

  it("separa cabecera, filas, celdas y líneas (por <br>), sin etiquetas y con las entidades", () => {
    expect(tablaDeJugadores(html, 5)).toEqual({
      cabecera: ["", "King wins", "Spy wins"],
      filas: [
        [["King / Loyalist"], ["48 (2), 42 (1)"], ["16"]],
        [["Spy"], ["6, +4 per loyalist dead,", "+10 final duel"], ["75 & more"]],
      ],
    });
  });

  it("no confunde la mesa de 5 con la de 50 ni se sale de su sección", () => {
    expect(tablaDeJugadores(html, 50)?.cabecera).toEqual(["otra"]);
    expect(JSON.stringify(tablaDeJugadores(html, 5))).not.toContain("otra");
  });

  it("null si la página no tiene esa mesa (o es la SPA en lugar de la página)", () => {
    expect(tablaDeJugadores(html, 6)).toBeNull();
    expect(tablaDeJugadores('<!doctype html><div id="root"></div>', 5)).toBeNull();
    expect(tablaDeJugadores(pagina('<section id="jugadores-7"><h2>7</h2></section>'), 7)).toBeNull();
  });
});

describe("cada página de reglas tiene la tabla de cada mesa, de 5 a 10", () => {
  const casos = SISTEMAS_CON_REGLAS.flatMap((id) =>
    [5, 6, 7, 8, 9, 10].map((n) => [id, n] as const)
  );

  it.each(casos)("%s, %i jugadores", (id, n) => {
    const { href } = reglasDe(id)!.reglamento;
    const html = readFileSync(join(process.cwd(), "public", href), "utf8");
    const tabla = tablaDeJugadores(html, n);
    expect(tabla).not.toBeNull();
    // Esquina + gana el Rey, ganan los rebeldes, gana el espía.
    expect(tabla!.cabecera).toHaveLength(4);
    // Rey/leal (o Rey y leal), rebelde y espía.
    expect(tabla!.filas.length).toBeGreaterThanOrEqual(3);
    expect(tabla!.filas[0][0].join(" ")).toMatch(/King/);
    for (const fila of tabla!.filas) {
      expect(fila).toHaveLength(4);
      for (const celda of fila) expect(celda.length).toBeGreaterThan(0);
    }
  });
});
