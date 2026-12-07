import { describe, expect, it } from "vitest";
import { cartasDelCarrusel, parsearEstadoPanel } from "./estadoPanel";
import { siguienteEnCarrusel } from "./mesa";

/*
 * `mesaPanel-v2` (sessionStorage) dice qué hoja reabrir, en qué carta del
 * carrusel y qué cartas estaban ocultas al volver de una ficha. Lo que
 * protege: `vista` decide qué hoja se pinta y `carta` acaba dentro de un
 * selector CSS (`[data-excel-id="…"]` en RepartoAutomatico.tsx). Un valor de
 * otra versión o manipulado no puede abrir una hoja vacía ni hacer lanzar ese
 * selector.
 */
describe("parsearEstadoPanel", () => {
  const texto = (o: unknown) => JSON.stringify(o);

  it("acepta un estado válido de esta mesa", () => {
    expect(
      parsearEstadoPanel(texto({ mesaId: "m1", vista: "mio", carta: 42, ocultas: [7, 9] }), "m1")
    ).toEqual({ mesaId: "m1", vista: "mio", carta: 42, ocultas: [7, 9] });
    expect(
      parsearEstadoPanel(texto({ mesaId: "m1", vista: null, carta: null, ocultas: [] }), "m1")
    ).toEqual({ mesaId: "m1", vista: null, carta: null, ocultas: [] });
  });

  it("descarta el de otra mesa, una vista desconocida o una carta que no es un id", () => {
    const base = { mesaId: "m1", vista: "mio", carta: 1, ocultas: [] };
    expect(parsearEstadoPanel(texto({ ...base, mesaId: "m2" }), "m1")).toBeNull();
    expect(parsearEstadoPanel(texto({ ...base, vista: "ajustes" }), "m1")).toBeNull();
    for (const carta of ['1"]', "7", 1.5, 0, -3, undefined]) {
      expect(parsearEstadoPanel(texto({ ...base, carta }), "m1")).toBeNull();
    }
  });

  it("descarta unas ocultas que no son una lista de ids, y la v1 sin ellas", () => {
    const base = { mesaId: "m1", vista: "mio", carta: null };
    expect(parsearEstadoPanel(texto(base), "m1")).toBeNull();
    for (const ocultas of [null, "7", { 0: 7 }, [7, "8"], [1.5], [0]]) {
      expect(parsearEstadoPanel(texto({ ...base, ocultas }), "m1")).toBeNull();
    }
    expect(parsearEstadoPanel(texto({ ...base, ocultas: [3, 3, 4] }), "m1")?.ocultas).toEqual([3, 4]);
  });

  it("descarta lo que no es JSON o no es un objeto", () => {
    expect(parsearEstadoPanel("{roto", "m1")).toBeNull();
    expect(parsearEstadoPanel("null", "m1")).toBeNull();
    expect(parsearEstadoPanel(null, "m1")).toBeNull();
  });
});

/*
 * Ocultar cartas del carrusel. Lo que protege: que la carta elegida no
 * desaparezca (el jugador no vería qué ha elegido), que el carrusel nunca se
 * quede vacío (diría "No te ha tocado ninguna carta") y que el contador de
 * "Mostrar ocultas (N)" no cuente cartas que ya no están en la mano.
 */
describe("cartasDelCarrusel", () => {
  const mano = [1, 2, 3, 4, 5].map((excelId) => ({ personaje: { excelId } }));
  const ids = (cs: { personaje: { excelId: number } }[]) => cs.map((c) => c.personaje.excelId);

  it("quita las ocultas pero nunca la elegida, que tampoco se puede ocultar", () => {
    const r = cartasDelCarrusel(mano, [2, 3], 3);
    expect(ids(r.visibles)).toEqual([1, 3, 4, 5]);
    expect(r.numOcultas).toBe(1);
    expect(r.puedeOcultar(3)).toBe(false);
    expect(r.puedeOcultar(4)).toBe(true);
  });

  it("no deja ocultar la última carta a la vista", () => {
    const r = cartasDelCarrusel(mano, [1, 2, 3, 4], null);
    expect(ids(r.visibles)).toEqual([5]);
    expect(r.puedeOcultar(5)).toBe(false);
  });

  it("con todas las de la mano ocultas (la mano cambió), las enseña todas", () => {
    const r = cartasDelCarrusel(mano, [1, 2, 3, 4, 5], null);
    expect(ids(r.visibles)).toEqual([1, 2, 3, 4, 5]);
    expect(r.numOcultas).toBe(0);
  });

  it("no cuenta las ocultas que ya no están en la mano", () => {
    const r = cartasDelCarrusel(mano, [2, 99], null);
    expect(ids(r.visibles)).toEqual([1, 3, 4, 5]);
    expect(r.numOcultas).toBe(1);
  });

  /*
   * Acoplamiento con "Siguiente" de la ficha (MesaPage): CarruselMano manda
   * como lista las `visibles`, y siguienteEnCarrusel la recorre. Si una
   * oculta entrara en la lista, "Siguiente" la volvería a enseñar; y la última
   * carta vista (a la que vuelve el carrusel) tiene que estar a la vista.
   */
  it("Siguiente en la ficha recorre sólo las visibles, en bucle", () => {
    const visibles = ids(cartasDelCarrusel(mano, [2, 4], null).visibles);
    expect(visibles).toEqual([1, 3, 5]);
    expect(siguienteEnCarrusel(visibles, 1)).toBe(3);
    expect(siguienteEnCarrusel(visibles, 3)).toBe(5);
    expect(siguienteEnCarrusel(visibles, 5)).toBe(1);
  });
});
