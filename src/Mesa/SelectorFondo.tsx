import React from "react";
import { FONDOS, urlFondo } from "./fondos";

/** El fondo de la mesa en este dispositivo. Se aplica al pulsar, con la hoja abierta. */
export default function SelectorFondo({
  valor,
  onElegir,
}: {
  valor: string | null;
  onElegir: (id: string | null) => void;
}) {
  return (
    <fieldset className="mesa-fondos">
      <legend>Fondo de la mesa (sólo en este dispositivo)</legend>
      <div>
        <button type="button" aria-pressed={valor === null} onClick={() => onElegir(null)}>
          <span className="mesa-fondos-muestra mesa-fondos-muestra--vacia" aria-hidden="true" />
          Sin fondo
        </button>
        {FONDOS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={valor === f.id}
            onClick={() => onElegir(f.id)}
          >
            <img className="mesa-fondos-muestra" src={urlFondo(f)} alt="" loading="lazy" />
            {f.id}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
