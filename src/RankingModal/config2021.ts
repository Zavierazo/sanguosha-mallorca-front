import type { IPointsMap, PointsData } from "./config";

/*
 * Las tablas del sistema de puntuación de 2021 (`scoring_system =
 * 2021-04-01`). Las de 5 a 8 salen del generador antiguo de
 * https://sanguosha.es/alvaro/ranking (la web ya no lo enlaza: las tablas
 * completas están en public/docs/Puntuaciones_2021.html).
 *
 * Esa página sólo tiene de 5 a 8 jugadores. Las mesas de 9 y 10 se dedujeron
 * de las partidas de 2021 guardadas en la BD (decisión del cliente,
 * 2026-12-12): con 9, Rey/Leal 6/8/10/12 y rebeldes 8/9/10/11 son los valores
 * que aparecen; espía gana 22 (torneo 358, del sistema de 2020: no hay casos
 * de 2021) y duelo final 11, interpolado. Con 10 (dos espías), lo de 9, más
 * espía gana 25 y el otro espía 0 (torneo 641) y duelo final 12 (interpolado).
 *
 * La regla oficial de 2021 (游卡桌游王者之战组委会), en sus mesas de 6 y 8,
 * coincide casilla a casilla con estas fórmulas (comprobado el 2026-12-12 con
 * capturas del cliente), incluido el duelo final más los rebeldes matados, que
 * la regla da como dos puntos que se suman.
 *
 * Reglas comunes, que no son adivinables:
 * - "Leales vivos" no cuenta al Rey. El Rey y los leales cobran lo mismo.
 * - Cuando gana el espía, todos los demás cobran 0, y los rebeldes que pierden
 *   también.
 * - En 6 y 8 el espía que pierde cobra un punto por rebelde que mató, también
 *   si llegó al duelo final: duelo + matados (decisión del cliente; así se
 *   puntuaron los torneos 460 y 566).
 * - Las tablas son de un espía, salvo la de 10, que lleva dos (el único
 *   reparto de role_distributions): gana el vivo y el muerto cobra 0.
 * - No hay trío final ni leales muertos al morir el último rebelde.
 */

/** Los números de una mesa: con ellos `mesa2021` monta las fórmulas. */
export interface Fila2021 {
  rebeldes: number;
  leales: number;
  espias: number;
  /** Rey y leales cuando gana el Rey, por leales vivos sin contar al Rey. */
  reyGana: readonly number[];
  /** Rebeldes cuando ganan, por rebeldes vivos (con 0 y 1 cobran lo mismo). */
  rebeldesGanan: readonly number[];
  espiaGana: number;
  dueloFinal: number;
  /** 6 y 8: el espía que pierde cobra un punto por rebelde que mató. */
  porRebeldeMatado: boolean;
}

/** El valor de la lista para `vivos`, sin salirse de ella. */
const porVivos = (lista: readonly number[], vivos: number): number =>
  lista[Math.max(0, Math.min(vivos, lista.length - 1))];

function mesa2021(f: Fila2021): IPointsMap[number] {
  const matados = ({ spyRebelKilled }: PointsData) => (f.porRebeldeMatado ? spyRebelKilled : 0);
  return {
    minRebel: f.rebeldes,
    maxRebel: f.rebeldes,
    minLoyal: f.leales,
    maxLoyal: f.leales,
    minSpy: f.espias,
    maxSpy: f.espias,
    king: {
      // `loyalistAlive` cuenta al Rey (ver datosPuntos en ./puntos.ts).
      king: { points: (d) => porVivos(f.reyGana, d.loyalistAlive - d.kingAlive) },
      rebel: { points: () => 0 },
      spy: { points: (d) => (d.spyFinalDuel ? f.dueloFinal : 0) + matados(d) },
      required: f.porRebeldeMatado ? ["spyFinalDuel", "spyRebelKilled"] : ["spyFinalDuel"],
    },
    rebel: {
      king: { points: () => 0 },
      rebel: { points: (d) => porVivos(f.rebeldesGanan, d.rebelAlive) },
      spy: { points: matados },
      required: f.porRebeldeMatado ? ["spyRebelKilled"] : [],
    },
    spy: {
      king: { points: () => 0 },
      rebel: { points: () => 0 },
      spy: { points: () => f.espiaGana },
      required: [],
    },
  };
}

/** Las fórmulas de cada mesa a partir de sus números. */
export function tablaDesdeFilas(filas: Readonly<Record<number, Fila2021>>): IPointsMap {
  const tabla: IPointsMap = {};
  for (const [n, fila] of Object.entries(filas)) tabla[Number(n)] = mesa2021(fila);
  return tabla;
}

const NUEVE: Fila2021 = {
  rebeldes: 4,
  leales: 3,
  espias: 1,
  reyGana: [6, 8, 10, 12],
  rebeldesGanan: [8, 8, 9, 10, 11],
  espiaGana: 22,
  dueloFinal: 11,
  porRebeldeMatado: false,
};

/*
 * Los números de 2021 por tamaño de mesa. Los copian a mano
 * public/docs/Puntuaciones_2021.html y, salvo la mesa de 8 al ganar el Rey,
 * la tabla de 2020 (./config2020.ts) y public/docs/Puntuaciones_2020.html.
 */
export const FILAS_2021: Readonly<Record<number, Fila2021>> = {
  5: {
    rebeldes: 2, leales: 1, espias: 1,
    reyGana: [7, 8],
    rebeldesGanan: [7, 7, 8],
    espiaGana: 10, dueloFinal: 4, porRebeldeMatado: false,
  },
  6: {
    rebeldes: 3, leales: 1, espias: 1,
    reyGana: [8, 10],
    rebeldesGanan: [5, 5, 6, 8],
    espiaGana: 19, dueloFinal: 6, porRebeldeMatado: true,
  },
  7: {
    rebeldes: 3, leales: 2, espias: 1,
    reyGana: [6, 8, 10],
    rebeldesGanan: [8, 8, 9, 11],
    espiaGana: 19, dueloFinal: 7, porRebeldeMatado: false,
  },
  8: {
    rebeldes: 4, leales: 2, espias: 1,
    reyGana: [8, 10, 11],
    rebeldesGanan: [5, 5, 6, 7, 8],
    espiaGana: 22, dueloFinal: 10, porRebeldeMatado: true,
  },
  9: NUEVE,
  10: { ...NUEVE, espias: 2, espiaGana: 25, dueloFinal: 12 },
};

export const puntos2021: IPointsMap = tablaDesdeFilas(FILAS_2021);
