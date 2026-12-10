import { describe, expect, it } from "vitest";
import {
  accionPausa,
  colorAro,
  faseTemporizador,
  finDelPitido,
  fraccionAro,
  mejorMuestra,
  muestraReloj,
  opcionesTemporizador,
  predecir,
  restanteMs,
  segundosVisibles,
  temporizadorParado,
  type EstadoTemporizador,
} from "./temporizador";

const T0 = 1_800_000_000_000;
const MARCA = "6f1c2c7e-1b2a-4c3d-9e8f-0123456789ab";
const visibles = (e: EstadoTemporizador, ahora: number) => segundosVisibles(restanteMs(e, ahora));

describe("la cuenta, con la hora del servidor", () => {
  // Lo que pidió el cliente: el aviso llega tarde a los demás móviles y aun
  // así todos marcan lo mismo, porque la BD guarda la hora de fin.
  it("un móvil al que el reinicio llega 2 s tarde empieza en 43, no en 45", () => {
    const corriendo = predecir(temporizadorParado(45), "reiniciar", T0, MARCA);
    expect(visibles(corriendo, T0)).toBe(45);
    expect(visibles(corriendo, T0 + 2000)).toBe(43);
    expect(faseTemporizador(corriendo, T0 + 2000)).toBe("corriendo");
  });

  it("parada enseña la duración, también si la cambian", () => {
    expect(visibles(temporizadorParado(45), T0)).toBe(45);
    expect(visibles({ ...temporizadorParado(45), duracionS: 30 }, T0)).toBe(30);
    expect(fraccionAro(temporizadorParado(30), T0)).toBe(1);
  });

  it("cambiar la duración no mueve una cuenta en marcha", () => {
    const corriendo = predecir(temporizadorParado(45), "reiniciar", T0, MARCA);
    const otraDuracion = { ...corriendo, duracionS: 30 };
    expect(visibles(otraDuracion, T0 + 5000)).toBe(40);
    // Queda más que la duración nueva: el aro sale entero hasta bajar de ella.
    expect(fraccionAro(otraDuracion, T0 + 5000)).toBe(1);
    expect(fraccionAro(otraDuracion, T0 + 30_000)).toBeCloseTo(0.5);
  });

  it("44,2 s se ven como 45, y al acabar se queda en 0 con el aro vacío", () => {
    const corriendo = predecir(temporizadorParado(45), "reiniciar", T0, MARCA);
    expect(visibles(corriendo, T0 + 800)).toBe(45);
    expect(visibles(corriendo, T0 + 44_999)).toBe(1);
    expect(faseTemporizador(corriendo, T0 + 45_000)).toBe("terminado");
    expect(visibles(corriendo, T0 + 60_000)).toBe(0);
    expect(fraccionAro(corriendo, T0 + 60_000)).toBe(0);
  });
});

// Las mismas reglas que mover_temporizador (BD/migration/pg/36): si se
// separan, el móvil que pulsa enseña una cosa y los demás otra.
describe("predecir, como mover_temporizador", () => {
  const parado = temporizadorParado(45);
  const corriendo = predecir(parado, "reiniciar", T0, MARCA);

  it("pausa y continuar conservan lo que quedaba", () => {
    const pausado = predecir(corriendo, "pausar", T0 + 10_000, "");
    expect(faseTemporizador(pausado, T0 + 99_000)).toBe("pausado");
    expect(visibles(pausado, T0 + 99_000)).toBe(35);
    const otraVez = predecir(pausado, "continuar", T0 + 99_000, "");
    expect(visibles(otraVez, T0 + 99_000)).toBe(35);
    expect(visibles(otraVez, T0 + 104_000)).toBe(30);
    // La marca sigue siendo la del reinicio: el que reinició sigue pitando.
    expect(otraVez.marca).toBe(MARCA);
  });

  it("lo que no cambia nada devuelve el mismo estado", () => {
    expect(predecir(parado, "pausar", T0, "")).toBe(parado);
    expect(predecir(parado, "continuar", T0, "")).toBe(parado);
    expect(predecir(corriendo, "continuar", T0 + 1000, "")).toBe(corriendo);
    // Acabada: pausar no la resucita.
    expect(predecir(corriendo, "pausar", T0 + 50_000, "")).toBe(corriendo);
  });

  it("reiniciar empieza desde la duración, también en pausa o acabada", () => {
    const pausado = predecir(corriendo, "pausar", T0 + 10_000, "");
    const otra = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
    const desdePausa = predecir(pausado, "reiniciar", T0 + 20_000, otra);
    expect(visibles(desdePausa, T0 + 20_000)).toBe(45);
    expect(desdePausa).toMatchObject({ restanteMs: null, marca: otra });
    expect(visibles(predecir(corriendo, "reiniciar", T0 + 90_000, MARCA), T0 + 90_000)).toBe(45);
  });

  it("el botón de la izquierda pausa si corre y continúa si está en pausa", () => {
    expect(accionPausa("corriendo")).toBe("pausar");
    expect(accionPausa("pausado")).toBe("continuar");
    expect(accionPausa("parado")).toBeNull();
    expect(accionPausa("terminado")).toBeNull();
  });
});

describe("colorAro", () => {
  it("verde por encima de 15, amarillo de 15 a 6 y rojo de 5 a 0", () => {
    expect(colorAro(16)).toBe("verde");
    expect(colorAro(15)).toBe("amarillo");
    expect(colorAro(6)).toBe("amarillo");
    expect(colorAro(5)).toBe("rojo");
    expect(colorAro(0)).toBe("rojo");
  });
});

describe("el reloj del móvil", () => {
  it("corrige un reloj adelantado y uno atrasado", () => {
    // Pide a las 1000 (hora local) y recibe a las 1200: el servidor la tomó
    // hacia las 1100 locales.
    expect(muestraReloj(1000, 1200, 1100 - 5000)).toEqual({ desfaseMs: -5000, idaVueltaMs: 200 });
    expect(muestraReloj(1000, 1200, 1100 + 3000).desfaseMs).toBe(3000);
  });

  it("se queda con la medida más precisa (menos ida y vuelta)", () => {
    const buena = { desfaseMs: 3000, idaVueltaMs: 100 };
    const lenta = { desfaseMs: 3300, idaVueltaMs: 900 };
    expect(mejorMuestra(null, lenta)).toBe(lenta);
    expect(mejorMuestra(buena, lenta)).toBe(buena);
    expect(mejorMuestra(lenta, buena)).toBe(buena);
  });

  it("si el reloj del móvil cambia, la medida vieja deja de valer", () => {
    const buena = { desfaseMs: 3000, idaVueltaMs: 100 };
    const trasPonerEnHora = { desfaseMs: 0, idaVueltaMs: 400 };
    expect(mejorMuestra(buena, trasPonerEnHora)).toBe(trasPonerEnHora);
  });
});

describe("finDelPitido", () => {
  const corriendo = predecir(temporizadorParado(45), "reiniciar", T0, MARCA);

  it("sólo pita el móvil del último reinicio, con la cuenta corriendo", () => {
    expect(finDelPitido(corriendo, MARCA)).toBe(T0 + 45_000);
    expect(finDelPitido(corriendo, null)).toBeNull();
    expect(finDelPitido(corriendo, "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d")).toBeNull();
    expect(finDelPitido(predecir(corriendo, "pausar", T0 + 1000, ""), MARCA)).toBeNull();
  });
});

describe("opcionesTemporizador", () => {
  it("30, 35, 40 y 45, más la de la mesa si es otra", () => {
    expect(opcionesTemporizador(45)).toEqual([30, 35, 40, 45]);
    expect(opcionesTemporizador(20)).toEqual([20, 30, 35, 40, 45]);
    expect(opcionesTemporizador(60)).toEqual([30, 35, 40, 45, 60]);
  });
});
