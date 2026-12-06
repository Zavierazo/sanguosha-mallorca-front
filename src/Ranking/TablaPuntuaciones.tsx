import React from "react";
import type { PlayerScore } from "./tipos";

interface TablaPuntuacionesProps {
  /** Los jugadores, en orden de asiento: una columna por jugador. */
  jugadores: string[];
  /** Ronda x jugador, en el mismo orden que `jugadores`. */
  playerScores: PlayerScore[][];
  /** El "+" de cada fila: abre el modal de esa ronda. */
  onAbrirRonda: (ronda: number) => void;
}

/**
 * La tabla de puntuaciones de Ranking: una fila por ronda (tantas como
 * jugadores) y la de totales. Sólo pinta; las rondas se apuntan en el modal.
 */
const TablaPuntuaciones = ({
  jugadores: playerChoice,
  playerScores,
  onAbrirRonda: openModal,
}: TablaPuntuacionesProps) => {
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
          ).map((round, index) => (
            <tr key={index} className="bg-gray-50 text-center">
              <td className="p-2 border-r">
                <div className="flex items-center justify-center gap-2">
                  <span>{round}</span>
                  <button
                    type="button"
                    className="px-2 py-1 text-xs font-medium text-center text-white bg-blue-700 rounded-lg hover:bg-blue-800 focus:ring-4 focus:outline-none focus:ring-blue-300"
                    onClick={() => openModal(round)}
                    aria-label={`Apuntar o corregir la ronda ${round}`}
                    title={`Apuntar o corregir la ronda ${round}`}
                  >
                    +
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
                        {playerScores[index][playerIndex].personaje}
                      </div>
                    )}
                </td>
              ))}
            </tr>
          ))}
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
    </>
  );
};

export default TablaPuntuaciones;
