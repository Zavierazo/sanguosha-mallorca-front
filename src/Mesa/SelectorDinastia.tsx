import React from "react";
import { COLOR_DINASTIA, type DinastiaLE } from "./dinastias";

/**
 * La dinastía de mi carta en "Tu personaje": un botón por opción, con la
 * actual marcada. `opciones` las decide el panel: antes de revelar, las de
 * elegir (opcionesDinastia: las cinco para un LE, DE o WEST, las dos partes
 * para un híbrido); con la mesa revelada, las del cambio de un híbrido
 * (opcionesCambioDinastia). `dinastiaCarta` es la de la carta en el Excel,
 * para el título. Tocar la que ya está marcada no hace nada.
 */
export default function SelectorDinastia({
  opciones,
  dinastiaCarta,
  valor,
  onElegir,
  deshabilitado,
}: {
  opciones: readonly DinastiaLE[];
  dinastiaCarta: string;
  valor: DinastiaLE | null;
  onElegir: (d: DinastiaLE) => void;
  deshabilitado: boolean;
}) {
  return (
    <fieldset className="mesa-panel-dinastias">
      <legend>{dinastiaCarta ? `Dinastía (personaje ${dinastiaCarta})` : "Dinastía"}</legend>
      <div>
        {opciones.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={valor === d}
            disabled={deshabilitado}
            style={{ borderColor: COLOR_DINASTIA[d] }}
            onClick={() => {
              if (d !== valor) onElegir(d);
            }}
          >
            <span aria-hidden="true" style={{ background: COLOR_DINASTIA[d] }} />
            {d}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
