import React from "react";
import { Link } from "react-router-dom";
import type { Personaje } from "../../data";
import IlustracionPersonaje from "../../Mesa/IlustracionPersonaje";
import { nombreEnMesa } from "../../Mesa/ilustraciones";
import type { EstadisticaCarta } from "./agregarPersonajes";

interface Props {
  /** Lo que se enseña de la carta guardada (también la usa ../../Historial). */
  carta: Pick<EstadisticaCarta, "nombre" | "expansion" | "version">;
  /** La carta del Excel; null si no se encontró o el catálogo no ha cargado. */
  personaje: Personaje | null;
  /** El catálogo aún se está cargando: no se pide imagen todavía. */
  cargando: boolean;
}

/**
 * Cara del personaje (la parte de arriba de la ilustración, recortada a un
 * cuadrado pequeño) con el nombre y, debajo, expansión, versión y wgt: dos filas del
 * top pueden ser la misma figura de otra expansión. Si la carta está en el
 * Excel, todo es un enlace a su ficha (`/mesa?ficha=<excelId>`); el estado
 * `desdeEstadisticas` hace que volver desde la ficha sea ir atrás.
 */
export default function MiniaturaPersonaje({ carta, personaje, cargando }: Props) {
  const nombre = personaje ? nombreEnMesa(personaje) : carta.nombre;
  // El wgt (nivel) sale del Excel: `personajes` ya no lo guarda (script 28).
  // Sin carta resuelta no se enseña.
  const detalle = [
    carta.expansion,
    carta.version,
    personaje ? `wgt ${personaje.nivel.toLocaleString("es-ES")}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const contenido = (
    <>
      <span
        className="inline-block h-9 w-9 shrink-0 overflow-hidden rounded bg-slate-200"
        aria-hidden="true"
      >
        {!cargando && (
          <IlustracionPersonaje
            imagen={personaje?.imagen}
            alt=""
            className="h-full w-full object-cover object-top"
          />
        )}
      </span>
      <span className="min-w-0 leading-tight">
        <span className="block truncate font-semibold">{nombre}</span>
        {detalle && (
          <span className="block truncate text-xs font-normal text-slate-500">
            {detalle}
          </span>
        )}
      </span>
    </>
  );

  if (personaje?.excelId === undefined) {
    return <span className="flex items-center gap-2 text-slate-800">{contenido}</span>;
  }
  return (
    <Link
      to={`/mesa?ficha=${personaje.excelId}`}
      state={{ desdeEstadisticas: true }}
      className="flex items-center gap-2 text-blue-700 hover:underline"
      title={`Ver la ficha de ${nombre}`}
    >
      {contenido}
    </Link>
  );
}
