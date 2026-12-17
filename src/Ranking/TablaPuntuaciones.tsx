import React, { useMemo } from "react";
import type { Personaje } from "../data";
import { nombreApuntado } from "../data/nombrePersonaje";
import { rondaGuardada } from "./rawDataPantalla";
import type { PlayerScore } from "./tipos";

interface TablaPuntuacionesProps {
  /** Los jugadores, en orden de asiento: una columna por jugador. */
  jugadores: string[];
  /** Ronda x jugador, en el mismo orden que `jugadores`. */
  playerScores: PlayerScore[][];
  /** El "+" de cada fila: abre el modal de esa ronda. */
  onAbrirRonda: (ronda: number) => void;
  /**
   * La ronda cuyo modal se está abriendo, o null. Mientras, su «+» enseña ⏳ y
   * ninguno se puede pulsar (abrir tarda segundos en el móvil).
   */
  rondaAbriendo?: number | null;
  /**
   * El catálogo, o null mientras no llega: sólo para enseñar el personaje con
   * su `Prefijo_EN` ("SP Cao Cao"). Sin él sale el nombre guardado.
   */
  personajes?: readonly Personaje[] | null;
}

/**
 * La tabla de puntuaciones de Ranking: una fila por ronda (tantas como
 * jugadores) y la de totales. Sólo pinta; las rondas se apuntan en el modal.
 *
 * Una ronda ya guardada en la base de datos (`rondaGuardada`: la trajo
 * Continue Tournament o se guardó en esta sesión) sale en azul y con el «+»
 * deshabilitado: reapuntarla la volvería a enviar, y la base de datos
 * rechazaría el guardado entero. Por la API no se puede corregir.
 */
const TablaPuntuaciones = ({
  jugadores: playerChoice,
  playerScores,
  onAbrirRonda: openModal,
  rondaAbriendo = null,
  personajes = null,
}: TablaPuntuacionesProps) => {
  const hayGuardadas = playerScores.some(rondaGuardada);
  const cartaPorExcelId = useMemo(
    () => new Map((personajes ?? []).map((p) => [p.excelId, p])),
    [personajes]
  );
  const nombreDeCelda = (score: PlayerScore): string =>
    nombreApuntado(
      score.personaje ?? "",
      score.excelIdPersonaje == null ? undefined : cartaPorExcelId.get(score.excelIdPersonaje)
    );
  return playerChoice.length < 5 || playerChoice.length > 10 ? (
    <h2>Number of players must be between 5 and 10 players.</h2>
  ) : (
    <>
      <table className="w-full border">
        <thead>
          <tr className="bg-gray-50 border-b">
            <th className="p-2 border-r text-sm font-thin text-gray-500">
              <div className="flex items-center justify-center">
                Game
              </div>
            </th>
            {playerChoice.map((player, index) => (
              <th
                key={index}
                className="p-2 border-r text-sm font-thin text-gray-500"
              >
                <div className="flex items-center justify-center">
                  {player}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from(
            { length: playerChoice.length },
            (_, i) => i + 1
          ).map((round, index) => {
            const guardada = rondaGuardada(playerScores[index]);
            const abriendo = rondaAbriendo === round;
            const etiqueta = guardada
              ? `Ronda ${round}: ya guardada, no se puede corregir`
              : abriendo
                ? `Abriendo la ronda ${round}…`
                : `Apuntar o corregir la ronda ${round}`;
            return (
              <tr key={index} className="bg-gray-50 text-center">
                <td className="p-2 border-r">
                  <div className="flex items-center justify-center gap-2">
                    <span>{round}</span>
                    <button
                      type="button"
                      className={
                        "px-2 py-1 text-xs font-medium text-center rounded-lg " +
                        (guardada
                          ? "text-gray-500 bg-gray-200 cursor-not-allowed"
                          : rondaAbriendo !== null
                            ? "text-white bg-blue-700 opacity-60 cursor-wait"
                            : "text-white bg-blue-700 hover:bg-blue-800 focus:ring-4 focus:outline-none focus:ring-blue-300")
                      }
                      disabled={guardada || rondaAbriendo !== null}
                      onClick={() => openModal(round)}
                      aria-label={etiqueta}
                      aria-busy={abriendo}
                      title={etiqueta}
                    >
                      {abriendo ? "⏳" : "+"}
                    </button>
                  </div>
                </td>
                {playerChoice.map((player, playerIndex) => (
                  <td
                    key={playerIndex}
                    className={
                      "p-2 border-r" +
                      (playerScores[index]?.[playerIndex]?.winner
                        ? " font-bold"
                        : "") +
                      (playerScores[index]?.[playerIndex]?.alive
                        ? ""
                        : " text-red-500") +
                      (playerScores[index]?.[playerIndex]?.imported
                        ? " bg-blue-50 border-l-4 border-l-blue-400"
                        : "")
                    }
                  >
                    {playerScores[index]?.[playerIndex]?.role &&
                      playerScores[index][playerIndex].role +
                        " " +
                        playerScores[index][playerIndex]?.score}
                    {playerScores[index]?.[playerIndex]?.role &&
                      playerScores[index][playerIndex]?.personaje && (
                        <div className="text-xs font-normal text-gray-600">
                          {nombreDeCelda(playerScores[index][playerIndex])}
                        </div>
                      )}
                  </td>
                ))}
              </tr>
            );
          })}
            {/* Fila de sumatorio */}
          <tr className="bg-gray-200 font-bold">
            <td className="p-2 border-r text-right">Total</td>
            {playerChoice.map((player, playerIndex) => {
              // Suma los puntos de este jugador en todas las rondas no vacías
              const total = playerScores.reduce((sum, round) => {
                const score = round?.[playerIndex]?.score;
                return typeof score === "number" ? sum + score : sum;
              }, 0);
              return (
                <td key={playerIndex} className="p-2 border-r">
                  {total}
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>
      {/*
        En el móvil el `title` del «+» deshabilitado no se ve: sin esta línea,
        tocarlo no haría nada y nadie sabría por qué.
      */}
      {hayGuardadas && (
        <p className="mt-2 text-left text-sm text-gray-600">
          Las rondas en azul ya están guardadas en la base de datos: no se pueden
          corregir desde aquí.
        </p>
      )}
    </>
  );
};

export default TablaPuntuaciones;
