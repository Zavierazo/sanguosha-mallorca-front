import { describe, expect, it } from "vitest";
import { faseCargaMesa } from "./cargaMesa";

/*
 * La fase bloquea "Siguiente ronda" y "Guardar sesión". Lo que hay que vigilar
 * es que toda espera termine: si una rama que hoy devuelve null pasara a
 * devolver una fase, el host no podría apuntar la ronda sin recargar.
 */
const base = {
  hayMesa: true,
  cargando: false,
  error: null,
  excelIdsMesa: { Arcan: 4 },
  hayCatalogo: true,
  catalogoFallido: false,
};

describe("faseCargaMesa", () => {
  it("sin mesa no hay nada que esperar", () => {
    expect(
      faseCargaMesa({ ...base, hayMesa: false, cargando: true, excelIdsMesa: null })
    ).toBeNull();
  });

  it("espera la mesa mientras se lee y antes de la primera lectura", () => {
    expect(faseCargaMesa({ ...base, cargando: true })).toBe("mesa");
    expect(faseCargaMesa({ ...base, excelIdsMesa: null })).toBe("mesa");
  });

  it("deja de esperar si la mesa falla, aunque no se haya leído nunca", () => {
    expect(faseCargaMesa({ ...base, error: "x", excelIdsMesa: null })).toBeNull();
  });

  it("espera la lista de personajes sólo si la mesa trae cartas", () => {
    const sinLista = { ...base, hayCatalogo: false };
    expect(faseCargaMesa(sinLista)).toBe("personajes");
    expect(faseCargaMesa({ ...sinLista, excelIdsMesa: {} })).toBeNull();
  });

  it("deja de esperar la lista si su descarga ha fallado", () => {
    expect(
      faseCargaMesa({ ...base, hayCatalogo: false, catalogoFallido: true })
    ).toBeNull();
  });

  it("con la mesa leída y la lista cargada, nada", () => {
    expect(faseCargaMesa(base)).toBeNull();
  });
});
