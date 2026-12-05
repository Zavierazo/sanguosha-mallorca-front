import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Personaje } from "../data";
import { imagenRol, NOMBRE_ROL, type FaseMesa, type RolMesa } from "./estadoMesa";
import IlustracionPersonaje from "./IlustracionPersonaje";
import { nombreEnMesa } from "./ilustraciones";

/** Cuánto se ve el rol al tocar el dorso, ya revelada la mesa. */
const MIRAR_ROL_MS = 5000;

export const urlPublica = (fichero: string) => `${import.meta.env.BASE_URL}${fichero}`;

/** Mi rol en una mesa automática, tal como lo conoce este dispositivo. */
export interface MiRolMesa {
  posicion: number;
  /** null mientras no se conoce (cargando o rolOculto). */
  rol: RolMesa | null;
  rolOculto: boolean;
}

/**
 * El icono del rol propio, en la esquina de arriba a la derecha de mi asiento
 * (mesa con reparto automático): el rol mientras se elige y la máscara en
 * cuanto se revela la mesa. Ya revelada, tocar la máscara enseña el rol 5
 * segundos. Va fuera del botón del asiento (no se anidan botones), así que
 * tocarlo no abre la ficha.
 */
export function IconoRol({ rol, rolOculto, fase }: Omit<MiRolMesa, "posicion"> & { fase: FaseMesa }) {
  const [mirando, setMirando] = useState(false);
  useEffect(() => {
    if (!mirando) return;
    const t = window.setTimeout(() => setMirando(false), MIRAR_ROL_MS);
    return () => window.clearTimeout(t);
  }, [mirando]);

  const imagen = <img src={urlPublica(imagenRol(rol, fase, mirando))} alt="" />;
  const verRol = fase === "revelada" && rol !== null;
  const etiqueta = rolOculto
    ? "Rol no disponible en este dispositivo"
    : rol === null
      ? "Cargando tu rol…"
      : verRol && !mirando
        ? "Toca para ver tu rol 5 segundos"
        : `Tu rol: ${NOMBRE_ROL[rol]}`;

  return verRol ? (
    <button
      type="button"
      className="mesa-asiento-rol"
      aria-label={etiqueta}
      title={etiqueta}
      onClick={() => setMirando(true)}
    >
      {imagen}
    </button>
  ) : (
    <span className="mesa-asiento-rol" role="img" aria-label={etiqueta} title={etiqueta}>
      {imagen}
    </span>
  );
}

export interface CartaMano {
  personaje: Personaje;
  /** Del mazo de reyes (sólo el rey las tiene). */
  deRey: boolean;
}

/**
 * La mano: un carrusel con la ilustración completa de cada carta. Tocar la
 * imagen abre la ficha (y al volver, el carrusel sigue en esa carta); el
 * botón de debajo la elige.
 */
export function CarruselMano({
  cartas,
  elegida,
  inicial,
  bloqueo,
  ocupado,
  onElegir,
  onAbrirFicha,
}: {
  cartas: CartaMano[];
  elegida: number | null;
  /** La carta en la que arranca el carrusel (la última cuya ficha se abrió). */
  inicial: number | null;
  /** Por qué no se puede elegir ahora, o null si se puede. */
  bloqueo: string | null;
  ocupado: boolean;
  onElegir: (excelId: number) => void;
  onAbrirFicha: (excelId: number) => void;
}) {
  const pista = useRef<HTMLUListElement>(null);
  const centrada = useRef(false);

  // Volver de la ficha a la misma carta: se centra sin animación una sola vez,
  // en cuanto hay cartas (el catálogo puede llegar después). Luego manda el dedo.
  useLayoutEffect(() => {
    const ul = pista.current;
    if (centrada.current || !ul || cartas.length === 0) return;
    centrada.current = true;
    if (inicial === null) return;
    const li = ul.querySelector<HTMLElement>(`[data-excel-id="${inicial}"]`);
    if (li) ul.scrollLeft = li.offsetLeft - (ul.clientWidth - li.clientWidth) / 2;
  }, [cartas.length, inicial]);

  if (cartas.length === 0) {
    return <p className="mesa-hoja-aviso">No te ha tocado ninguna carta: pide al host que te asigne una desde Gestionar.</p>;
  }

  return (
    <div className="mesa-carrusel">
      <ul ref={pista} className="mesa-carrusel-pista">
        {cartas.map(({ personaje: p, deRey }) => {
          const id = p.excelId as number;
          const esElegida = elegida === id;
          return (
            <li
              key={id}
              data-excel-id={id}
              className={`mesa-carrusel-carta${esElegida ? " mesa-carrusel-carta--elegida" : ""}`}
            >
              <button
                type="button"
                className="mesa-carrusel-imagen"
                aria-label={`Ver la ficha de ${nombreEnMesa(p)}`}
                onClick={() => onAbrirFicha(id)}
              >
                <IlustracionPersonaje imagen={p.imagen} alt="" />
                {deRey && <span className="mesa-carrusel-rey" title="Carta del mazo de reyes">👑</span>}
              </button>
              <p className="mesa-carrusel-nombre">
                <strong>{nombreEnMesa(p)}</strong>
                <span>
                  {[p.expansion, p.dinastia, p.esStealth ? "stealth" : null]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </p>
              <button
                type="button"
                className="mesa-hoja-principal"
                disabled={ocupado || bloqueo !== null || esElegida}
                onClick={() => onElegir(id)}
              >
                {esElegida ? "✔ Elegido" : "Elegir"}
              </button>
            </li>
          );
        })}
      </ul>
      {bloqueo && <p className="mesa-hoja-aviso">{bloqueo}</p>}
    </div>
  );
}
