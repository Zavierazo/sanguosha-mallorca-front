import React from "react";
import CreatableSelect from "react-select/creatable";
import CampoNumero from "../ui/CampoNumero";
import type { OpcionJugador } from "./cacheJugadores";
import type { TournamentData } from "./tipos";

interface PasoJugadoresProps {
  /** Meses de actividad con que se filtra el selector. */
  meses: number;
  onCambiarMeses: (meses: number) => void;
  /** El estado de la lectura de jugadores, niveles y torneos. */
  estadoActualizacion: "idle" | "updating" | "done";
  onActualizar: () => void;
  opciones: OpcionJugador[];
  /** Los jugadores elegidos, en orden de asiento. */
  jugadores: string[];
  /** Los jugadores tal como quedan en el selector tras el cambio. */
  onCambiarJugadores: (seleccion: string[]) => void;
  /** Si esta mesa ya jugó un torneo junta; vacío si no hay nada que decir. */
  mensajeTorneo: string;
  /** "Continuación de torneo", tal como está escrito. */
  torneoId: string;
  onCambiarTorneoId: (torneoId: string) => void;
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
  meses,
  onCambiarMeses,
  estadoActualizacion,
  onActualizar,
  opciones,
  jugadores,
  onCambiarJugadores,
  mensajeTorneo,
  torneoId,
  onCambiarTorneoId,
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
    <div className="flex items-center justify-center gap-2 mb-4">
      <CampoNumero
        id="monthsFilter"
        name="monthsFilter"
        min={1}
        max={120}
        valor={meses}
        onCambiar={onCambiarMeses}
        className="w-16 px-2 py-1 text-sm border border-gray-300 rounded"
        title="Número de meses hacia atrás para filtrar jugadores"
      />
      <span className="text-sm text-gray-600">meses</span>
      <button
        type="button"
        className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 focus:ring-4 focus:outline-none focus:ring-blue-300"
        onClick={onActualizar}
        title="Volver a leer jugadores, niveles y torneos de la base de datos (y la lista de personajes, si no llegó)"
        disabled={estadoActualizacion === 'updating'}
      >
        🔄 Actualizar jugadores
      </button>
      {estadoActualizacion === 'updating' && (
        <span className="text-yellow-600 text-sm font-medium">Actualizando...</span>
      )}
      {estadoActualizacion === 'done' && (
        <span className="text-green-600 text-sm font-medium">✅ Done</span>
      )}
    </div>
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
    <div className="flex items-center justify-center mt-2">
      <label htmlFor="lastTorneoId" className="text-sm font-medium">
        Continuación de torneo:
      </label>
      <input
        id="lastTorneoId"
        type="number"
        min="1"
        value={torneoId}
        onChange={(e) => onCambiarTorneoId(e.target.value)}
        className="ml-2 border border-gray-300 rounded px-2 py-1"
      />
    </div>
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
        {(torneoActivo.scoringSystem === '2024-01-01' || torneoActivo.scoringSystem === null) && (
          <button
            type="button"
            className="mt-2 ml-2 px-4 py-2 text-sm font-medium text-white bg-purple-600 rounded-lg hover:bg-purple-700 focus:ring-4 focus:outline-none focus:ring-purple-300 disabled:bg-gray-400"
            onClick={onContinuarTorneo}
            disabled={cargandoTorneo}
          >
            {cargandoTorneo ? "🏆 Cargando…" : "🏆 Continue Tournament"}
          </button>
        )}
        {torneoActivo.scoringSystem === '2021-04-01' && (
          <button
            type="button"
            className="mt-2 ml-2 px-4 py-2 text-sm font-medium text-white bg-orange-600 rounded-lg hover:bg-orange-700 focus:ring-4 focus:outline-none focus:ring-orange-300"
            onClick={onContinuarTorneo}
          >
            🏆 Torneo de 2021
          </button>
        )}
        {torneoActivo.scoringSystem && torneoActivo.scoringSystem < '2021-04-01' && (
          <button
            type="button"
            disabled
            className="mt-2 ml-2 px-4 py-2 text-sm font-medium text-white bg-gray-400 rounded-lg cursor-not-allowed"
          >
            🏆 Torneo anterior a 2021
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
