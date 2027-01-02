import {
  FASE_DUELO,
  FASE_TRIO_LEAL,
  FASE_TRIO_REBELDE,
  pointByNumberPlayers,
  type DatosJugadorPuntos,
  type IPointsMap,
  type PointsData,
} from "./config";

/*
 * Las tablas del sistema 2026 (`scoring_system = 2026-12-01`), de las de 6 y
 * 8 jugadores que mandó el cliente (2026-12-16). Las de 5, 7, 9 y 10 están
 * deducidas comparando esas dos con 2024 (decisiones del cliente):
 *
 * - El Rey, los leales y los rebeldes cobran lo mismo que en 2024 en todas las
 *   mesas (en 6 y 8 coincide con las tablas nuevas). Las fórmulas son las de
 *   ./config.ts, no una copia: lo vigila puntos2026.test.ts.
 * - Gana el espía: 10 puntos menos que en 2024.
 * - Gana el Rey: el espía cobra la base, más cada leal muerto CUANDO MURIÓ ÉL,
 *   más la fase a la que llegó (sólo la que más paga). La fase menor es el
 *   duelo en las mesas con un leal (5 y 6) y el trío Rey + leal + espía en las
 *   demás; el trío Rey + espía + rebelde paga la menor más un leal.
 * - Ganan los rebeldes: la base, más cada rebelde muerto cuando murió el espía
 *   (o al final si vive), más el trío Rey + espía + rebelde. Por rebelde y el
 *   trío, los de 2024 salvo la mesa de 6 (la tabla nueva) y el trío de 7 (14,
 *   como su fase menor). Cuenta muertos y no matados: puntuar es más fácil.
 * - Base 13 (la de 8): +4 a la base si el espía llegó a los últimos cuatro con
 *   algún leal muerto. En las mesas con dos o más leales (7 a 10).
 * - Protección de la primera ronda: los ganadores cobran 5 menos
 *   (`proteccionPrimeraRonda` en ./sistemas.ts, la aplica puntuarRonda).
 *
 * Con dos espías se pregunta todo por espía y el espía muerto que no gana
 * cobra `ESPIA_NO_GANADOR_2026` (abajo).
 *
 * La página de reglas, public/docs/Puntuaciones_2026.html, está escrita a mano
 * a partir de FILAS_2026: si cambia un número aquí, cambiarlo allí.
 */

/**
 * Lo que cobra el espía muerto cuando gana el otro espía: una base por mesa,
 * más `trio` si llegó al trío final Rey + espía + espía. Lo de 2024
 * (`ESPIA_NO_GANADOR_2024`) salvo el trío de la mesa de 10: 22 en lugar de 16
 * (decisión del cliente). Una tabla propia, no la de 2024: cambiar una no debe
 * cambiar la otra.
 */
export const ESPIA_NO_GANADOR_2026: Readonly<Record<number, { base: number; trio: number }>> = {
  6: { base: 4, trio: 14 },
  8: { base: 19, trio: 15 },
  10: { base: 28, trio: 22 },
};

interface Fila2026 {
  /** La base del espía. */
  base: number;
  /** La base si llegó a los últimos cuatro con algún leal muerto; null: no hay. */
  baseUltimosCuatro: number | null;
  /** Gana el Rey: por cada leal muerto cuando murió el espía. */
  porLeal: number;
  /** Gana el Rey: la fase menor y lo que paga. */
  faseMenor: typeof FASE_DUELO | typeof FASE_TRIO_LEAL;
  puntosFaseMenor: number;
  /** Gana el Rey: el trío Rey + espía + rebelde. */
  puntosTrioRebelde: number;
  /** Ganan los rebeldes: por cada rebelde muerto cuando murió el espía. */
  porRebelde: number;
  /** Ganan los rebeldes: el trío Rey + espía + rebelde. */
  trioGananRebeldes: number;
  /** Gana el espía. */
  espiaGana: number;
}

/** Exportado para la página de reglas y los tests. */
export const FILAS_2026: Readonly<Record<number, Fila2026>> = {
  5: { base: 6, baseUltimosCuatro: null, porLeal: 4, faseMenor: FASE_DUELO, puntosFaseMenor: 10, puntosTrioRebelde: 14, porRebelde: 5, trioGananRebeldes: 10, espiaGana: 65 },
  6: { base: 8, baseUltimosCuatro: null, porLeal: 4, faseMenor: FASE_DUELO, puntosFaseMenor: 14, puntosTrioRebelde: 18, porRebelde: 4, trioGananRebeldes: 14, espiaGana: 75 },
  7: { base: 8, baseUltimosCuatro: 12, porLeal: 5, faseMenor: FASE_TRIO_LEAL, puntosFaseMenor: 14, puntosTrioRebelde: 19, porRebelde: 4, trioGananRebeldes: 14, espiaGana: 80 },
  8: { base: 9, baseUltimosCuatro: 13, porLeal: 5, faseMenor: FASE_TRIO_LEAL, puntosFaseMenor: 15, puntosTrioRebelde: 20, porRebelde: 5, trioGananRebeldes: 15, espiaGana: 85 },
  9: { base: 9, baseUltimosCuatro: 13, porLeal: 5, faseMenor: FASE_TRIO_LEAL, puntosFaseMenor: 15, puntosTrioRebelde: 20, porRebelde: 4, trioGananRebeldes: 15, espiaGana: 95 },
  10: { base: 10, baseUltimosCuatro: 14, porLeal: 6, faseMenor: FASE_TRIO_LEAL, puntosFaseMenor: 16, puntosTrioRebelde: 22, porRebelde: 5, trioGananRebeldes: 16, espiaGana: 105 },
};

/** Un recuento del formulario: lo que no sea un entero cuenta como 0. */
const entero = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) ? v : 0);

/**
 * Las fases que obligan a haber pasado por los últimos cuatro con algún leal
 * muerto (decisión del cliente, 2026-12-16): cuando quedaban cuatro, el
 * trío Rey + espía + rebelde deja fuera como mucho a un leal, y en las mesas
 * con dos leales el otro ya había muerto; en 9 y 10 (tres leales) también el
 * trío Rey + leal + espía. En 7 y 8 ese trío no: los cuatro últimos pudieron
 * ser Rey + leal + leal + espía. Cuando ganan los rebeldes, su trío (Rey +
 * espía + rebelde) también.
 */
function implicitoDe(n: number, f: Fila2026) {
  if (f.baseUltimosCuatro === null) return undefined;
  return {
    fases: n >= 9 ? [FASE_TRIO_LEAL, FASE_TRIO_REBELDE] : [FASE_TRIO_REBELDE],
    conTrio: true,
  };
}

/**
 * La base, con la de los últimos cuatro si se marcó la casilla o si la fase la
 * implica (así puntúa bien aunque el formulario no la hubiera marcado).
 */
function baseEspia(
  f: Fila2026,
  d: PointsData,
  implicito: { fases: readonly string[]; conTrio: boolean } | undefined,
  fase: "rey" | "rebeldes"
): number {
  if (f.baseUltimosCuatro === null) return f.base;
  const porFase =
    implicito !== undefined &&
    (fase === "rey"
      ? implicito.fases.includes(d.spyFinalStage ?? "")
      : implicito.conTrio && d.spyFinalTrio === true);
  return d.spyLastFourLoyalDead === true || porFase ? f.baseUltimosCuatro : f.base;
}

function puntosFase(f: Fila2026, fase: string | null | undefined): number {
  if (fase === FASE_TRIO_REBELDE) return f.puntosTrioRebelde;
  if (fase === f.faseMenor) return f.puntosFaseMenor;
  return 0;
}

function mesa2026(n: number): IPointsMap[number] {
  const f = FILAS_2026[n];
  const t2024 = pointByNumberPlayers[n];
  const ultimosCuatro = f.baseUltimosCuatro !== null ? ["spyLastFourLoyalDead"] : [];
  const implicito = implicitoDe(n, f);
  return {
    minRebel: t2024.minRebel,
    maxRebel: t2024.maxRebel,
    minLoyal: t2024.minLoyal,
    maxLoyal: t2024.maxLoyal,
    minSpy: t2024.minSpy,
    maxSpy: t2024.maxSpy,
    king: {
      king: t2024.king.king,
      rebel: t2024.king.rebel,
      spy: {
        points: (d: PointsData) =>
          baseEspia(f, d, implicito, "rey") +
          f.porLeal * entero(d.loyalDeathOnSpyDeath) +
          puntosFase(f, d.spyFinalStage),
      },
      ...(implicito ? { ultimosCuatroImplicito: { fases: implicito.fases, conTrio: false } } : {}),
      required: [
        "loyalDeathOnLastRebelDeath",
        "loyalDeathOnSpyDeath",
        "spyFinalStage",
        ...ultimosCuatro,
        "firstRoundWin",
      ],
      fasesEspia: [f.faseMenor, FASE_TRIO_REBELDE],
    },
    rebel: {
      king: t2024.rebel.king,
      rebel: t2024.rebel.rebel,
      spy: {
        // Si el espía vive, los rebeldes muertos cuando murió el Rey: los del
        // final (la partida acaba con el Rey).
        points: (d: PointsData, jugador: DatosJugadorPuntos) =>
          baseEspia(f, d, implicito, "rebeldes") +
          f.porRebelde * (jugador.vivo ? d.rebelDeath : entero(d.rebelDeathOnSpyDeath)) +
          (d.spyFinalTrio ? f.trioGananRebeldes : 0),
      },
      required: ["rebelDeathOnSpyDeath", "spyFinalTrio", ...ultimosCuatro, "firstRoundWin"],
      ...(implicito ? { ultimosCuatroImplicito: { fases: [], conTrio: true } } : {}),
    },
    spy: {
      king: t2024.spy.king,
      rebel: t2024.spy.rebel,
      spy: { points: () => f.espiaGana },
      required: ["loyalDeathOnLastRebelDeath", "firstRoundWin"],
    },
  };
}

export const puntos2026: IPointsMap = Object.fromEntries(
  [5, 6, 7, 8, 9, 10].map((n) => [n, mesa2026(n)])
);
