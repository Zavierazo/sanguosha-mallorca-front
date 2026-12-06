import React from "react";
import { fmtPorcentaje, type Recuento } from "./agregarPersonajes";

/** "60 %" arriba y "3/5" debajo; "—" si no hay partidas. */
export default function CeldaWinrate({
  r,
  destacada = false,
}: {
  r: Recuento | null;
  destacada?: boolean;
}) {
  return r === null ? (
    <span className="text-slate-400" title="Nunca jugado con este rol">—</span>
  ) : (
    <span className="inline-flex flex-col items-end leading-tight">
      <span className={destacada ? "font-bold text-slate-900" : "text-slate-800"}>
        {fmtPorcentaje(r)}
      </span>
      <span className="text-xs text-slate-500">
        {r.ganadas}/{r.partidas}
      </span>
    </span>
  );
}
