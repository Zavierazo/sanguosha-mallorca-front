import React from "react";
import { FONDOS, urlMiniatura, type EstadoFondo } from "./fondos";

/**
 * El fondo de la mesa en este dispositivo (la hoja del botón 👕). Sólo pinta
 * miniaturas; la imagen se descarga al tocarla y, mientras llega, la
 * miniatura enseña ⏳ y se sigue viendo el fondo de antes (useFondoMesa).
 */
export default function SelectorFondo({
  fondo,
  onElegir,
}: {
  fondo: EstadoFondo;
  onElegir: (id: string | null) => void;
}) {
  return (
    <>
      {fondo.error && (
        <p className="mesa-hoja-error" role="alert">
          {fondo.error}
        </p>
      )}
      <div className="mesa-fondos" role="group" aria-label="Fondos">
        <button
          type="button"
          aria-pressed={fondo.fondoId === null}
          onClick={() => onElegir(null)}
        >
          {/* El único con texto: los fondos no tienen un nombre que diga algo. */}
          <span className="mesa-fondos-muestra mesa-fondos-muestra--vacia">Sin fondo</span>
        </button>
        {FONDOS.map((f, i) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={fondo.fondoId === f.id}
            aria-busy={fondo.cargando === f.id}
            aria-label={`Fondo ${i + 1}`}
            onClick={() => onElegir(f.id)}
          >
            <img className="mesa-fondos-muestra" src={urlMiniatura(f)} alt="" loading="lazy" />
            {fondo.cargando === f.id && (
              <span className="mesa-fondos-cargando" aria-hidden="true">
                ⏳
              </span>
            )}
          </button>
        ))}
      </div>
    </>
  );
}
