import React from "react";
import CeldaWinrate from "./CeldaWinrate";
import { ROLES, type EstadisticaCarta, type Rol } from "./agregarPersonajes";

const NOMBRE_ROL: Record<Rol, string> = {
  R: "Rey",
  L: "Leal",
  V: "Rebelde",
  A: "Espía",
};

export const claseCabecera = "px-3 py-2 text-xs font-semibold uppercase";
/** Primera columna fija al hacer scroll horizontal en el móvil. */
export const claseColumnaFija = "sticky left-0 z-10 bg-white";

export interface FilaTablaWinrate {
  carta: EstadisticaCarta;
  /** El número a la izquierda (puesto en el ranking); null, en blanco. */
  numero: number | null;
}

/**
 * La tabla de win-rate por carta, general y por rol. La usan el top y la
 * carta del buscador, para que las dos enseñen lo mismo de la misma forma.
 */
export default function TablaWinrate({
  filas,
  titulo,
  miniatura,
}: {
  filas: readonly FilaTablaWinrate[];
  /** El `<caption>` para lectores de pantalla. */
  titulo: string;
  miniatura: (carta: EstadisticaCarta) => React.ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full border-collapse text-left text-sm">
        <caption className="sr-only">{titulo}</caption>
        <thead>
          <tr className="border-b-2 border-slate-300 text-slate-600">
            <th scope="col" className={`${claseCabecera} ${claseColumnaFija} text-left`}>
              Personaje
            </th>
            <th scope="col" className={`${claseCabecera} text-right`}>
              General
            </th>
            {ROLES.map((rol) => (
              <th key={rol} scope="col" className={`${claseCabecera} text-right`}>
                {NOMBRE_ROL[rol]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map(({ carta: c, numero }) => (
            <tr key={c.personajeId} className="border-t border-slate-200">
              <th scope="row" className={`${claseColumnaFija} px-3 py-1.5 font-normal`}>
                <span className="flex items-center gap-2">
                  <span className="w-5 shrink-0 text-right text-xs text-slate-400">
                    {numero}
                  </span>
                  <span className="min-w-0 max-w-[12rem] sm:max-w-xs">{miniatura(c)}</span>
                </span>
              </th>
              <td className="px-3 py-1.5 text-right tabular-nums">
                <CeldaWinrate r={c} destacada />
              </td>
              {ROLES.map((rol) => (
                <td key={rol} className="px-3 py-1.5 text-right tabular-nums">
                  <CeldaWinrate r={c.porRol[rol]} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
