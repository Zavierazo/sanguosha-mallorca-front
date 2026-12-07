import { describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import {
  errorDeRpc,
  MesaRechazoError,
  MesaSinConexionError,
  MesaSinRespuestaError,
} from "./mesaCompartida";

/**
 * `errorDeRpc` decide qué le dice la Mesa al jugador cuando una RPC falla. Lo
 * que más importa: un fallo de red no puede salir como un rechazo de la BD.
 * Con "Confirmar" el rol, un rechazo enseña "avisa al host para que reinicie la
 * mesa", y con el móvil sin cobertura ese consejo es falso.
 *
 * Depende de la forma en que postgrest-js devuelve los errores, que no lanza:
 * un fallo de `fetch` llega como `{status: 0, error: {code: ""}}`, y un `raise
 * exception` de la BD con su SQLSTATE en `error.code`. Por eso los casos van
 * por el cliente real con un `fetch` falso: si una versión nueva de la
 * biblioteca cambia esa forma, estos tests fallan.
 */

type Fetch = typeof fetch;

/** El cliente de verdad, sin red: `fetch` es el que se le pase. */
const clienteCon = (falso: Fetch) =>
  createClient("https://ejemplo.supabase.co", "clave", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: falso },
  });

const respuestaJson = (status: number, cuerpo: unknown): Response =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "Content-Type": "application/json" },
  });

async function errorDe(falso: Fetch, abortado = false): Promise<Error> {
  const { error, status } = await clienteCon(falso).rpc("poner_rol" as never);
  expect(error).not.toBeNull();
  return errorDeRpc(error!, status, abortado);
}

describe("errorDeRpc", () => {
  it("sin conexión (fetch rechaza): MesaSinConexionError, en español", async () => {
    const e = await errorDe(() => Promise.reject(new TypeError("Failed to fetch")));
    expect(e).toBeInstanceOf(MesaSinConexionError);
    // Sigue siendo "no se sabe si llegó": quien ya mira MesaSinRespuestaError
    // lo trata igual.
    expect(e).toBeInstanceOf(MesaSinRespuestaError);
    expect(e).not.toBeInstanceOf(MesaRechazoError);
    expect(e.message).toMatch(/conexión/);
    expect(e.message).not.toMatch(/Failed to fetch/);
  });

  it("un raise exception de la BD: MesaRechazoError con su SQLSTATE y su mensaje", async () => {
    const mensaje = "Ya hay 2 rebeldes; en una mesa de 5 con 1 espía hay 2.";
    const e = await errorDe(() =>
      Promise.resolve(
        respuestaJson(400, { code: "22023", message: mensaje, details: null, hint: null })
      )
    );
    expect(e).toBeInstanceOf(MesaRechazoError);
    expect((e as MesaRechazoError).codigo).toBe("22023");
    expect(e.message).toBe(mensaje);
    expect(e).not.toBeInstanceOf(MesaSinRespuestaError);
  });

  it("un error propio de PostgREST (PGRST…) no es un rechazo de la mesa", async () => {
    const e = await errorDe(() =>
      Promise.resolve(
        respuestaJson(404, { code: "PGRST202", message: "Could not find the function" })
      )
    );
    expect(e).not.toBeInstanceOf(MesaRechazoError);
    expect(e).not.toBeInstanceOf(MesaSinRespuestaError);
    expect(e.message).toBe("Could not find the function");
  });

  it("con la señal agotada manda el tope, sea cual sea el error", () => {
    const e = errorDeRpc({ message: "TimeoutError: aborted", code: "" }, 0, true);
    expect(e).toBeInstanceOf(MesaSinRespuestaError);
    expect(e).not.toBeInstanceOf(MesaSinConexionError);
    expect(e.message).toMatch(/no ha respondido/);
  });
});
