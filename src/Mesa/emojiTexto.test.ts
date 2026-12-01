import { describe, expect, it } from "vitest";
import { contieneManoEmoji, trocearMano } from "./emojiTexto";

// Protege el acoplamiento Excel (🖐 con o sin FE0F/FE0E) ↔ icono SVG de la ficha:
// si el selector se quedara en el texto, saldría un cuadrado o un hueco al lado.
describe("trocearMano", () => {
  it("separa la mano y se come el selector FE0F", () => {
    expect(trocearMano("a \u{1F590}\uFE0F b")).toEqual([
      { mano: false, texto: "a " },
      { mano: true, texto: "\u{1F590}\uFE0F" },
      { mano: false, texto: " b" },
    ]);
  });
  it("acepta la mano sin selector o con FE0E", () => {
    expect(trocearMano("\u{1F590}")).toEqual([{ mano: true, texto: "\u{1F590}" }]);
    expect(trocearMano("\u{1F590}\uFE0E")).toHaveLength(1);
  });
  it("varias manos seguidas", () => {
    const t = trocearMano("\u{1F590}\uFE0F\u{1F590}\uFE0F");
    expect(t.filter((x) => x.mano)).toHaveLength(2);
  });
  it("no toca otros emojis ni texto normal", () => {
    expect(trocearMano("✋\uFE0F skill")).toEqual([{ mano: false, texto: "✋\uFE0F skill" }]);
    expect(trocearMano("")).toEqual([]);
  });
  it("detecta la mano", () => {
    expect(contieneManoEmoji("x\u{1F590}")).toBe(true);
    expect(contieneManoEmoji("x")).toBe(false);
    expect(contieneManoEmoji(null)).toBe(false);
  });
});
