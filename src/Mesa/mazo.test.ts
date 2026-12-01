import { describe, expect, it } from "vitest";
import {
  CATEGORIAS_MAZO,
  todosLosGrupos,
  totalCarta,
  totalGrupos,
  totalesPorPalo,
} from "./mazo";

// El mazo está escrito a mano, carta a carta, y la pantalla Deck pinta sus
// sumas. Si alguien edita una carta (o transcribe mal una) y los totales dejan
// de cuadrar con el mazo real (40/41/40/40 = 161), este test avisa.
describe("mazo", () => {
  it("suma 40/41/40/40 cartas por palo y 161 en total", () => {
    expect(totalesPorPalo(todosLosGrupos())).toEqual([40, 41, 40, 40]);
    expect(totalGrupos(todosLosGrupos())).toBe(161);
  });

  it("reparte 85 básicas, 50 tácticas y 26 de equipo", () => {
    const porCategoria = Object.fromEntries(
      CATEGORIAS_MAZO.map((cat) => [cat.id, totalGrupos(cat.grupos)])
    );
    expect(porCategoria).toEqual({ basicas: 85, tacticas: 50, equipo: 26 });
  });

  it("no repite nombres de carta y todas tienen alguna copia", () => {
    const cartas = todosLosGrupos().flatMap((g) => g.cartas);
    const nombres = cartas.map((x) => x.nombre);
    expect(new Set(nombres).size).toBe(nombres.length);
    expect(cartas.every((x) => totalCarta(x) >= 1)).toBe(true);
  });
});
