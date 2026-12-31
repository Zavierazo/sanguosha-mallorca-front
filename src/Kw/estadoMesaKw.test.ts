import { describe, expect, it } from "vitest";
import {
  MesaRechazoError,
  MesaSinConexionError,
  MesaSinRespuestaError,
} from "../supabase/mesaCompartida";
import { mensajeErrorKw, parsearMesaKw, parsearMiAsientoKw } from "./estadoMesaKw";
import { RepartoKwError } from "./reglasKw";
import { TEXTOS_KW } from "./textosKw";

/** La forma de leer_mesa_kw (script 46; la fija test\ensayo_46_mesas_kw.sql). */
const MESA = {
  id: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  canal: "1b4e28ba-2fa1-11d2-883f-0016d3cca427",
  version: 4,
  idioma: "yue",
  jugadores: 2,
  cartas_pedidas: 5,
  cartas: 5,
  baneadas: ["HAN", "JIN"],
  packs: ["classic"],
  expira: "2026-12-31T00:00:00+00:00",
  asientos: [
    { posicion: 0, ocupado: true, con_clave: true, confirmado: false },
    { posicion: 1, ocupado: false, con_clave: false, confirmado: false },
  ],
};

describe("parsearMesaKw", () => {
  it("lee la mesa de la BD", () => {
    expect(parsearMesaKw(MESA)).toMatchObject({
      idioma: "yue",
      cartasPedidas: 5,
      baneadas: ["HAN", "JIN"],
      asientos: [{ posicion: 0, ocupado: true, conClave: true, confirmado: false }, {}],
    });
    expect(parsearMesaKw(null)).toBeNull();
  });

  it.each([
    ["un idioma desconocido", { ...MESA, idioma: "fr" }],
    ["una dinastía desconocida", { ...MESA, baneadas: ["HAN", "LE"] }],
    ["menos asientos que jugadores", { ...MESA, asientos: [MESA.asientos[0]] }],
    ["los asientos desordenados", { ...MESA, asientos: [MESA.asientos[1], MESA.asientos[0]] }],
    ["un asiento sin con_clave", { ...MESA, asientos: [{ posicion: 0, ocupado: true, confirmado: false }, MESA.asientos[1]] }],
  ])("rechaza %s", (_caso, crudo) => {
    expect(() => parsearMesaKw(crudo)).toThrow(/recarga/);
  });
});

describe("parsearMiAsientoKw", () => {
  it("sin confirmar, confirmado y liberado (null)", () => {
    expect(parsearMiAsientoKw({ mano: ["WEI001", "WU001"], elegidas: null, dinastia: null })).toEqual({
      mano: ["WEI001", "WU001"],
      elegidas: null,
      dinastia: null,
    });
    expect(
      parsearMiAsientoKw({ mano: ["WEI001", "WEI002"], elegidas: ["WEI002", "WEI001"], dinastia: "WEI" })
    ).toEqual({ mano: ["WEI001", "WEI002"], elegidas: ["WEI002", "WEI001"], dinastia: "WEI" });
    expect(parsearMiAsientoKw(null)).toBeNull();
  });

  it("rechaza una elección a medias", () => {
    expect(() =>
      parsearMiAsientoKw({ mano: ["WEI001"], elegidas: ["WEI001"], dinastia: "WEI" })
    ).toThrow();
    expect(() => parsearMiAsientoKw({ mano: ["WEI001"], elegidas: null, dinastia: "WEI" })).toThrow();
  });
});

describe("mensajeErrorKw", () => {
  const t = TEXTOS_KW.en;

  it("el mismo 23505 es asiento ocupado al entrar y ya confirmado al confirmar", () => {
    const e = new MesaRechazoError("Ese asiento ya está ocupado.", "23505");
    expect(mensajeErrorKw(e, t, "entrar")).toBe(t.errAsientoOcupado);
    expect(mensajeErrorKw(e, t, "confirmar")).toBe(t.errYaConfirmado);
  });

  it("traduce los SQLSTATE del script 46 en vez de enseñar el texto en español", () => {
    expect(mensajeErrorKw(new MesaRechazoError("Contraseña incorrecta.", "28P01"), t, "entrar")).toBe(t.errClave);
    expect(mensajeErrorKw(new MesaRechazoError("x", "42501"), t, "confirmar")).toBe(t.errFueraDelAsiento);
    expect(mensajeErrorKw(new MesaRechazoError("x", "P0002"), t, "liberar")).toBe(t.noExiste);
    expect(mensajeErrorKw(new MesaRechazoError("x", "54000"), t, "crear")).toBe(t.errDemasiadas);
    expect(mensajeErrorKw(new MesaRechazoError("Dinastía no válida.", "22023"), t, "confirmar")).toBe(
      t.errRechazo("Dinastía no válida.")
    );
  });

  it("sin conexión no sale como «sin respuesta» (es su subclase)", () => {
    expect(mensajeErrorKw(new MesaSinConexionError("x"), t, "leer")).toBe(t.errSinConexion);
    expect(mensajeErrorKw(new MesaSinRespuestaError("x"), t, "leer")).toBe(t.errSinRespuesta);
    expect(mensajeErrorKw(new RepartoKwError("sinPareja"), t, "crear")).toBe(t.sinPareja);
  });
});
