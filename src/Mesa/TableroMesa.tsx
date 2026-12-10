import React from "react";
import type { Personaje } from "../data";
import { FORMA_MESA_HORIZONTAL, FORMA_MESA_VERTICAL, posicionAsiento, type AsientoMesa } from "./mesa";
import { ILUSTRACION_STEALTH, nombreEnMesa } from "./ilustraciones";
import IlustracionPersonaje from "./IlustracionPersonaje";
import { COLOR_DINASTIA, dinastiasBordeAsiento } from "./dinastias";

interface TableroMesaProps {
  /** Los asientos en el orden en que se pintan (ver asientosParaPintar). */
  asientos: AsientoMesa[] | null;
  /** El catálogo, o null mientras carga. */
  personajes: Personaje[] | null;
  personajesPorExcelId: ReadonlyMap<Personaje["excelId"], Personaje>;
  /** Con fondo elegido no se pinta el óvalo de la mesa. */
  conFondo: boolean;
  /** "Mostrar la dinastía de todos" (Gestionar): ver dinastiasBordeAsiento. */
  mostrarDinastias: boolean;
  /** El móvil está en horizontal (useHorizontal). */
  horizontal: boolean;
  /**
   * El índice (en `asientos`) del asiento de este móvil, que se pinta abajo;
   * null sin identidad (el rey arriba). Ver indicePerspectivaDe.
   */
  indicePerspectiva: number | null;
  /**
   * El temporizador del centro (TemporizadorMesa). Lo monta MesaPage, donde
   * vive su estado: la cuenta no se para al abrir una ficha.
   */
  temporizador: React.ReactNode;
  /** Pulsar un asiento con carta visible abre su ficha. */
  onAbrirFicha: (excelId: number) => void;
}

/**
 * La mesa vista desde arriba: los asientos en círculo (o en óvalo apaisado con
 * el móvil en horizontal), mirada desde el asiento de este móvil, y el
 * temporizador en el centro. Sin estado propio.
 */
export default function TableroMesa({
  asientos,
  personajes,
  personajesPorExcelId,
  conFondo,
  mostrarDinastias,
  horizontal,
  indicePerspectiva,
  temporizador,
  onAbrirFicha,
}: TableroMesaProps) {
  const totalJugadores = asientos?.length ?? 0;

  return (
    <section className="mesa-board" aria-label="Jugadores sentados alrededor de la mesa">
      {!conFondo && <div className="mesa-superficie" aria-hidden="true" />}
      {temporizador}
      {asientos?.map((asiento, indice) => {
        const anchoAsiento = Math.min(
          34,
          20 + (10 - totalJugadores) * 2.5
        );
        const { x, y } = posicionAsiento(
          indice,
          totalJugadores,
          indicePerspectiva,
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
        const dinastiasBorde = dinastiasBordeAsiento({
          estado: asiento.estado,
          dinastiaElegida: asiento.dinastia,
          dinastiaCarta: personaje?.dinastia,
          mostrarTodas: mostrarDinastias,
        });
        const colores = dinastiasBorde?.map((d) => COLOR_DINASTIA[d]);
        // Dos colores (una híbrida): arriba e izquierda uno, derecha y abajo el otro.
        const colorBorde = colores
          ? colores.length === 1
            ? colores[0]
            : `${colores[0]} ${colores[1]} ${colores[1]} ${colores[0]}`
          : undefined;
        const dinastiaVisible = dinastiasBorde?.join(" y ") ?? "";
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
            className={`mesa-asiento${colorBorde ? " mesa-asiento--dinastia" : ""}${
              totalJugadores >= 9 ? " mesa-asiento--compacto" : ""
            }${asiento.muerto ? " mesa-asiento--muerto" : ""}`}
            style={colorBorde ? { borderColor: colorBorde } : undefined}
            aria-label={`${etiquetaEstado}${
              dinastiaVisible ? `, dinastía ${dinastiaVisible}` : ""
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
