import React, { useState } from "react";
import type { PantallaCompleta } from "../Mesa/usePantallaCompleta";
import CadenaKw from "./CadenaKw";
import type { DinastiaKw, PersonajeKw } from "./catalogoKw";
import type { VistaKw } from "./estadoMesaKw";
import { DORSO_KW, urlImagenKw } from "./imagenesKw";
import { varianteKw } from "./reglasKw";
import type { TextosKw } from "./textosKw";

/** La palabra de Flip, la que dio el cliente, en todos los idiomas. */
const PALABRA_FLIP = "叠置";

/**
 * Las dos cartas confirmadas a pantalla completa, cada una en su mitad. Se
 * ven boca abajo hasta que su dueño las muestra. Tocar cualquiera abre el
 * menú. Todo lo que se cambia aquí sólo se ve en este móvil.
 */
export default function VistaCartasKw({
  izquierda,
  derecha,
  dinastia,
  vista,
  onCambiarVista,
  t,
  pantallaCompleta,
  onAdministrar,
}: {
  izquierda: PersonajeKw;
  derecha: PersonajeKw;
  dinastia: DinastiaKw;
  vista: VistaKw;
  onCambiarVista: (vista: VistaKw) => void;
  t: TextosKw;
  pantallaCompleta: PantallaCompleta;
  onAdministrar: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const izq = varianteKw(izquierda, dinastia);
  const der = varianteKw(derecha, dinastia);
  const cambiar = (cambio: Partial<VistaKw>) => {
    onCambiarVista({ ...vista, ...cambio });
    setMenu(false);
  };

  const mitad = (nombre: string, imagen: string, mostrada: boolean) => {
    const fichero = mostrada ? imagen : DORSO_KW;
    const src = urlImagenKw(fichero);
    return (
      <button type="button" className="kw-mitad" onClick={() => setMenu(true)} aria-haspopup="menu">
        {src ? <img src={src} alt={mostrada ? nombre : ""} /> : <span>{mostrada ? nombre : "?"}</span>}
      </button>
    );
  };

  return (
    <div className={`kw-vista${vista.flip ? " kw-vista--flip" : ""}`}>
      {mitad(izq.nombre, izq.imagen, vista.izquierda)}
      {mitad(der.nombre, der.imagen, vista.derecha)}
      {vista.chain && <CadenaKw />}
      {vista.flip && (
        <span className="kw-flip-palabra" aria-hidden="true">
          {PALABRA_FLIP}
        </span>
      )}

      {menu && (
        <div className="kw-menu-fondo" onClick={() => setMenu(false)}>
          <div
            className="kw-menu"
            role="menu"
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" role="menuitem" onClick={() => cambiar({ izquierda: !vista.izquierda })}>
              {vista.izquierda ? t.ocultar(izq.nombre) : t.mostrar(izq.nombre)}
            </button>
            <button type="button" role="menuitem" onClick={() => cambiar({ derecha: !vista.derecha })}>
              {vista.derecha ? t.ocultar(der.nombre) : t.mostrar(der.nombre)}
            </button>
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={vista.flip}
              onClick={() => cambiar({ flip: !vista.flip })}
            >
              {vista.flip ? "✔ " : ""}
              {t.flip}
            </button>
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={vista.chain}
              onClick={() => cambiar({ chain: !vista.chain })}
            >
              {vista.chain ? "✔ " : ""}
              {t.chain}
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={!pantallaCompleta.soportada}
              onClick={() => {
                pantallaCompleta.alternar();
                setMenu(false);
              }}
            >
              {pantallaCompleta.activa ? t.salirPantallaCompleta : t.pantallaCompleta}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenu(false);
                onAdministrar();
              }}
            >
              {t.administrar}
            </button>
            <button type="button" className="kw-menu-cerrar" onClick={() => setMenu(false)}>
              {t.cerrar}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
