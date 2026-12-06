import { afterEach, describe, expect, it, vi } from "vitest";
import { leerConReintento, llamarRpcConTope, TimeoutLecturaError } from "./index";

/*
 * Lo que protegen estos tests: las pantallas de estadísticas cuentan con que
 * una lectura colgada acabe en error (y no en "Cargando…" para siempre) y con
 * que ese error no se reintente.
 *
 * Las dos trampas:
 *   - El aborto por tope NO lanza en postgrest-js: llega como `error`, y se
 *     reconoce por `signal.aborted`. AbortSignal.timeout da un TimeoutError, no
 *     un AbortError, así que mirar el nombre del error fallaría en silencio.
 *   - TimeoutLecturaError no se reintenta: esperar otros 10 s sólo retrasa el
 *     aviso.
 */

const sinEspera = () => Promise.resolve();

afterEach(() => {
  vi.restoreAllMocks();
});

describe("leerConReintento", () => {
  it("reintenta una vez un error normal y devuelve el dato del segundo intento", async () => {
    const llamada = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("57014"))
      .mockResolvedValueOnce("ok");
    vi.spyOn(console, "warn").mockImplementation(() => {});

    await expect(leerConReintento("prueba", llamada, sinEspera)).resolves.toBe("ok");
    expect(llamada).toHaveBeenCalledTimes(2);
  });

  it("si fallan los dos intentos, lanza el último error", async () => {
    const llamada = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("primero"))
      .mockRejectedValueOnce(new Error("segundo"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(leerConReintento("prueba", llamada, sinEspera)).rejects.toThrow("segundo");
    expect(llamada).toHaveBeenCalledTimes(2);
  });

  it("no reintenta el tope de tiempo", async () => {
    const llamada = vi
      .fn<() => Promise<string>>()
      .mockRejectedValue(new TimeoutLecturaError());
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(leerConReintento("prueba", llamada, sinEspera)).rejects.toBeInstanceOf(
      TimeoutLecturaError
    );
    expect(llamada).toHaveBeenCalledTimes(1);
  });
});

describe("llamarRpcConTope", () => {
  it("convierte un error con la señal abortada en TimeoutLecturaError", async () => {
    // AbortSignal.timeout tardaría 10 s de verdad: se sustituye por una señal
    // que se aborta a mano, con el mismo motivo que da el navegador.
    const control = new AbortController();
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(control.signal);

    const resultado = llamarRpcConTope<number[]>(async () => {
      control.abort(new DOMException("The operation was aborted due to timeout", "TimeoutError"));
      return {
        data: null,
        error: { message: "TimeoutError: The operation was aborted due to timeout" },
      };
    });

    await expect(resultado).rejects.toBeInstanceOf(TimeoutLecturaError);
  });

  it("un error sin aborto se lanza con su mensaje y no como tope", async () => {
    const resultado = llamarRpcConTope<number[]>(async () => ({
      data: null,
      error: { message: "canceling statement due to statement timeout" },
    }));

    await expect(resultado).rejects.toThrow("canceling statement due to statement timeout");
    await expect(resultado).rejects.not.toBeInstanceOf(TimeoutLecturaError);
  });

  it("sin error devuelve los datos", async () => {
    await expect(llamarRpcConTope(async () => ({ data: [1, 2], error: null }))).resolves.toEqual([
      1, 2,
    ]);
  });
});
