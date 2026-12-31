import { describe, expect, it } from "vitest";
import type { DinastiaKw, PersonajeKw } from "./catalogoKw";
import {
  ELECCION_VACIA,
  RepartoKwError,
  cartaEnCarrusel,
  cartasPorJugador,
  dinastiasPermitidas,
  dosDinastiasAlAzar,
  elegirCarta,
  poolKw,
  puedeConfirmar,
  quitarCarta,
  repartirKw,
  tienePareja,
  varianteKw,
} from "./reglasKw";

const carta = (id: string, dinastias: DinastiaKw[], pack = "classic"): PersonajeKw => ({
  id,
  pack,
  dinastias,
  principal: { nombre: `P${id}`, imagen: `p_${id}.jpg` },
  ...(dinastias.length > 1 ? { invitado: { nombre: `K${id}`, imagen: `k_${id}.jpg` } } : {}),
});

const HUATUO = carta("QUN001", ["QUN", "WEI", "HAN", "WU", "SHU"]);
const LIUXIE = carta("HAN001", ["HAN", "QUN", "WEI"]);
const DIAOCHAN = carta("QUN003", ["QUN", "HAN"]);
const ZHANGRANG = carta("HAN004", ["HAN"]);
const CAOCAO = carta("WEI001", ["WEI", "HAN", "QUN"]);
const GUOJIA = carta("WEI006", ["WEI"]);
const LVMENG = carta("WU003", ["WU"], "otro");

/** Un aleatorio repetible. */
const semilla = (n: number) => () => {
  n = (n * 1103515245 + 12345) % 2 ** 31;
  return n / 2 ** 31;
};

describe("dinastías y pool", () => {
  it("un personaje de 3 dinastías con 2 baneadas sólo ofrece la que queda", () => {
    expect(dinastiasPermitidas(LIUXIE, ["HAN", "QUN"])).toEqual(["WEI"]);
  });

  it("un personaje con todas sus dinastías baneadas no entra en el pool", () => {
    const pool = poolKw([DIAOCHAN, LIUXIE, ZHANGRANG, LVMENG], ["classic"], ["QUN", "HAN"]);
    // Diaochan (QUN/HAN) y Zhang Rang (HAN) fuera; Lü Meng es de otro pack.
    expect(pool.map((p) => p.id)).toEqual(["HAN001"]);
  });

  it("la imagen 普将 con la dinastía principal y la 客将 con otra", () => {
    expect(varianteKw(LIUXIE, "HAN").imagen).toBe("p_HAN001.jpg");
    expect(varianteKw(LIUXIE, "WEI").imagen).toBe("k_HAN001.jpg");
    expect(varianteKw(ZHANGRANG, "HAN").imagen).toBe("p_HAN004.jpg");
  });
});

describe("repartirKw", () => {
  const pool = Array.from({ length: 30 }, (_, i) =>
    carta(`WEI${String(i + 1).padStart(3, "0")}`, [(["WEI", "WU", "SHU", "QUN"] as const)[i % 4]])
  );

  it("todas las manos del mismo tamaño y ninguna carta repetida entre ellas", () => {
    const manos = repartirKw(pool, 4, 7, ["HAN", "JIN"], semilla(1));
    expect(manos.map((m) => m.length)).toEqual([7, 7, 7, 7]);
    expect(new Set(manos.flat()).size).toBe(28);
  });

  it("sin cartas para todos, cada uno recibe disponibles / jugadores", () => {
    expect(cartasPorJugador(30, 10, 12)).toBe(3);
    const manos = repartirKw(pool, 10, 12, ["HAN", "JIN"], semilla(2));
    expect(manos.map((m) => m.length)).toEqual(Array(10).fill(3));
    expect(new Set(manos.flat()).size).toBe(30);
  });

  it("con menos de 5 cartas, cada mano sale con una pareja de la misma dinastía", () => {
    const porId = new Map(pool.map((p) => [p.id, p]));
    for (let s = 1; s <= 20; s++) {
      const manos = repartirKw(pool, 10, 12, ["HAN", "JIN"], semilla(s));
      for (const m of manos) {
        expect(tienePareja(m.map((id) => porId.get(id)!), ["HAN", "JIN"])).toBe(true);
      }
    }
  });

  it("menos de 2 por jugador, o sin forma de dar pareja a todos, no reparte", () => {
    expect(() => repartirKw(pool.slice(0, 9), 5, 12, [], semilla(3))).toThrow(RepartoKwError);
    // Cuatro cartas de cuatro dinastías: nunca hay pareja.
    expect(() => repartirKw(pool.slice(0, 4), 2, 5, ["HAN", "JIN"], semilla(4))).toThrow(
      /pareja/
    );
  });
});

describe("dosDinastiasAlAzar", () => {
  it("nunca da la misma dos veces", () => {
    const todas = ["HAN", "JIN", "WU", "SHU", "WEI", "QUN"] as const;
    for (let s = 1; s <= 200; s++) {
      const [a, b] = dosDinastiasAlAzar(todas, semilla(s));
      expect(a).not.toBe(b);
      expect(todas).toContain(a);
      expect(todas).toContain(b);
    }
  });
});

describe("la elección de dos cartas", () => {
  const ban: DinastiaKw[] = ["JIN", "SHU"];

  it("la segunda carta tiene que tener la dinastía de la primera", () => {
    let e = elegirCarta(ELECCION_VACIA, HUATUO, "WEI", ban);
    expect(e).toEqual({ cartas: ["QUN001"], dinastia: "WEI" });
    expect(elegirCarta(e, DIAOCHAN, "QUN", ban)).toBe(e);
    // Diaochan no puede ser WEI: deshabilitada.
    expect(cartaEnCarrusel(DIAOCHAN, ban, e, null)).toMatchObject({ elegible: false });
    // Cao Cao sí, y se le fija WEI aunque se le hubiera puesto otra.
    expect(cartaEnCarrusel(CAOCAO, ban, e, "HAN")).toEqual({
      dinastia: "WEI",
      opciones: ["WEI"],
      elegida: false,
      elegible: true,
    });
    e = elegirCarta(e, CAOCAO, "WEI", ban);
    expect(puedeConfirmar(e)).toBe(true);
    // Llena: no entra una tercera.
    expect(elegirCarta(e, GUOJIA, "WEI", ban)).toBe(e);
    expect(cartaEnCarrusel(GUOJIA, ban, e, null).elegible).toBe(false);
  });

  it("deseleccionar la primera deja la segunda a la izquierda; sin ninguna, la dinastía se libera", () => {
    let e = elegirCarta(elegirCarta(ELECCION_VACIA, HUATUO, "WEI", ban), GUOJIA, "WEI", ban);
    e = quitarCarta(e, "QUN001");
    expect(e).toEqual({ cartas: ["WEI006"], dinastia: "WEI" });
    expect(puedeConfirmar(e)).toBe(false);
    e = quitarCarta(e, "WEI006");
    expect(e).toEqual({ cartas: [], dinastia: null });
    expect(cartaEnCarrusel(HUATUO, ban, e, "WU")).toMatchObject({
      dinastia: "WU",
      opciones: ["QUN", "WEI", "HAN", "WU"],
    });
  });

  it("no se elige una dinastía baneada ni la misma carta dos veces", () => {
    expect(elegirCarta(ELECCION_VACIA, HUATUO, "SHU", ban)).toBe(ELECCION_VACIA);
    const e = elegirCarta(ELECCION_VACIA, GUOJIA, "WEI", ban);
    expect(elegirCarta(e, GUOJIA, "WEI", ban)).toBe(e);
    // Una vista con una dinastía baneada cae en la primera permitida.
    expect(cartaEnCarrusel(HUATUO, ban, ELECCION_VACIA, "SHU").dinastia).toBe("QUN");
  });
});
