import React from "react";
import type { Dispatch, SetStateAction } from "react";
import type { Personaje } from "../data";
import { FORMA_MESA_HORIZONTAL, FORMA_MESA_VERTICAL, posicionAsiento, type AsientoMesa } from "./mesa";
import { ILUSTRACION_STEALTH, nombreEnMesa } from "./ilustraciones";
import IlustracionPersonaje from "./IlustracionPersonaje";
import { COLOR_DINASTIA } from "./dinastias";
import type { PantallaCompleta } from "./usePantallaCompleta";

interface TableroMesaProps {
  /** Los asientos en el orden en que se pintan (ver asientosParaPintar). */
  asientos: AsientoMesa[] | null;
  /** El catálogo, o null mientras carga. */
  personajes: Personaje[] | null;
  personajesPorExcelId: ReadonlyMap<Personaje["excelId"], Personaje>;
  /** Con fondo elegido no se pinta el óvalo de la mesa. */
  conFondo: boolean;
  /** El móvil está en horizontal (useHorizontal). */
  horizontal: boolean;
  /** Desde qué jugador se mira la mesa, o null (la de por defecto). */
  jugadorPerspectiva: string | null;
  setJugadorPerspectiva: (jugadorId: string) => void;
  /**
   * El menú de perspectiva. Vive en MesaPage y no aquí: el tablero se
   * desmonta al abrir una ficha, y al volver el menú tiene que seguir como
   * estaba. Su Escape está en MesaPage y no actúa con la ficha abierta.
   */
  selectorPerspectivaAbierto: boolean;
  setSelectorPerspectivaAbierto: Dispatch<SetStateAction<boolean>>;
  /** La opción "Pantalla completa" del menú del ojo (usePantallaCompleta, en MesaPage). */
  pantallaCompleta: PantallaCompleta;
  /** Pulsar un asiento con carta visible abre su ficha. */
  onAbrirFicha: (excelId: number) => void;
}

/**
 * La mesa vista desde arriba: los asientos en círculo (o en óvalo apaisado con
 * el móvil en horizontal) y el selector de perspectiva en el centro. Sin
 * estado propio.
 */
export default function TableroMesa({
  asientos,
  personajes,
  personajesPorExcelId,
  conFondo,
  horizontal,
  jugadorPerspectiva,
  setJugadorPerspectiva,
  selectorPerspectivaAbierto,
  setSelectorPerspectivaAbierto,
  pantallaCompleta,
  onAbrirFicha,
}: TableroMesaProps) {
  const totalJugadores = asientos?.length ?? 0;
  const indicePerspectiva = jugadorPerspectiva === null
    ? null
    : asientos?.findIndex(
        ({ jugadorId }) => jugadorId === jugadorPerspectiva
      ) ?? -1;

  return (
    <section className="mesa-board" aria-label="Jugadores sentados alrededor de la mesa">
      {!conFondo && <div className="mesa-superficie" aria-hidden="true" />}
      <div className="mesa-selector-perspectiva">
        <button
          type="button"
          className="mesa-selector-perspectiva-boton"
          aria-label="Opciones de visualización"
          aria-expanded={selectorPerspectivaAbierto}
          aria-controls="mesa-selector-jugadores"
          onClick={() => setSelectorPerspectivaAbierto((abierto) => !abierto)}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="24"
            height="24"
            fill="none"
          >
            <path
              d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <circle cx="12" cy="12" r="2.8" stroke="currentColor" strokeWidth="1.8" />
          </svg>
        </button>
        {selectorPerspectivaAbierto && (
          <div
            id="mesa-selector-jugadores"
            className="mesa-selector-perspectiva-menu"
            role="group"
            aria-label="Opciones de visualización: orientar la mesa hacia un jugador y pantalla completa"
          >
            {asientos?.map((asiento) => (
              <button
                type="button"
                className="mesa-selector-jugador"
                key={asiento.jugadorId}
                aria-pressed={jugadorPerspectiva === asiento.jugadorId}
                onClick={() => {
                  setJugadorPerspectiva(asiento.jugadorId);
                  setSelectorPerspectivaAbierto(false);
                }}
              >
                {asiento.jugadorId}
              </button>
            ))}
            {/* En iPhone (y donde el navegador no la permita) no sale. */}
            {pantallaCompleta.soportada && (
              <>
                <hr className="mesa-selector-separador" />
                <button
                  type="button"
                  className="mesa-selector-jugador mesa-selector-opcion"
                  onClick={() => {
                    pantallaCompleta.alternar();
                    setSelectorPerspectivaAbierto(false);
                  }}
                >
                  {pantallaCompleta.activa ? "Salir de pantalla completa" : "⛶ Pantalla completa"}
                </button>
              </>
            )}
          </div>
        )}
      </div>
      {asientos?.map((asiento, indice) => {
        const anchoAsiento = Math.min(
          34,
          20 + (10 - totalJugadores) * 2.5
        );
        const { x, y } = posicionAsiento(
          indice,
          totalJugadores,
          indicePerspectiva === null || indicePerspectiva < 0
            ? null
            : indicePerspectiva,
          horizontal ? FORMA_MESA_HORIZONTAL : FORMA_MESA_VERTICAL
        );
        const personaje = asiento.excelIdPersonaje
          ? personajesPorExcelId.get(asiento.excelIdPersonaje)
          : undefined;
        // "listo": ya ha elegido, aún no se enseña. "stealth":
        // hidden_image.jpg hasta que su dueño lo revela.
        const stealth = asiento.estado === "stealth";
        const listo = asiento.estado === "listo";
        const tituloPersonaje = stealth
          ? "Stealth"
          : asiento.excelIdPersonaje
            ? personajes === null
              ? "Cargando…"
              : personaje
                ? nombreEnMesa(personaje)
                : `Personaje ${asiento.excelIdPersonaje} no encontrado`
            : listo
              ? "elegido"
              : "pendiente";
        const pendiente = asiento.excelIdPersonaje === null && !stealth;
        const colorDinastia = asiento.dinastia
          ? COLOR_DINASTIA[asiento.dinastia]
          : undefined;
        const etiquetaEstado = stealth
          ? "Personaje con stealth, oculto"
          : listo
            ? "Personaje elegido, aún sin revelar"
            : pendiente
              ? "Personaje pendiente"
              : tituloPersonaje;

        // El hueco coloca el asiento (posición, ancho y la variable del alto
        // de la ilustración, ver Mesa.css); el botón lo llena.
        return (
          <div
            className="mesa-asiento-hueco"
            key={`${asiento.jugadorId}-${indice}`}
            style={{
              left: `${x}%`,
              top: `${y}%`,
              // El % del translate se mide sobre el propio asiento: ver posicionAsiento.
              transform: `translate(-${x}%, -${y}%)`,
              width: `${anchoAsiento}%`,
            }}
          >
          <button
            type="button"
            className={`mesa-asiento${colorDinastia ? " mesa-asiento--dinastia" : ""}${
              totalJugadores >= 9 ? " mesa-asiento--compacto" : ""
            }${asiento.muerto ? " mesa-asiento--muerto" : ""}`}
            style={colorDinastia ? { borderColor: colorDinastia } : undefined}
            aria-label={`${etiquetaEstado}${
              asiento.dinastia ? `, dinastía ${asiento.dinastia}` : ""
            }, ${asiento.esRey ? "rey " : ""}${asiento.jugadorId}${
              asiento.muerto ? ", muerto" : ""
            }`}
            disabled={asiento.excelIdPersonaje === null}
            onClick={() => {
              if (asiento.excelIdPersonaje !== null) {
                onAbrirFicha(asiento.excelIdPersonaje);
              }
            }}
          >
            <span className="mesa-numero">{indice + 1}</span>
            <span
              className={`mesa-ilustracion${
                pendiente ? " mesa-ilustracion--pendiente" : ""
              }`}
              aria-hidden="true"
            >
              {/* Mientras carga el catálogo no se pide nada: si no, se
                  bajaría la silueta para cambiarla enseguida. */}
              {(personajes !== null || pendiente || stealth) && (
                <IlustracionPersonaje
                  imagen={stealth ? ILUSTRACION_STEALTH : personaje?.imagen}
                  alt=""
                />
              )}
            </span>
            <strong
              className={`mesa-personaje ${personaje || stealth ? "" : "mesa-pendiente"}`}
              title={tituloPersonaje}
            >
              {tituloPersonaje}
            </strong>
            <span className="mesa-jugador">
              {asiento.muerto && <span aria-hidden="true">💀 </span>}
              {asiento.esRey && <span aria-hidden="true">👑 </span>}
              {asiento.jugadorId}
            </span>
          </button>
          </div>
        );
      })}
    </section>
  );
}
