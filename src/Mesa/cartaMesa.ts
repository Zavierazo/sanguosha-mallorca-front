import type { Personaje } from "../data";
import { esDinastiaLE } from "./dinastias";

/** La carta del catálogo con lo que la mesa necesita saber de ella. */
export function cartaDe(personajes: Personaje[] | null, excelId: number | null) {
  if (excelId === null) return null;
  const p = personajes?.find((x) => x.excelId === excelId);
  return p ? { personaje: p, esStealth: p.esStealth === true, esLe: esDinastiaLE(p.dinastia) } : null;
}
