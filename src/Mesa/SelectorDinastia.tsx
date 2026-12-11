import React from "react";
import { COLOR_DINASTIA, type DinastiaLE } from "./dinastias";

/**
 * La dinastía de mi carta en "Tu personaje". `opciones` son las de la carta a
 * este nivel (opcionesDinastia): las cinco para un LE, DE o WEST (JIN sólo a
 * nivel 9 o más), las dos partes para un híbrido. `dinastiaCarta` es la de la
 * carta en el Excel, para el título.
 *
 * Con `cambiarA` (un híbrido con la mesa ya revelada, ver controlesJugador),
 * en vez de los botones de elegir sale uno solo, "Cambiar a dinastía X".
 */
export default function SelectorDinastia({
  opciones,
  dinastiaCarta,
  valor,
  cambiarA = null,
  onElegir,
  deshabilitado,
}: {
  opciones: readonly DinastiaLE[];
  dinastiaCarta: string;
  valor: DinastiaLE | null;
  cambiarA?: DinastiaLE | null;
  onElegir: (d: DinastiaLE) => void;
  deshabilitado: boolean;
}) {
  const carta = dinastiaCarta ? ` (personaje ${dinastiaCarta})` : "";
  if (cambiarA !== null) {
    return (
      <fieldset className="mesa-panel-dinastias">
        <legend>{`Dinastía${valor ? `: ${valor}` : ""}${carta}`}</legend>
        <div>
          <button
            type="button"
            disabled={deshabilitado}
            style={{ borderColor: COLOR_DINASTIA[cambiarA] }}
            onClick={() => onElegir(cambiarA)}
          >
            <span aria-hidden="true" style={{ background: COLOR_DINASTIA[cambiarA] }} />
            Cambiar a dinastía {cambiarA}
          </button>
        </div>
      </fieldset>
    );
  }
  return (
    <fieldset className="mesa-panel-dinastias">
      <legend>{`Dinastía${carta}`}</legend>
      <div>
        {opciones.map((d) => (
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
