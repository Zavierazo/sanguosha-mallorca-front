import React, { useLayoutEffect, useRef } from "react";
import type { Personaje } from "../data";
import { cartasDelCarrusel } from "./estadoPanel";
import IlustracionPersonaje from "./IlustracionPersonaje";
import { nombreEnMesa } from "./ilustraciones";

export const urlPublica = (fichero: string) => `${import.meta.env.BASE_URL}${fichero}`;
export interface CartaMano {
  personaje: Personaje;
  /** Del mazo de reyes (sólo el rey las tiene). */
  deRey: boolean;
}

/**
 * La mano: un carrusel con la ilustración completa de cada carta. Tocar la
 * imagen abre la ficha (y al volver, el carrusel sigue en esa carta); el
 * botón de debajo la elige. "Ocultar" la quita del carrusel en este móvil,
 * para ir descartando (también mientras se espera al rey), y "Mostrar
 * ocultas" las devuelve todas: ver `cartasDelCarrusel`.
 */
export function CarruselMano({
  cartas: mano,
  elegida,
  inicial,
  bloqueo,
  ocupado,
  ocultas,
  onElegir,
  onAbrirFicha,
  onOcultar,
  onMostrarOcultas,
}: {
  cartas: CartaMano[];
  elegida: number | null;
  /** La carta en la que arranca el carrusel (la última cuya ficha se abrió). */
  inicial: number | null;
  /** Por qué no se puede elegir ahora, o null si se puede. */
  bloqueo: string | null;
  ocupado: boolean;
  /** Las cartas que he quitado del carrusel. */
  ocultas: readonly number[];
  onElegir: (excelId: number) => void;
  /**
   * Abre la ficha de `excelId`. `carrusel`: las cartas a la vista, en su orden
   * (sin las ocultas), que "Siguiente" recorre en la ficha.
   */
  onAbrirFicha: (excelId: number, carrusel: number[]) => void;
  onOcultar: (excelId: number) => void;
  onMostrarOcultas: () => void;
}) {
  const { visibles: cartas, numOcultas, puedeOcultar } = cartasDelCarrusel(mano, ocultas, elegida);
  // Lo que "Siguiente" recorre en la ficha: lo que se ve aquí, no la mano entera.
  const idsVisibles = cartas.map((c) => c.personaje.excelId);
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
    // Pasa si el tramo del nivel no da cartas para todos (la BD reparte las
    // que haya). Gestionar ya no asigna cartas: la apunta el host en Ranking.
    return (
      <p className="mesa-hoja-aviso">
        No te ha tocado ninguna carta: no quedaban en el mazo. Elige tu personaje sin la web
        y díselo al host, que lo apuntará al cerrar la ronda.
      </p>
    );
  }

  return (
    <div className="mesa-carrusel">
      <ul ref={pista} className="mesa-carrusel-pista">
        {cartas.map(({ personaje: p, deRey }) => {
          const id = p.excelId;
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
                onClick={() => onAbrirFicha(id, idsVisibles)}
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
              <div className="mesa-carrusel-botones">
                {puedeOcultar(id) && (
                  <button
                    type="button"
                    className="mesa-hoja-secundario"
                    aria-label={`Ocultar ${nombreEnMesa(p)}`}
                    onClick={() => onOcultar(id)}
                  >
                    Ocultar
                  </button>
                )}
                <button
                  type="button"
                  className="mesa-hoja-principal"
                  disabled={ocupado || bloqueo !== null || esElegida}
                  onClick={() => onElegir(id)}
                >
                  {esElegida ? "✔ Elegido" : "Elegir"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {numOcultas > 0 && (
        <button type="button" className="mesa-hoja-secundario" onClick={onMostrarOcultas}>
          Mostrar ocultas ({numOcultas})
        </button>
      )}
      {bloqueo && <p className="mesa-hoja-aviso">{bloqueo}</p>}
    </div>
  );
}
