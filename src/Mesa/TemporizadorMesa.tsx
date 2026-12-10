import React, { useEffect, useState } from "react";
import {
  accionPausa,
  colorAro,
  faseTemporizador,
  fraccionAro,
  restanteMs,
  segundosVisibles,
  type AccionTemporizador,
  type EstadoTemporizador,
} from "./temporizador";

/** El radio del aro en el viewBox de 100 × 100 (el trazo cabe dentro). */
const RADIO = 44;
const CIRCUNFERENCIA = 2 * Math.PI * RADIO;

const ICONO = {
  width: 22,
  height: 22,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

/**
 * El temporizador del centro de la mesa: el aro que se vacía (verde, amarillo
 * con 15 s y rojo con 5), el número, y pausa/continuar y reiniciar (sólo
 * iconos). En vertical los botones van encima y debajo; en horizontal, a los
 * lados. Sólo pinta: el estado es de useTemporizador (en MesaPage). Se repinta
 * cada fotograma mientras corre, y nada más: así no se repinta la mesa entera.
 */
export default function TemporizadorMesa({
  estado,
  ahora,
  error,
  horizontal,
  onMover,
}: {
  estado: EstadoTemporizador;
  /** La hora del servidor ahora (ms). */
  ahora: () => number;
  error: string | null;
  horizontal: boolean;
  onMover: (accion: AccionTemporizador) => void;
}) {
  const [, setFotograma] = useState(0);
  const t = ahora();
  const fase = faseTemporizador(estado, t);

  useEffect(() => {
    if (fase !== "corriendo") return;
    let id = 0;
    const tic = () => {
      setFotograma((n) => n + 1);
      id = window.requestAnimationFrame(tic);
    };
    id = window.requestAnimationFrame(tic);
    // Con la pestaña en segundo plano no hay fotogramas: al volver, el primer
    // fotograma ya calcula con la hora (no se atrasa).
    return () => window.cancelAnimationFrame(id);
  }, [fase, estado]);

  const segundos = segundosVisibles(restanteMs(estado, t));
  const color = colorAro(segundos);
  const fraccion = fraccionAro(estado, t);
  const pausa = accionPausa(fase);

  return (
    <div
      className={`mesa-temporizador mesa-temporizador--${color}${
        horizontal ? " mesa-temporizador--horizontal" : ""
      }${fase === "pausado" ? " mesa-temporizador--pausado" : ""}`}
    >
      <button
        type="button"
        className="mesa-temporizador-boton mesa-temporizador-boton--pausa"
        aria-label={pausa === "continuar" ? "Continuar" : "Pausar"}
        disabled={pausa === null}
        onClick={() => pausa && onMover(pausa)}
      >
        {pausa === "continuar" ? (
          <svg {...ICONO}>
            <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
          </svg>
        ) : (
          <svg {...ICONO}>
            <path d="M9 5v14M15 5v14" strokeWidth={3} />
          </svg>
        )}
      </button>
      <div
        className="mesa-temporizador-aro"
        role="timer"
        aria-label={`Temporizador: ${segundos} s${
          fase === "pausado" ? ", en pausa" : fase === "parado" ? ", parado" : ""
        }`}
      >
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle className="mesa-temporizador-pista" cx="50" cy="50" r={RADIO} strokeWidth="8" />
          <circle
            className="mesa-temporizador-progreso"
            cx="50"
            cy="50"
            r={RADIO}
            strokeWidth="8"
            strokeDasharray={CIRCUNFERENCIA}
            strokeDashoffset={CIRCUNFERENCIA * (1 - fraccion)}
            // Vacío del todo, sin el punto que deja stroke-linecap: round.
            visibility={fraccion <= 0 ? "hidden" : undefined}
          />
        </svg>
        <span className="mesa-temporizador-numero" aria-hidden="true">
          {segundos}
        </span>
      </div>
      <button
        type="button"
        className="mesa-temporizador-boton mesa-temporizador-boton--reinicio"
        aria-label="Reiniciar"
        onClick={() => onMover("reiniciar")}
      >
        <svg {...ICONO}>
          <path d="M4 12a8 8 0 1 0 2.35-5.65" />
          <path d="M4 4v4.5h4.5" />
        </svg>
      </button>
      {error && (
        <p className="mesa-temporizador-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
