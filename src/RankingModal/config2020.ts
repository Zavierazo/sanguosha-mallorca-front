import type { IPointsMap } from "./config";
import { FILAS_2021, tablaDesdeFilas } from "./config2021";

/*
 * Las tablas del sistema de puntuación de 2020 (`scoring_system =
 * 2020-01-01`, torneos 337 a 385 de la BD). Las tablas completas, para
 * consultar, están en public/docs/Puntuaciones_2020.html.
 *
 * De 5 a 8 jugadores es la regla oficial de 2020-01 (杭州游卡文化创意有限公司 ·
 * 三国杀王者之战组委会; capturas del cliente, 2026-12-12), que coincide con lo
 * deducido de las 137 partidas de 2020 de la BD. Es la tabla de 2021
 * (./config2021.ts) salvo en una casilla: con 8 jugadores y victoria del Rey,
 * con 3, 2 o 1 vivos de su bando cobran 12, 10 u 8 (en 2021, 11, 10 y 8). El
 * 12 aparece en el torneo 374.
 *
 * Con 9 y 10 no hay regla oficial: se usan los valores de 2021 (con 9, el
 * espía que gana cobra 22, que sale del torneo 358, de 2020; con 10 no hay
 * partidas de 2020). Los 5 puntos de un rebelde ganador con 7 jugadores
 * (torneo 365) no salen en ninguna regla: se toman por un error al apuntar.
 *
 * Las reglas comunes (leales vivos sin el Rey, duelo final más rebeldes
 * matados en 6 y 8...) son las de 2021: ver allí.
 */
export const puntos2020: IPointsMap = tablaDesdeFilas({
  ...FILAS_2021,
  8: { ...FILAS_2021[8], reyGana: [8, 10, 12] },
});
