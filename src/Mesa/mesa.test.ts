import { describe, expect, it } from "vitest";
import type { AsientoMesa } from "./mesa";
import {
  anteriorEnCarrusel,
  anteriorExcelIdFicha,
  crearSearchFicha,
  FORMA_MESA_HORIZONTAL,
  FORMA_MESA_VERTICAL,
  leerCarruselDeEstado,
  leerExcelIdFicha,
  posicionAsiento,
  quitarExcelIdFicha,
  siguienteEnCarrusel,
  siguienteExcelIdFicha,
} from "./mesa";

describe("posiciones y ficha de la mesa", () => {
  it("añade y elimina la ficha abierta sin tocar el id de la mesa", () => {
    const search = "?m=6f1c2c7e-1b2a-4c3d-9e8f-0123456789ab";
    const fichaSearch = crearSearchFicha(search, 12);

    expect(leerExcelIdFicha(fichaSearch)).toBe(12);
    expect(quitarExcelIdFicha(fichaSearch)).toBe(search);
    expect(leerExcelIdFicha("?ficha=abc")).toBeNull();
    expect(leerExcelIdFicha("?ficha=0")).toBeNull();
  });

  it("coloca al primer jugador arriba y continúa en sentido antihorario", () => {
    const primero = posicionAsiento(0, 10);
    const segundo = posicionAsiento(1, 10);
    const tercero = posicionAsiento(2, 10);
    const opuesto = posicionAsiento(5, 10);

    expect(primero.x).toBeCloseTo(50);
    expect(primero.y).toBeCloseTo(0);
    expect(segundo.x).toBeLessThan(50);
    expect(segundo.y).toBeLessThan(50);
    expect(tercero.x).toBeLessThan(segundo.x);
    expect(tercero.y).toBeGreaterThan(segundo.y);
    expect(opuesto.y).toBeCloseTo(100);
  });

  it("coloca al jugador elegido abajo, al siguiente a su derecha y al anterior a su izquierda", () => {
    const total = 5;
    const abajo = posicionAsiento(2, total, 2);
    const derecha = posicionAsiento(3, total, 2);
    const izquierda = posicionAsiento(1, total, 2);

    expect(abajo.x).toBeCloseTo(50);
    expect(abajo.y).toBeCloseTo(100);
    expect(derecha.x).toBeGreaterThan(50);
    expect(izquierda.x).toBeLessThan(50);
  });

  // Invariante que liga mesa.ts con TableroMesa: x e y son % del tablero Y del propio
  // asiento (left/top + translate(-x%, -y%)), así que 0 y 100 son "pegado al
  // borde". Si algo se saliera de [0, 100], el asiento quedaría fuera del tablero.
  it.each([
    ["vertical", FORMA_MESA_VERTICAL],
    ["horizontal", FORMA_MESA_HORIZONTAL],
  ])("deja todos los asientos dentro del tablero (%s)", (_nombre, forma) => {
    for (let total = 4; total <= 10; total++) {
      for (let i = 0; i < total; i++) {
        const { x, y } = posicionAsiento(i, total, null, forma);
        expect(x).toBeGreaterThanOrEqual(-1e-9);
        expect(x).toBeLessThanOrEqual(100 + 1e-9);
        expect(y).toBeGreaterThanOrEqual(-1e-9);
        expect(y).toBeLessThanOrEqual(100 + 1e-9);
      }
    }
  });

  it("pega a los bordes del tablero los asientos de los extremos", () => {
    // Con 4 jugadores hay uno justo en cada punto cardinal.
    const posiciones = [0, 1, 2, 3].map((i) => posicionAsiento(i, 4));
    expect(Math.min(...posiciones.map((p) => p.x))).toBeCloseTo(0);
    expect(Math.max(...posiciones.map((p) => p.x))).toBeCloseTo(100);
    expect(Math.min(...posiciones.map((p) => p.y))).toBeCloseTo(0);
    expect(Math.max(...posiciones.map((p) => p.y))).toBeCloseTo(100);
  });

  it("acerca a las esquinas a los asientos en diagonal en vertical (forma más cuadrada que una elipse)", () => {
    const elipse = { exponenteX: 1, exponenteY: 1 };
    const cuadrada = posicionAsiento(1, 10, null, FORMA_MESA_VERTICAL);
    const redonda = posicionAsiento(1, 10, null, elipse);

    expect(Math.abs(cuadrada.x - 50)).toBeGreaterThan(Math.abs(redonda.x - 50));
    expect(cuadrada.y).toBeCloseTo(redonda.y);
  });

  it("en horizontal separa en vertical los dos asientos de cada lateral con 10 jugadores", () => {
    // Los de ±18° comparten columna: sólo se pisan si no hay distancia vertical.
    const separacion = (forma: typeof FORMA_MESA_HORIZONTAL) =>
      Math.abs(
        posicionAsiento(2, 10, null, forma).y - posicionAsiento(3, 10, null, forma).y
      );

    expect(separacion(FORMA_MESA_HORIZONTAL)).toBeGreaterThan(
      separacion({ exponenteX: 1, exponenteY: 1 })
    );
  });
});

describe("siguienteExcelIdFicha (navegación circular entre personajes de la mesa)", () => {
  const mesa = (filas: (number | null)[]): AsientoMesa[] =>
    filas.map((excelIdPersonaje, indice) => ({
      jugadorId: `J${indice}`,
      excelIdPersonaje,
      estado: excelIdPersonaje === null ? "pendiente" : "carta",
      dinastia: null,
      esRey: indice === 0,
      muerto: false,
    }));

  it("avanza al asiento siguiente en el orden de la mesa", () => {
    expect(siguienteExcelIdFicha(mesa([10, 20, 30, 40, 50]), 20)).toBe(30);
  });

  it("vuelve al primero cuando está en el último (circular)", () => {
    expect(siguienteExcelIdFicha(mesa([10, 20, 30, 40, 50]), 50)).toBe(10);
  });

  it("salta los asientos sin personaje (excelIdPersonaje null)", () => {
    expect(siguienteExcelIdFicha(mesa([10, null, null, 40, 50]), 10)).toBe(40);
  });

  it("salta nulos también al dar la vuelta circular", () => {
    expect(siguienteExcelIdFicha(mesa([10, 20, null, null, 50]), 50)).toBe(10);
  });

  it("devuelve null cuando sólo hay un asiento con personaje", () => {
    // Invariante: sin otro personaje al que ir, no se renderiza el botón.
    expect(siguienteExcelIdFicha(mesa([null, 20, null, null, null]), 20)).toBeNull();
  });

  it("devuelve null cuando la fila actual no está en la mesa", () => {
    expect(siguienteExcelIdFicha(mesa([10, 20, 30, 40, 50]), 999)).toBeNull();
  });

  it("salta al otro asiento cuando el personaje está duplicado y no se queda clavado", () => {
    // Dos jugadores con la carta 20: partir del primero debe llevar al segundo,
    // no devolver la propia carta como si no hubiera a dónde ir.
    const siguiente = siguienteExcelIdFicha(mesa([20, 20, null, null, null]), 20);
    expect(siguiente).toBe(20);
  });

  it("Anterior retrocede saltando los asientos sin carta y desde el primero va al último", () => {
    expect(anteriorExcelIdFicha(mesa([10, null, 30, null, 50]), 30)).toBe(10);
    expect(anteriorExcelIdFicha(mesa([10, 20, null, 40, null]), 10)).toBe(40);
    expect(anteriorExcelIdFicha(mesa([null, 20, null, null, null]), 20)).toBeNull();
    expect(anteriorExcelIdFicha(mesa([10, 20, 30]), 999)).toBeNull();
  });

  /*
   * La ficha pinta "←" y "→" con la misma condición: los dos recorren en
   * círculo, así que hay anterior si y sólo si hay siguiente, y uno deshace
   * el otro. Si alguien cambia uno de los dos recorridos (p. ej. que deje de
   * dar la vuelta), la ficha enseñaría un botón que no lleva a ningún sitio.
   */
  it("Anterior deshace Siguiente y existe exactamente cuando existe Siguiente", () => {
    const mesas = [
      mesa([10, 20, 30, 40, 50]),
      mesa([10, null, null, 40, 50]),
      mesa([null, 20, null, null, 50]),
      mesa([null, 20, null, null, null]),
    ];
    for (const asientos of mesas) {
      for (const { excelIdPersonaje } of asientos) {
        if (excelIdPersonaje === null) continue;
        const siguiente = siguienteExcelIdFicha(asientos, excelIdPersonaje);
        const anterior = anteriorExcelIdFicha(asientos, excelIdPersonaje);
        expect(anterior === null).toBe(siguiente === null);
        if (siguiente !== null) {
          expect(anteriorExcelIdFicha(asientos, siguiente)).toBe(excelIdPersonaje);
        }
      }
    }
  });
});

/*
 * "Siguiente" en una ficha abierta desde el carrusel de la mesa automática
 * recorre esas cartas en bucle. La lista viaja en `history.state`, que
 * sobrevive a recargas y puede venir de otra versión de la web: lo que no
 * encaje debe dar null para que MesaPage vuelva a recorrer la mesa, y nunca
 * un id que acabe en `?ficha=`.
 */
describe("siguiente carta del carrusel", () => {
  it("avanza en el orden del carrusel y desde la última vuelve a la primera", () => {
    expect(siguienteEnCarrusel([5, 8, 3], 5)).toBe(8);
    expect(siguienteEnCarrusel([5, 8, 3], 3)).toBe(5);
  });

  it("con una sola carta no hay siguiente (no sale el botón)", () => {
    expect(siguienteEnCarrusel([5], 5)).toBeNull();
  });

  it("con la carta abierta fuera de la lista, null: se recorre la mesa", () => {
    expect(siguienteEnCarrusel([5, 8, 3], 9)).toBeNull();
    expect(anteriorEnCarrusel([5, 8, 3], 9)).toBeNull();
  });

  it("Anterior retrocede en el carrusel, desde la primera va a la última y deshace Siguiente", () => {
    expect(anteriorEnCarrusel([5, 8, 3], 8)).toBe(5);
    expect(anteriorEnCarrusel([5, 8, 3], 5)).toBe(3);
    expect(anteriorEnCarrusel([5], 5)).toBeNull();
    for (const id of [5, 8, 3]) {
      expect(anteriorEnCarrusel([5, 8, 3], siguienteEnCarrusel([5, 8, 3], id)!)).toBe(id);
    }
  });

  it("lee la lista del estado de la navegación sin repetidos", () => {
    expect(leerCarruselDeEstado({ desdeMesa: true, carrusel: [5, 8, 5, 3] })).toEqual([5, 8, 3]);
  });

  it("descarta un estado sin lista o con algo que no es un id", () => {
    for (const estado of [null, "x", { desdeMesa: true }, { carrusel: "5,8" }, { carrusel: { 0: 5 } }]) {
      expect(leerCarruselDeEstado(estado)).toBeNull();
    }
    for (const malo of ["7", 1.5, 0, -2, null]) {
      expect(leerCarruselDeEstado({ carrusel: [5, malo] })).toBeNull();
    }
  });
});
