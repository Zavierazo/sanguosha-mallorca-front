/**
 * El mazo de Sanguosha: cuántas cartas de cada tipo hay y de qué palo.
 * Dato estático (no está en la BD): si cambia el mazo, se edita aquí a mano.
 * `mazo.test.ts` comprueba que los totales cuadran con el mazo real.
 */

export type Palo = "corazones" | "diamantes" | "picas" | "treboles";

export interface InfoPalo {
  id: Palo;
  simbolo: string;
  nombre: string;
  /** Rojo para corazones y diamantes, oscuro para picas y tréboles. */
  color: string;
}

/** En el orden de la tabla: ♥ ♦ ♠ ♣. */
export const PALOS: readonly InfoPalo[] = [
  { id: "corazones", simbolo: "♥", nombre: "Corazones", color: "#c62828" },
  { id: "diamantes", simbolo: "♦", nombre: "Diamantes", color: "#c62828" },
  { id: "picas", simbolo: "♠", nombre: "Picas", color: "#1f1b16" },
  { id: "treboles", simbolo: "♣", nombre: "Tréboles", color: "#1f1b16" },
];

export type CuentaPalos = readonly [number, number, number, number];

export interface CartaMazo {
  nombre: string;
  /** Corazones, diamantes, picas, tréboles. */
  cuenta: CuentaPalos;
}

export interface GrupoMazo {
  /** Título del subgrupo; null si la categoría no se subdivide. */
  titulo: string | null;
  cartas: readonly CartaMazo[];
}

export interface CategoriaMazo {
  id: "basicas" | "tacticas" | "equipo";
  titulo: string;
  grupos: readonly GrupoMazo[];
}

const c = (nombre: string, h: number, d: number, s: number, t: number): CartaMazo => ({
  nombre,
  cuenta: [h, d, s, t],
});

export const CATEGORIAS_MAZO: readonly CategoriaMazo[] = [
  {
    id: "basicas",
    titulo: "Básicas",
    grupos: [
      {
        titulo: null,
        cartas: [
          c("Sha", 3, 6, 7, 14),
          c("Dodge", 7, 17, 0, 0),
          c("Peach", 9, 3, 0, 0),
          c("⚡Sha", 0, 0, 5, 4),
          c("🔥Sha", 3, 2, 0, 0),
          c("Wine", 0, 1, 2, 2),
        ],
      },
    ],
  },
  {
    id: "tacticas",
    titulo: "Tácticas",
    grupos: [
      {
        titulo: null,
        cartas: [
          c("Negate", 2, 1, 2, 2),
          c("Dismantle", 1, 0, 3, 2),
          c("Iron Shackles", 0, 0, 2, 4),
          c("Steal", 0, 2, 3, 0),
          c("Out of Nothing", 4, 0, 0, 0),
          c("Acedia", 1, 0, 1, 1),
          c("Barbarians", 0, 0, 2, 1),
          c("Blaze", 2, 1, 0, 0),
          c("Duel", 0, 1, 1, 1),
          c("Coerce", 0, 0, 0, 2),
          c("Harvest", 2, 0, 0, 0),
          c("Lightning", 1, 0, 1, 0),
          c("Starvation", 0, 0, 1, 1),
          c("Raining Arrows", 1, 0, 0, 0),
          c("Truce", 1, 0, 0, 0),
        ],
      },
    ],
  },
  {
    id: "equipo",
    titulo: "Equipo",
    grupos: [
      {
        titulo: "Armas",
        cartas: [
          c("Crossbow", 0, 1, 0, 1),
          c("Ancient Scimitar", 0, 0, 1, 0),
          c("Blue Steel Blade", 0, 0, 1, 0),
          c("Feathered Fan", 0, 1, 0, 0),
          c("Frost Blade", 0, 0, 1, 0),
          c("Gender Double Swords", 0, 0, 1, 0),
          c("Green Dragon Crescent Blade", 0, 0, 1, 0),
          c("Heaven Scorcher Halberd", 0, 1, 0, 0),
          c("Rock Cleaving Axe", 0, 1, 0, 0),
          c("Serpent Halberd", 0, 0, 1, 0),
          c("Unicorn Bow", 1, 0, 0, 0),
        ],
      },
      {
        titulo: "Armaduras",
        cartas: [
          c("Eight Trigrams", 0, 0, 1, 1),
          c("Wooden Armor", 0, 0, 1, 1),
          c("Black Shield", 0, 0, 0, 1),
          c("Silver Lion Helmet", 0, 0, 0, 1),
        ],
      },
      { titulo: "Caballos +1", cartas: [c("Horse Plus 1", 1, 1, 1, 1)] },
      { titulo: "Caballos −1", cartas: [c("Horse Minus 1", 1, 1, 1, 0)] },
      { titulo: "Tesoro", cartas: [c("Wooden Cow", 0, 1, 0, 0)] },
    ],
  },
];

export const totalCarta = (carta: CartaMazo): number =>
  carta.cuenta.reduce((a, b) => a + b, 0);

const cartasDe = (grupos: readonly GrupoMazo[]): CartaMazo[] =>
  grupos.flatMap((g) => g.cartas);

/** Cartas por palo (mismo orden que PALOS) de un conjunto de grupos. */
export function totalesPorPalo(grupos: readonly GrupoMazo[]): CuentaPalos {
  const t: [number, number, number, number] = [0, 0, 0, 0];
  for (const carta of cartasDe(grupos)) {
    for (let i = 0; i < 4; i++) t[i] += carta.cuenta[i];
  }
  return t;
}

export const totalGrupos = (grupos: readonly GrupoMazo[]): number =>
  cartasDe(grupos).reduce((a, carta) => a + totalCarta(carta), 0);

export const todosLosGrupos = (): GrupoMazo[] =>
  CATEGORIAS_MAZO.flatMap((cat) => cat.grupos);
