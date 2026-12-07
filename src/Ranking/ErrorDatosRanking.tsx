import React from "react";
import ErrorConexion from "../ui/ErrorConexion";
import { formatearFechaCache } from "./cacheJugadores";

interface ErrorDatosRankingProps {
  /** El fallo de la última lectura. */
  detalle: string;
  /** La fecha de la copia de jugadores guardada en el navegador, o null. */
  fechaCache: string | null;
  onReintentar: () => void;
  reintentando: boolean;
}

/**
 * La base de datos no responde.
 *
 * Se enumera qué deja de funcionar en lugar de dejarlo en "ha habido un
 * error", porque esta pantalla sigue siendo usable sin base de datos y lo
 * que no hay que hacer es guardar a ciegas: sin niveles el desplegable no
 * se autocalcula, y sin torneos no hay comprobación de mesa repetida ni
 * botón para continuar. La salida es copiar el Raw Data (paso Guardar) y que
 * lo guarde un organizador cuando vuelva la conexión.
 */
const ErrorDatosRanking = ({
  detalle,
  fechaCache,
  onReintentar,
  reintentando,
}: ErrorDatosRankingProps) => (
  <div className="mx-auto max-w-2xl">
    <ErrorConexion
      que="los jugadores, los niveles y los torneos"
      detalle={detalle}
      onReintentar={onReintentar}
      reintentando={reintentando}
    >
      <p>
        Puedes seguir apuntando la partida y copiarla con el botón{" "}
        <strong>📋 Raw Data</strong> del paso Guardar, pero <strong>no</strong>{" "}
        se podrá guardar en la base de datos hasta que vuelva.
      </p>
      <ul className="mt-1 list-disc pl-5">
        <li>
          {fechaCache === null ? (
            <>
              La lista de jugadores es la que viene incluida en la web, y no
              se ha llegado a leer ninguna de la base de datos en este
              navegador: puede estar desfasada.
            </>
          ) : (
            <>
              La lista de jugadores es la de la última conexión, del{" "}
              {formatearFechaCache(fechaCache)}. Si alguien ha
              debutado después, no saldrá.
            </>
          )}
        </li>
        <li>
          El nivel de la partida no se autocalcula:{" "}
          <strong>compruébalo a mano en cada ronda</strong>, en el
          desplegable de la mesa de la ronda o del formulario de la ronda.
        </li>
        <li>
          No se avisa si esta mesa ya jugó un torneo junta, y no se puede
          continuar un torneo existente.
        </li>
      </ul>
    </ErrorConexion>
  </div>
);

export default ErrorDatosRanking;
