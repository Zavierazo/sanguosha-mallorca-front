import React from "react";
import CeldaWinrate from "./CeldaWinrate";
import type { DesgloseJugador as Desglose, EstadisticaCarta } from "./agregarPersonajes";

interface Props {
  jugador: string;
  desglose: Desglose;
  minimo: number;
  miniatura: (carta: EstadisticaCarta) => React.ReactNode;
}

const plural = (n: number) => (n === 1 ? "partida" : "partidas");

function Lista({
  titulo,
  descripcion,
  cartas,
  vacia,
  miniatura,
}: {
  titulo: string;
  /** Para lectores de pantalla: qué es la tabla, con el jugador. */
  descripcion: string;
  cartas: EstadisticaCarta[];
  vacia: string;
  miniatura: Props["miniatura"];
}) {
  return (
    <div className="min-w-0 overflow-x-auto">
      <h3 className="mb-1 text-sm font-bold text-slate-700">{titulo}</h3>
      {cartas.length === 0 ? (
        <p className="py-3 text-sm text-slate-500">{vacia}</p>
      ) : (
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">{descripcion}</caption>
          <thead>
            <tr className="border-b border-slate-300 text-xs uppercase text-slate-500">
              <th scope="col" className="px-1 py-1 sm:px-2 font-semibold">Personaje</th>
              <th scope="col" className="px-1 py-1 sm:px-2 text-right font-semibold">Partidas</th>
              <th scope="col" className="px-1 py-1 sm:px-2 text-right font-semibold">Win-rate</th>
            </tr>
          </thead>
          <tbody>
            {cartas.map((c, i) => (
              <tr key={c.personajeId} className="border-t border-slate-200">
                <th scope="row" className="px-1 py-1 sm:px-2 font-normal">
                  <span className="flex items-center gap-2">
                    <span className="w-5 shrink-0 text-right text-xs text-slate-400">{i + 1}</span>
                    <span className="min-w-0 max-w-[8.5rem] sm:max-w-[14rem]">{miniatura(c)}</span>
                  </span>
                </th>
                <td className="px-1 py-1 sm:px-2 text-right tabular-nums text-slate-700">{c.partidas}</td>
                <td className="px-1 py-1 sm:px-2 text-right tabular-nums">
                  <CeldaWinrate r={c} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/**
 * Lo que se abre bajo la fila de un jugador en «El personaje de cada
 * jugador»: sus cartas más jugadas y las de mejor win-rate. Una columna en el
 * móvil, dos desde `md`.
 */
export default function DesgloseJugador({ jugador, desglose, minimo, miniatura }: Props) {
  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      <Lista
        titulo="Más jugadas"
        descripcion={`Cartas más jugadas por ${jugador}`}
        cartas={desglose.masJugadas}
        vacia="Ninguna."
        miniatura={miniatura}
      />
      <Lista
        titulo={`Mejor win-rate (al menos ${minimo} ${plural(minimo)})`}
        descripcion={`Cartas con las que ${jugador} tiene mejor win-rate`}
        cartas={desglose.mejorWinrate}
        vacia={`Ninguna de sus cartas llega a ${minimo} ${plural(minimo)}.`}
        miniatura={miniatura}
      />
    </div>
  );
}
