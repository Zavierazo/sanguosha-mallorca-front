import type { Personaje } from "../data";
import { pideDinastia } from "./dinastias";

/**
 * La carta del catálogo con lo que la mesa necesita saber de ella. `esLe`
 * (el `es_le` de la BD) quiere decir "elige dinastía": LE, DE, WEST o híbrida (pideDinastia).
 */
export function cartaDe(personajes: Personaje[] | null, excelId: number | null) {
  if (excelId === null) return null;
  const p = personajes?.find((x) => x.excelId === excelId);
  return p ? { personaje: p, esStealth: p.esStealth === true, esLe: pideDinastia(p.dinastia) } : null;
}
