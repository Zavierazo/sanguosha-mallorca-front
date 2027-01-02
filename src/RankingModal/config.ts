export interface PointsData {
  //Mandatory
  king: number;
  kingAlive: number;
  loyalist: number;
  loyalistAlive: number;
  loyalistDeath: number;
  rebel: number;
  rebelAlive: number;
  rebelDeath: number;
  spy: number;
  spyAlive: number;
  spyDeath: number;
  //On demand
  loyalDeathOnLastRebelDeath: number; // Number of Loyal dead when the last rebel died
  spyRebelKilled: number; // Number of Rebel killed by Spy
  spyFinalDuel: boolean; // Whether the reach the final duel
  spyFinalTrio: boolean; // Whether the reach the final trio(king + spy + rebel)
  /*
   * Sistema 2026 (./config2026.ts). Opcionales: los demás sistemas no los
   * preguntan, y una ronda apuntada antes no los trae.
   */
  /** La partida terminó en la primera ronda (protección de la primera ronda). */
  firstRoundWin?: boolean;
  /** Hasta dónde llegó el espía cuando gana el Rey: una de `FASES_ESPIA`. */
  spyFinalStage?: string | null;
  /** Leales muertos (sin el Rey) cuando murió el espía. */
  loyalDeathOnSpyDeath?: number;
  /** Rebeldes muertos cuando murió el espía (si vive, cuenta los del final). */
  rebelDeathOnSpyDeath?: number;
  /** El espía llegó a los últimos cuatro jugadores con algún leal muerto. */
  spyLastFourLoyalDead?: boolean;
}

/*
 * Hasta dónde llegó el espía cuando gana el Rey (sistema 2026): cada mesa
 * ofrece las suyas (`RoleConfig.fasesEspia`) y cobra sólo la que más paga.
 */
export const SIN_FASE = "None";
/** Duelo final: el Rey y el espía solos. */
export const FASE_DUELO = "Duel";
/** Trío final Rey + leal + espía. */
export const FASE_TRIO_LEAL = "KingLoyalSpy";
/** Trío final Rey + espía + rebelde. */
export const FASE_TRIO_REBELDE = "KingSpyRebel";

export interface IPointsMap {
  [key: number]: {
    king: RoleConfig;
    rebel: RoleConfig;
    spy: RoleConfig;
    minRebel: number;
    maxRebel: number;
    minLoyal: number;
    maxLoyal: number;
    minSpy: number;
    maxSpy: number;
  };
}
export interface RoleConfig {
  king: RolePoints;
  /**
   * La fórmula del leal, si no es la del Rey. Sin ella el leal cobra lo mismo
   * que el Rey (las tablas de 2020, 2021 y 2024 son "Rey/Leal"); en 2011 son
   * distintas (./config2011.ts).
   */
  loyalist?: RolePoints;
  rebel: RolePoints;
  spy: RolePoints;
  required: string[];
  /**
   * Las opciones de "How far did the spy get?" (`spyFinalStage`), sin
   * `SIN_FASE`. Sólo en las tablas que lo preguntan (2026, gana el Rey).
   */
  fasesEspia?: readonly string[];
  /**
   * Cuándo el espía llegó por fuerza a los últimos cuatro con algún leal
   * muerto (`spyLastFourLoyalDead`, la "base 13" de 2026): con estas fases
   * (`spyFinalStage`) o, con `conTrio`, si llegó al trío final
   * (`spyFinalTrio`). Entonces la casilla se marca sola y no se puede
   * desmarcar (decisión del cliente). Sólo en las tablas con base 13.
   */
  ultimosCuatroImplicito?: { fases: readonly string[]; conTrio: boolean };
}

/**
 * Lo que la fórmula sabe del jugador al que puntúa. Sólo lo usan los sistemas
 * con kills por jugador (2011): el resto de fórmulas sólo miran la mesa.
 */
export interface DatosJugadorPuntos {
  vivo: boolean;
  /** Los enemigos que mató (campo "Kills"); 0 si no se pregunta. */
  kills: number;
  /** Si fue él quien mató al Rey ("Who killed the King?"). */
  matoAlRey: boolean;
}

export interface RolePoints {
  points: (data: PointsData, jugador: DatosJugadorPuntos) => number;
}

/**
 * Lo que cobra el espía que no gana en una victoria del espía, en el sistema
 * de 2024.
 *
 * Las tablas de 2024 están pensadas para un solo espía, pero las mesas de 10
 * siempre llevan dos (es el único reparto de `role_distributions`) y las de 6
 * y 8 pueden llevarlos (la de 9, no: un solo espía). Cuando gana uno, el otro
 * (el muerto) cobra una base por tamaño de mesa, más `trio` si llegó al trío
 * final rey + espía + espía (decisión del cliente, 2026-12-06; antes eran 48
 * fijos). 6 con dos espías: decisión del cliente, 2026-12-08.
 */
export const ESPIA_NO_GANADOR_2024: Readonly<Record<number, { base: number; trio: number }>> = {
  6: { base: 4, trio: 14 },
  8: { base: 19, trio: 15 },
  10: { base: 28, trio: 16 },
};

/**
 * Las tablas del sistema de 2024 (comprobadas contra el PDF original, ya
 * retirado). Para consultar: public/docs/Puntuaciones_2024.html, escrita a
 * mano desde aquí: al cambiar un número, cambiar la página.
 */
export const pointByNumberPlayers: IPointsMap = {
  5: {
    minRebel: 2,
    maxRebel: 2,
    minLoyal: 1,
    maxLoyal: 1,
    minSpy: 1,
    maxSpy: 1,
    king: {
      king: {
        points: ({ loyalistAlive }: PointsData) =>
          loyalistAlive === 2 ? 48 : 42,
      },
      rebel: {
        points: ({ loyalDeathOnLastRebelDeath }: PointsData) =>
          loyalDeathOnLastRebelDeath * 9,
      },
      spy: {
        points: ({ loyalistDeath, spyFinalDuel }: PointsData) =>
          6 + 4 * loyalistDeath + (spyFinalDuel ? 10 : 0),
      },
      required: ["loyalDeathOnLastRebelDeath", "spyFinalDuel"],
    },
    rebel: {
      king: {
        points: ({ rebelDeath }: PointsData) => rebelDeath * 5,
      },
      rebel: {
        points: ({ rebelAlive }: PointsData) => (rebelAlive === 2 ? 49 : 45),
      },
      spy: {
        points: ({ rebelDeath, spyFinalTrio }: PointsData) =>
          6 + 5 * rebelDeath + (spyFinalTrio ? 10 : 0),
      },
      required: ["spyFinalTrio"],
    },
    spy: {
      king: {
        points: () => 16,
      },
      rebel: {
        points: ({ loyalDeathOnLastRebelDeath }: PointsData) =>
          loyalDeathOnLastRebelDeath * 9,
      },
      spy: {
        points: () => 75,
      },
      required: ["loyalDeathOnLastRebelDeath"],
    },
  },
  6: {
    // Con dos espías, 2 rebeldes (role_distributions admite 6 = 1+1+3+1 y
    // 6 = 1+1+2+2). Las fórmulas son las de un espía; el espía muerto que no
    // gana cobra ESPIA_NO_GANADOR_2024 (abajo).
    minRebel: 2,
    maxRebel: 3,
    minLoyal: 1,
    maxLoyal: 1,
    minSpy: 1,
    maxSpy: 2,
    king: {
      king: {
        points: ({ loyalistAlive }: PointsData) =>
          loyalistAlive === 2 ? 54 : 48,
      },
      rebel: {
        points: ({ loyalDeathOnLastRebelDeath }: PointsData) =>
          loyalDeathOnLastRebelDeath * 9,
      },
      spy: {
        points: ({ loyalistDeath, spyFinalDuel }: PointsData) =>
          8 + 4 * loyalistDeath + (spyFinalDuel ? 14 : 0),
      },
      required: ["loyalDeathOnLastRebelDeath", "spyFinalDuel"],
    },
    rebel: {
      king: {
        points: ({ rebelDeath }: PointsData) => rebelDeath * 5,
      },
      rebel: {
        points: ({ rebelAlive }: PointsData) => {
          if (rebelAlive === 3) {
            return 49;
          } else if (rebelAlive === 2) {
            return 45;
          } else {
            return 41;
          }
        },
      },
      spy: {
        points: ({ spyRebelKilled, spyFinalTrio }: PointsData) =>
          8 + 5 * spyRebelKilled + (spyFinalTrio ? 15 : 0),
      },
      required: ["spyFinalTrio", "spyRebelKilled"],
    },
    spy: {
      king: {
        points: () => 18,
      },
      rebel: {
        points: ({ loyalDeathOnLastRebelDeath }: PointsData) =>
          loyalDeathOnLastRebelDeath * 9,
      },
      spy: {
        points: () => 85,
      },
      required: ["loyalDeathOnLastRebelDeath"],
    },
  },
  7: {
    minRebel: 3,
    maxRebel: 3,
    minLoyal: 2,
    maxLoyal: 2,
    minSpy: 1,
    maxSpy: 1,
    king: {
      king: {
        points: ({ loyalistAlive }: PointsData) => {
          if (loyalistAlive === 3) {
            return 51;
          } else if (loyalistAlive === 2) {
            return 47;
          } else {
            return 43;
          }
        },
      },
      rebel: {
        points: ({ loyalDeathOnLastRebelDeath }: PointsData) =>
          loyalDeathOnLastRebelDeath * 6,
      },
      spy: {
        points: ({ loyalistDeath, spyFinalDuel }: PointsData) =>
          8 + 5 * loyalistDeath + (spyFinalDuel ? 14 : 0),
      },
      required: ["loyalDeathOnLastRebelDeath", "spyFinalDuel"],
    },
    rebel: {
      king: {
        points: ({ rebelDeath }: PointsData) => rebelDeath * 4,
      },
      rebel: {
        points: ({ rebelAlive }: PointsData) => {
          if (rebelAlive === 3) {
            return 53;
          } else if (rebelAlive === 2) {
            return 49;
          } else {
            return 45;
          }
        },
      },
      spy: {
        points: ({ rebelDeath, spyFinalTrio }: PointsData) =>
          8 + 4 * rebelDeath + (spyFinalTrio ? 15 : 0),
      },
      required: ["spyFinalTrio"],
    },
    spy: {
      king: {
        points: () => 18,
      },
      rebel: {
        points: ({ loyalDeathOnLastRebelDeath }: PointsData) =>
          loyalDeathOnLastRebelDeath * 6,
      },
      spy: {
        points: () => 90,
      },
      required: ["loyalDeathOnLastRebelDeath"],
    },
  },
  8: {
    minRebel: 3,
    maxRebel: 4,
    minLoyal: 2,
    maxLoyal: 2,
    minSpy: 1,
    maxSpy: 2,
    king: {
      king: {
        points: ({ loyalistAlive }: PointsData) => {
          if (loyalistAlive === 3) {
            return 57;
          } else if (loyalistAlive === 2) {
            return 53;
          } else {
            return 49;
          }
        },
      },
      rebel: {
        points: ({ loyalDeathOnLastRebelDeath }: PointsData) =>
          loyalDeathOnLastRebelDeath * 5,
      },
      spy: {
        points: ({ loyalistDeath, spyFinalDuel }: PointsData) =>
          9 + 5 * loyalistDeath + (spyFinalDuel ? 15 : 0),
      },
      required: ["loyalDeathOnLastRebelDeath", "spyFinalDuel"],
    },
    rebel: {
      king: {
        points: ({ rebelDeath }: PointsData) => rebelDeath * 4,
      },
      rebel: {
        points: ({ rebelAlive }: PointsData) => {
          if (rebelAlive === 4) {
            return 51;
          } else if (rebelAlive === 3) {
            return 48;
          } else if (rebelAlive === 2) {
            return 45;
          } else {
            return 43;
          }
        },
      },
      spy: {
        points: ({ spyRebelKilled, spyFinalTrio }: PointsData) =>
          9 + 5 * spyRebelKilled + (spyFinalTrio ? 15 : 0),
      },
      required: ["spyFinalTrio", "spyRebelKilled"],
    },
    spy: {
      king: {
        points: () => 20,
      },
      rebel: {
        points: ({ loyalDeathOnLastRebelDeath }: PointsData) =>
          loyalDeathOnLastRebelDeath * 5,
      },
      spy: {
        points: () => 95,
      },
      required: ["loyalDeathOnLastRebelDeath"],
    },
  },
  9: {
    // Un solo reparto, el de role_distributions: Rey + 3 leales + 4 rebeldes
    // + 1 espía (el desplegable "Espías" de la mesa tampoco ofrece dos).
    minRebel: 4,
    maxRebel: 4,
    minLoyal: 3,
    maxLoyal: 3,
    minSpy: 1,
    maxSpy: 1,
    king: {
      king: {
        points: ({ loyalistAlive }: PointsData) => {
          if (loyalistAlive === 4) {
            return 57;
          } else if (loyalistAlive === 3) {
            return 53;
          } else if (loyalistAlive === 2) {
            return 49;
          } else {
            return 46;
          }
        },
      },
      rebel: {
        points: ({ loyalDeathOnLastRebelDeath }: PointsData) =>
          loyalDeathOnLastRebelDeath * 5,
      },
      spy: {
        points: ({ loyalistDeath, spyFinalDuel }: PointsData) =>
          9 + 5 * loyalistDeath + (spyFinalDuel ? 15 : 0),
      },
      required: ["loyalDeathOnLastRebelDeath", "spyFinalDuel"],
    },
    rebel: {
      king: {
        points: ({ rebelDeath }: PointsData) => rebelDeath * 3,
      },
      rebel: {
        points: ({ rebelAlive }: PointsData) => {
          if (rebelAlive === 4) {
            return 56;
          } else if (rebelAlive === 3) {
            return 54;
          } else if (rebelAlive === 2) {
            return 52;
          } else {
            return 51;
          }
        },
      },
      spy: {
        points: ({ rebelDeath, spyFinalTrio }: PointsData) =>
          9 + 4 * rebelDeath + (spyFinalTrio ? 15 : 0),
      },
      required: ["spyFinalTrio"],
    },
    spy: {
      king: {
        points: () => 20,
      },
      rebel: {
        points: ({ loyalDeathOnLastRebelDeath }: PointsData) =>
          loyalDeathOnLastRebelDeath * 5,
      },
      spy: {
        points: () => 105,
      },
      required: ["loyalDeathOnLastRebelDeath"],
    },
  },
  10: {
    minRebel: 4,
    maxRebel: 5,
    minLoyal: 3,
    maxLoyal: 3,
    minSpy: 1,
    maxSpy: 2,
    king: {
      king: {
        points: ({ loyalistAlive }: PointsData) => {
          if (loyalistAlive === 4) {
            return 59;
          } else if (loyalistAlive === 3) {
            return 54;
          } else if (loyalistAlive === 2) {
            return 49;
          } else {
            return 46;
          }
        },
      },
      rebel: {
        points: ({ loyalDeathOnLastRebelDeath }: PointsData) =>
          loyalDeathOnLastRebelDeath * 5,
      },
      spy: {
        points: ({ loyalistDeath, spyFinalDuel }: PointsData) =>
          10 + 6 * loyalistDeath + (spyFinalDuel ? 16 : 0),
      },
      required: ["loyalDeathOnLastRebelDeath", "spyFinalDuel"],
    },
    rebel: {
      king: {
        points: ({ rebelDeath }: PointsData) => rebelDeath * 3,
      },
      rebel: {
        points: ({ rebelAlive }: PointsData) => {
          if (rebelAlive === 4) {
            return 60;
          } else if (rebelAlive === 3) {
            return 56;
          } else if (rebelAlive === 2) {
            return 52;
          } else {
            return 49;
          }
        },
      },
      spy: {
        points: ({ rebelDeath, spyFinalTrio }: PointsData) =>
          10 + 5 * rebelDeath + (spyFinalTrio ? 16 : 0),
      },
      required: ["spyFinalTrio"],
    },
    spy: {
      king: {
        points: () => 22,
      },
      rebel: {
        points: ({ loyalDeathOnLastRebelDeath }: PointsData) =>
          loyalDeathOnLastRebelDeath * 5,
      },
      spy: {
        points: () => 115,
      },
      required: ["loyalDeathOnLastRebelDeath"],
    },
  },
};
