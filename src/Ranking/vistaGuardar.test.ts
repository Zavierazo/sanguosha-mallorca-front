import { describe, expect, it } from "vitest";
import type { Session } from "@supabase/supabase-js";
import { vistaGuardar } from "./vistaGuardar";

const sesion = {} as Session;
const base = {
  configured: true,
  ready: true,
  session: sesion,
  isOrganiser: null as boolean | null,
  errorPermisos: null as string | null,
};

describe("vistaGuardar", () => {
  // Lo que protege: si un fallo de red al preguntar soy_organizador() se
  // tratara como "no", a un organizador se le diría que no está en la lista
  // y se le escondería el botón de guardar (pasó con useAuth el 2026-12-07).
  it("sin respuesta de permisos por un error no es 'no es organizador'", () => {
    expect(vistaGuardar({ ...base, errorPermisos: "red" })).toBe("errorPermisos");
    expect(vistaGuardar({ ...base })).toBe("comprobando");
    expect(vistaGuardar({ ...base, isOrganiser: false })).toBe("sinPermisos");
    expect(vistaGuardar({ ...base, isOrganiser: true })).toBe("bd");
  });

  // Sin sesión no hay nada que esperar: el texto es la única vía. Pero antes
  // de `ready` no se sabe si hay sesión, y enseñar ya el texto haría saltar la
  // pantalla a un organizador al llegar su sesión.
  it("sin sesión enseña el texto sólo cuando se sabe que no la hay", () => {
    expect(vistaGuardar({ ...base, session: null })).toBe("texto");
    expect(vistaGuardar({ ...base, session: null, ready: false })).toBe("comprobando");
  });

  it("sin Supabase configurado gana a todo", () => {
    expect(vistaGuardar({ ...base, configured: false, isOrganiser: true })).toBe(
      "sinConfigurar"
    );
  });
});
