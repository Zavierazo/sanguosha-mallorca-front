import React from "react";
import CreatableSelect from "react-select/creatable";
import { MESES_ACTIVIDAD, type OpcionJugador } from "./cacheJugadores";
import type { TournamentData } from "./tipos";
import type { TorneoContinuado } from "./torneoContinuado";
import { nombreSistema, reglasDe } from "../RankingModal/sistemas";

interface PasoJugadoresProps {
  /** Marcada "Mostrar todos los jugadores": el selector no filtra por meses. */
  mostrarTodos: boolean;
  onCambiarMostrarTodos: (todos: boolean) => void;
  /**
   * La lista tiene fechas y se puede filtrar. Con la semilla del bundle
   * (navegador nuevo y BD caída) no: el texto y la casilla dirían algo falso.
   */
  filtrable: boolean;
  opciones: OpcionJugador[];
  /** Los jugadores elegidos, en orden de asiento. */
  jugadores: string[];
  /** Los jugadores tal como quedan en el selector tras el cambio. */
  onCambiarJugadores: (seleccion: string[]) => void;
  /** Si esta mesa ya jugó un torneo junta; vacío si no hay nada que decir. */
  mensajeTorneo: string;
  /** El torneo que se continúa y su sistema de puntuación, o null si es nuevo. */
  torneoContinuado: TorneoContinuado | null;
  /** Ya se ha barajado el orden: aparece "Restore Original Order". */
  aleatorizado: boolean;
  onAleatorizar: () => void;
  onRestaurarOrden: () => void;
  /** El torneo que ya jugó esta mesa, o null. */
  torneoActivo: TournamentData | null;
  onContinuarTorneo: () => void;
  /** Se están leyendo las rondas del torneo: el botón espera. */
  cargandoTorneo: boolean;
  /** La última lectura de las rondas del torneo falló (se vuelve a pulsar 🏆). */
  errorTorneo: { torneoId: string; detalle: string } | null;
  hayJugadores: boolean;
  onSiguiente: () => void;
}

/**
 * Paso 1 del asistente de Ranking: el contenido de su StepContent. Sin estado
 * propio a propósito: StepContent lo desmonta al plegarse, y todo lo que se ve
 * aquí vive en Ranking.
 */
const PasoJugadores = ({
  mostrarTodos,
  onCambiarMostrarTodos,
  filtrable,
  opciones,
  jugadores,
  onCambiarJugadores,
  mensajeTorneo,
  torneoContinuado,
  aleatorizado,
  onAleatorizar,
  onRestaurarOrden,
  torneoActivo,
  onContinuarTorneo,
  cargandoTorneo,
  errorTorneo,
  hayJugadores,
  onSiguiente,
}: PasoJugadoresProps) => (
  <>
    {/*
      Sin botón de volver a leer: si la BD falla, el aviso rojo de arriba
      (ErrorDatosRanking) tiene su Reintentar. La casilla no consulta nada:
      la lectura ya trae a todos los jugadores (ver opcionesJugadores).
    */}
    {filtrable && (
      <div className="mb-4 text-sm text-gray-700">
        <p className={mostrarTodos ? "text-gray-400 line-through" : undefined}>
          Salen los jugadores que han jugado en los últimos {MESES_ACTIVIDAD} meses.
        </p>
        <label className="mt-1 inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={mostrarTodos}
            onChange={(e) => onCambiarMostrarTodos(e.target.checked)}
          />
          Mostrar todos los jugadores
        </label>
      </div>
    )}
    <CreatableSelect
      isMulti
      isSearchable={true}
      isOptionDisabled={() => jugadores.length >= 10}
      options={opciones}
      /*
        Controlado (`value`) y no `defaultValue`.

        `defaultValue` sólo se lee al montar, así que el selector no reflejaba
        los cambios de `playerChoice` hechos desde el código: continuar un
        torneo reordenaba la mesa y las etiquetas seguían en el orden viejo. Con
        la importación de Raw Data eso pasa de ser un detalle a un problema:
        cargar una partida cambia los jugadores enteros y el selector se
        quedaría enseñando los anteriores.
      */
      value={jugadores.map((player) => ({
        value: player,
        label: player,
      }))}
      onChange={(choices) => onCambiarJugadores(choices.map((option) => option.value))}
    />
    {mensajeTorneo && (
      <div className={`mt-2 p-2 rounded text-sm ${
        mensajeTorneo.includes("🔴") 
          ? "bg-red-100 text-red-800 border border-red-300" 
          : mensajeTorneo.includes("⚠️") 
          ? "bg-yellow-100 text-yellow-800 border border-yellow-300" 
          : "bg-green-100 text-green-800 border border-green-300"
      }`}>
        {mensajeTorneo}
      </div>
    )}
    {/*
      El nivel de la partida ya no se elige aquí sino en el modal de cada
      ronda, con su aviso de "puede que hoy suba de nivel".
    */}
    {/*
      El torneo que se continúa ya no se escribe a mano: lo ponen Continue
      Tournament, guardar e importar un Raw Data (./torneoContinuado.ts).
    */}
    {torneoContinuado && (
      <p className="mt-2 text-center text-sm font-medium">
        Continuando el torneo {torneoContinuado.torneoId} · sistema{" "}
        {nombreSistema(torneoContinuado.scoringSystem)}
      </p>
    )}
    <button
      type="button"
      className="mt-2 ml-2 px-4 py-2 text-sm font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 focus:ring-4 focus:outline-none focus:ring-green-300"
      onClick={onAleatorizar}
    >
      🎲 Randomize Order
    </button>
    {aleatorizado && (
      <button
        type="button"
        className="mt-2 ml-2 px-4 py-2 text-sm font-medium text-white bg-orange-600 rounded-lg hover:bg-orange-700 focus:ring-4 focus:outline-none focus:ring-orange-300"
        onClick={onRestaurarOrden}
        title="Restaurar al orden original en que se introdujeron los jugadores"
      >
        ↩️ Restore Original Order
      </button>
    )}
    {torneoActivo && !torneoActivo.isCompleted && (
      <>
        {/*
          Se continúa con el sistema de puntuación del torneo, si el modal lo
          sabe puntuar (../RankingModal/sistemas.ts): hoy, los cuatro de la BD.
        */}
        {reglasDe(torneoActivo.scoringSystem) ? (
          <button
            type="button"
            className="mt-2 ml-2 px-4 py-2 text-sm font-medium text-white bg-purple-600 rounded-lg hover:bg-purple-700 focus:ring-4 focus:outline-none focus:ring-purple-300 disabled:bg-gray-400"
            onClick={onContinuarTorneo}
            disabled={cargandoTorneo}
          >
            {cargandoTorneo ? "🏆 Cargando…" : "🏆 Continue Tournament"}
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="mt-2 ml-2 px-4 py-2 text-sm font-medium text-white bg-gray-400 rounded-lg cursor-not-allowed"
          >
            {torneoActivo.scoringSystem
              ? `🏆 Torneo de ${nombreSistema(torneoActivo.scoringSystem)}: sistema de puntuación no disponible`
              : "🏆 Torneo sin sistema de puntuación"}
          </button>
        )}
      </>
    )}
    {errorTorneo && (
      <div role="alert" className="mt-2 text-sm text-red-700">
        <p>
          No se han podido leer las rondas del torneo {errorTorneo.torneoId}. Vuelve a
          pulsar <strong>🏆 Continue Tournament</strong>.
        </p>
        {errorTorneo.detalle && (
          <p className="mt-1 text-xs opacity-75">Detalle: {errorTorneo.detalle}</p>
        )}
      </div>
    )}
    <div className="mt-3">
      <button
        type="button"
        className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-gray-400"
        disabled={!hayJugadores}
        onClick={onSiguiente}
      >
        Siguiente: la mesa de la ronda →
      </button>
    </div>
  </>
);

export default PasoJugadores;
