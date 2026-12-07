import { describe, expect, it } from "vitest";
import { cartasDelMazo, mazoEfectivo, nombresDeMazos, type CartaDeMazo } from "./mazos";

const carta = (impreso?: string[], practicoOffline: string | null = null): CartaDeMazo => ({
  ...(impreso ? { impreso } : {}),
  practicoOffline,
});

describe("cartasDelMazo", () => {
  const catalogo = [
    carta(["Arcan"]),
    carta(["miquel", "ARCAN"]),
    carta(["Miquel"]),
    carta(["Arcan"], "No"),
    // El booleano False del Excel llega como texto "false": tampoco es práctica.
    carta(["Arcan"], "false"),
    carta(),
  ];

  it("con un mazo, sólo sus cartas prácticas offline, sin distinguir mayúsculas", () => {
    expect(cartasDelMazo(catalogo, " arcan ")).toEqual([catalogo[0], catalogo[1]]);
    expect(cartasDelMazo(catalogo, "MIQUEL")).toEqual([catalogo[1], catalogo[2]]);
  });

  // Decisión del cliente: "Todos" también quita las no prácticas offline.
  it("con Todos, todas las prácticas offline, también las de ningún mazo", () => {
    expect(cartasDelMazo(catalogo, null)).toEqual([catalogo[0], catalogo[1], catalogo[2], catalogo[5]]);
  });

  // El selector guarda sus sugerencias en caché por la identidad del array:
  // un array nuevo en cada render las volvería a ordenar en cada pulsación.
  it("devuelve siempre el mismo array para el mismo catálogo y mazo", () => {
    expect(cartasDelMazo(catalogo, "Arcan")).toBe(cartasDelMazo(catalogo, "arcan"));
    expect(cartasDelMazo(catalogo, null)).toBe(cartasDelMazo(catalogo, null));
    expect(cartasDelMazo([...catalogo], null)).not.toBe(cartasDelMazo(catalogo, null));
  });
});

describe("nombresDeMazos y mazoEfectivo", () => {
  const catalogo = [carta(["miquel"]), carta(["Arcan", "Miquel"]), carta()];

  it("cada mazo una vez, con la primera grafía, en orden alfabético", () => {
    expect(nombresDeMazos(catalogo)).toEqual(["Arcan", "miquel"]);
  });

  it("da el mazo con la grafía del catálogo, y Todos si no lo tiene", () => {
    expect(mazoEfectivo(catalogo, "ARCAN")).toEqual({ mazo: "Arcan", desconocido: false });
    expect(mazoEfectivo(catalogo, "Zatara")).toEqual({ mazo: null, desconocido: true });
    expect(mazoEfectivo(catalogo, null)).toEqual({ mazo: null, desconocido: false });
    // Sin catálogo no se puede comprobar: se conserva lo pedido.
    expect(mazoEfectivo(null, " Zatara ")).toEqual({ mazo: "Zatara", desconocido: false });
  });
});
