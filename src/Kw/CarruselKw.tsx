import React, { useState } from "react";
import type { DinastiaKw, PersonajeKw } from "./catalogoKw";
import { urlImagenKw } from "./imagenesKw";
import {
  ELECCION_VACIA,
  cartaEnCarrusel,
  elegirCarta,
  puedeConfirmar,
  quitarCarta,
  varianteKw,
  type EleccionKw,
} from "./reglasKw";
import type { TextosKw } from "./textosKw";

/**
 * La mano en un carrusel: se eligen dos cartas de la misma dinastía y se
 * confirma. Un personaje de varias dinastías ofrece las no baneadas con
 * botones; con la primera carta elegida, las demás quedan fijas en su
 * dinastía (o deshabilitadas si no pueden tenerla). Tocar la imagen no abre
 * nada: el texto va impreso en ella.
 */
export default function CarruselKw({
  mano,
  baneadas,
  t,
  ocupado,
  onConfirmar,
}: {
  mano: PersonajeKw[];
  baneadas: readonly DinastiaKw[];
  t: TextosKw;
  /** Confirmando: sin más toques. */
  ocupado: boolean;
  onConfirmar: (eleccion: EleccionKw) => void;
}) {
  const [eleccion, setEleccion] = useState<EleccionKw>(ELECCION_VACIA);
  // La dinastía puesta en cada carta antes de elegirla.
  const [vistas, setVistas] = useState<Record<string, DinastiaKw>>({});

  const pista =
    eleccion.dinastia === null
      ? t.eligeDos
      : eleccion.cartas.length < 2
        ? t.eligeOtra(t.dinastia[eleccion.dinastia])
        : null;

  return (
    <div className="kw-carrusel">
      <ul className="kw-carrusel-pista">
        {mano.map((p) => {
          const c = cartaEnCarrusel(p, baneadas, eleccion, vistas[p.id] ?? null);
          const variante = varianteKw(p, c.dinastia);
          const src = urlImagenKw(variante.imagen);
          const bloqueada = !c.elegida && !c.elegible;
          const noPuede =
            bloqueada && eleccion.dinastia !== null && c.dinastia !== eleccion.dinastia;
          return (
            <li
              key={p.id}
              className={
                "kw-carta" +
                (c.elegida ? " kw-carta--elegida" : "") +
                (noPuede ? " kw-carta--apagada" : "")
              }
            >
              <div className="kw-carta-imagen">
                {src ? <img src={src} alt={variante.nombre} loading="lazy" /> : <span>{variante.nombre}</span>}
                {c.elegida && (
                  <span className="kw-carta-orden">{eleccion.cartas.indexOf(p.id) + 1}</span>
                )}
              </div>
              <p className="kw-carta-nombre">{variante.nombre}</p>
              {c.opciones.length > 1 ? (
                <div className="kw-dinastias" role="group">
                  {c.opciones.map((d) => (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={d === c.dinastia}
                      className={`kw-dinastia kw-dinastia--${d}${d === c.dinastia ? " kw-dinastia--activa" : ""}`}
                      onClick={() => setVistas((v) => ({ ...v, [p.id]: d }))}
                    >
                      {t.dinastia[d]}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="kw-dinastias">
                  <span className={`kw-dinastia kw-dinastia--${c.dinastia} kw-dinastia--activa`}>
                    {t.dinastia[c.dinastia]}
                  </span>
                </div>
              )}
              {noPuede && eleccion.dinastia && (
                <p className="kw-carta-aviso">{t.noPuedeSer(t.dinastia[eleccion.dinastia])}</p>
              )}
              <button
                type="button"
                className={c.elegida ? "kw-boton kw-boton--secundario" : "kw-boton"}
                disabled={ocupado || bloqueada}
                onClick={() =>
                  setEleccion((e) =>
                    c.elegida ? quitarCarta(e, p.id) : elegirCarta(e, p, c.dinastia, baneadas)
                  )
                }
              >
                {c.elegida ? t.quitar : t.elegir}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="kw-carrusel-pie">
        {pista && <p className="kw-pista">{pista}</p>}
        <button
          type="button"
          className="kw-boton kw-boton--grande"
          disabled={ocupado || !puedeConfirmar(eleccion)}
          aria-busy={ocupado}
          onClick={() => onConfirmar(eleccion)}
        >
          {ocupado ? t.confirmando : `${t.confirmar} (${eleccion.cartas.length}/2)`}
        </button>
      </div>
    </div>
  );
}
