import React from "react";
import { COLOR_DINASTIA, dinastiasLE, type DinastiaLE } from "./dinastias";

/** Botones de dinastía para un LE (los de JIN, sólo a nivel 9 o más). */
export default function SelectorDinastia({
  nivel,
  valor,
  onElegir,
  deshabilitado,
}: {
  nivel: number;
  valor: DinastiaLE | null;
  onElegir: (d: DinastiaLE) => void;
  deshabilitado: boolean;
}) {
  return (
    <fieldset className="mesa-panel-dinastias">
      <legend>Dinastía (personaje LE)</legend>
      <div>
        {dinastiasLE(nivel).map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={valor === d}
            disabled={deshabilitado}
            style={{ borderColor: COLOR_DINASTIA[d] }}
            onClick={() => onElegir(d)}
          >
            <span aria-hidden="true" style={{ background: COLOR_DINASTIA[d] }} />
            {d}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
