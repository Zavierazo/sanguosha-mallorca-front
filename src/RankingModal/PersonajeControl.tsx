import React from "react";
import {
  and,
  isStringControl,
  optionIs,
  rankWith,
  type ControlProps,
  type RankedTester,
} from "@jsonforms/core";
import { withJsonFormsControlProps } from "@jsonforms/react";
import type { PersonajeCatalogo } from "../Ranking/personajes";
import { SelectorPersonaje } from "../Ranking/SelectorPersonaje";

/**
 * Las cartas del campo Personaje. Van por contexto y NO por el `config` de
 * JsonForms: los controles de material-renderers hacen
 * `merge({}, config, uischema.options)` (lodash, copia profunda) en cada
 * render, y con ~1600 cartas en el config cada control copiaba el catálogo
 * entero cada vez que se pintaba. Era ~90 % del tiempo de abrir, cerrar y
 * cambiar algo en el modal (medido con Edge el 2026-12-09: abrir con 10
 * jugadores pasó de ~20 s a menos de 1 s con la CPU 4× más lenta).
 */
export interface CartasPersonaje {
  /**
   * Las cartas que se ofrecen (las del mazo de la ronda). null: el catálogo
   * no ha cargado (o falló). El campo se deshabilita.
   */
  personajes: PersonajeCatalogo[] | null;
  /** El catálogo entero: resuelve el valor ya apuntado (ver SelectorPersonaje). */
  catalogo: PersonajeCatalogo[] | null;
}
export const ContextoCartasPersonaje = React.createContext<CartasPersonaje>({
  personajes: null,
  catalogo: null,
});

/**
 * Lo que el modal pasa en el `config` de JsonForms para este control. Sólo
 * cosas pequeñas: ver `CartasPersonaje`.
 *
 * Va por `config` y no cerrando el renderer sobre las props del modal porque un
 * renderer nuevo en cada render obligaría a JsonForms a desmontar y volver a
 * montar el campo, y el Autocomplete perdería el foco a mitad de escribir.
 */
export interface ConfigPersonaje {
  /** El nivel del desplegable de la partida. */
  nivel: number;
  /** `excelID` de la carta seleccionada para cada jugador. */
  excelIdsSeleccionados: Record<string, number | null>;
  onCambiarExcelIdSeleccionado: (jugador: string, fila: number | null) => void;
  /**
   * Jugadores cuyo personaje viene de la Mesa compartida: el campo sale de
   * sólo lectura (se cambia en la Mesa). Ausente: todos editables.
   */
  jugadoresDesdeMesa?: ReadonlySet<string>;
}

/**
 * El campo Personaje del modal de ronda: SelectorPersonaje adaptado a
 * JsonForms (el nombre va al `data` del formulario; la carta elegida, por
 * config; las cartas que se ofrecen, por `ContextoCartasPersonaje`).
 */
const PersonajeControlBase = ({
  data,
  handleChange,
  path,
  label,
  config,
  uischema,
  enabled,
}: ControlProps) => {
  const { personajes, catalogo } = React.useContext(ContextoCartasPersonaje);
  const {
    nivel,
    excelIdsSeleccionados,
    onCambiarExcelIdSeleccionado,
    jugadoresDesdeMesa,
  } = (config ?? {}) as Partial<ConfigPersonaje>;
  const jugador = (uischema.options?.jugador as string | undefined) ?? "";
  const desdeMesa = jugadoresDesdeMesa?.has(jugador) ?? false;

  return (
    <SelectorPersonaje
      personajes={personajes ?? null}
      catalogo={catalogo ?? null}
      nivel={nivel ?? 0}
      valor={typeof data === "string" ? data : null}
      excelId={excelIdsSeleccionados?.[jugador]}
      onChange={(excelId, nombre) => {
        onCambiarExcelIdSeleccionado?.(jugador, excelId);
        handleChange(path, nombre ?? undefined);
      }}
      disabled={!enabled || desdeMesa}
      label={desdeMesa ? `${label || "Personaje"} (de la mesa)` : label}
      ariaLabel={jugador ? `Personaje de ${jugador}` : "Personaje"}
    />
  );
};

export const PersonajeControl = withJsonFormsControlProps(PersonajeControlBase);

/**
 * Se aplica a los controles de texto con `options.personaje: true`. El rango
 * tiene que ganar al renderer de texto de material-renderers (rango 1).
 */
export const personajeControlTester: RankedTester = rankWith(
  10,
  and(isStringControl, optionIs("personaje", true))
);
