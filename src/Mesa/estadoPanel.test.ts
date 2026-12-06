import { describe, expect, it } from "vitest";
import { parsearEstadoPanel } from "./estadoPanel";

/*
 * `mesaPanel-v1` (sessionStorage) dice qué hoja reabrir y en qué carta del
 * carrusel al volver de una ficha. Lo que protege: `vista` decide qué hoja se
 * pinta y `carta` acaba dentro de un selector CSS (`[data-excel-id="…"]` en
 * RepartoAutomatico.tsx). Un valor de otra versión o manipulado no puede abrir
 * una hoja vacía ni hacer lanzar ese selector.
 */
describe("parsearEstadoPanel", () => {
  const texto = (o: unknown) => JSON.stringify(o);

  it("acepta un estado válido de esta mesa", () => {
    expect(parsearEstadoPanel(texto({ mesaId: "m1", vista: "mio", carta: 42 }), "m1")).toEqual({
      mesaId: "m1",
      vista: "mio",
      carta: 42,
    });
    expect(parsearEstadoPanel(texto({ mesaId: "m1", vista: null, carta: null }), "m1")).toEqual({
      mesaId: "m1",
      vista: null,
      carta: null,
    });
  });

  it("descarta el de otra mesa, una vista desconocida o una carta que no es un id", () => {
    expect(parsearEstadoPanel(texto({ mesaId: "m2", vista: "mio", carta: 1 }), "m1")).toBeNull();
    expect(parsearEstadoPanel(texto({ mesaId: "m1", vista: "ajustes", carta: 1 }), "m1")).toBeNull();
    for (const carta of ['1"]', "7", 1.5, 0, -3, undefined]) {
      expect(parsearEstadoPanel(texto({ mesaId: "m1", vista: "mio", carta }), "m1")).toBeNull();
    }
  });

  it("descarta lo que no es JSON o no es un objeto", () => {
    expect(parsearEstadoPanel("{roto", "m1")).toBeNull();
    expect(parsearEstadoPanel("null", "m1")).toBeNull();
    expect(parsearEstadoPanel(null, "m1")).toBeNull();
  });
});
