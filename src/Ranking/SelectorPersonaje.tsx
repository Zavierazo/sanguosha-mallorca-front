import React, { useMemo } from "react";
import Autocomplete, { createFilterOptions } from "@mui/material/Autocomplete";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import {
  GRUPO_OTROS,
  claveOpcionPersonaje,
  etiquetaOpcionPersonaje,
  excelIdPersonajePorNivel,
  grupoDelNivel,
  sugerenciasPersonajeCompartidas,
  type PersonajeCatalogo,
  type OpcionPersonaje,
} from "./personajes";

const filtrarOpciones = createFilterOptions<OpcionPersonaje>({ limit: 100 });
const opcionesVacias: OpcionPersonaje[] = [];

export interface SelectorPersonajeProps {
  /** null: el catálogo no ha cargado (o falló). El campo se deshabilita. */
  personajes: PersonajeCatalogo[] | null;
  /** El nivel de la partida: decide el tramo sugerido. */
  nivel: number;
  /** Nombre del personaje elegido, o null. */
  valor: string | null;
  /** `excelID` de la carta elegida: desambigua el mismo nombre en varios niveles. */
  excelId: number | null | undefined;
  onChange: (excelId: number | null, nombre: string | null) => void;
  disabled?: boolean;
  /**
   * Sin el aspa: no se puede dejar vacío. "Tu personaje" de la Mesa, donde la
   * BD no deja quitar la carta propia (elegir_mi_personaje, script 34).
   */
  sinVaciar?: boolean;
  label?: string;
  ariaLabel?: string;
}

/**
 * Campo de personaje: un Autocomplete de MUI que sugiere primero los del tramo
 * del nivel de la partida y debajo el resto del catálogo.
 *
 * Lo usan el modal de ronda (envuelto en JsonForms, ver
 * ../RankingModal/PersonajeControl.tsx) y la Mesa compartida, para que en los
 * dos sitios se elija igual.
 *
 * Sin texto libre (`freeSolo` desactivado): sólo se puede elegir del catálogo.
 * Opcional: el aspa lo deja vacío (salvo con `sinVaciar`).
 */
export function SelectorPersonaje({
  personajes,
  nivel,
  valor: valorCrudo,
  excelId,
  onChange,
  disabled = false,
  sinVaciar = false,
  label,
  ariaLabel,
}: SelectorPersonajeProps) {
  const valor = valorCrudo?.trim() ? valorCrudo.trim() : null;
  const [catalogoAbierto, setCatalogoAbierto] = React.useState(false);

  const opciones = useMemo<OpcionPersonaje[]>(() => {
    const base =
      catalogoAbierto && personajes
        ? sugerenciasPersonajeCompartidas(personajes, nivel)
        : opcionesVacias;
    // Un valor que ya no está en el catálogo (se recargó después de apuntarlo)
    // se enseña igual, para que se vea y se pueda cambiar.
    if (valor && !base.some((o) => o.nombre.toLowerCase() === valor.toLowerCase())) {
      const excelIdResuelto =
        excelId ?? excelIdPersonajePorNivel(personajes ?? [], valor, nivel);
      const personajeSeleccionado = personajes?.find(
        (personaje) =>
          personaje.excelId === excelIdResuelto &&
          personaje.nombre.toLowerCase() === valor.toLowerCase()
      );
      return [...base, {
        nombre: valor,
        nivel: personajeSeleccionado?.nivel ?? nivel,
        dinastia: personajeSeleccionado?.dinastia?.trim() || null,
        excelId: personajeSeleccionado?.excelId ?? null,
        delNivel: false,
      }];
    }
    return base;
  }, [catalogoAbierto, personajes, nivel, valor, excelId]);

  const seleccionada = (() => {
    if (valor === null) return null;
    const exacta = opciones.find(
      (opcion) =>
        opcion.excelId === excelId &&
        opcion.nombre.toLowerCase() === valor.toLowerCase()
    );
    if (exacta) return exacta;
    // Una sola vez, no una por opción: filtra y ordena el catálogo entero.
    const porNivel = excelIdPersonajePorNivel(personajes ?? [], valor, nivel);
    return opciones.find((opcion) => opcion.excelId === porNivel) ?? null;
  })();

  const sinCatalogo = personajes == null;
  const fueraDeCatalogo = seleccionada !== null && seleccionada.excelId === null;

  const ayuda = sinCatalogo
    ? "Lista de personajes no disponible"
    : fueraDeCatalogo
      ? "No está en el catálogo: cámbialo o déjalo en blanco"
      : undefined;

  return (
    // DisableClearable como `boolean`: con `sinVaciar` el valor sigue siendo
    // "opción o null" para TypeScript (null antes de elegir).
    <Autocomplete<OpcionPersonaje, false, boolean, false>
      options={opciones}
      disableClearable={sinVaciar}
      filterOptions={filtrarOpciones}
      value={seleccionada}
      onOpen={() => setCatalogoAbierto(true)}
      onChange={(_, opcion) => {
        onChange(opcion?.excelId ?? null, opcion?.nombre ?? null);
      }}
      groupBy={(o) => (o.delNivel ? grupoDelNivel(nivel) : GRUPO_OTROS)}
      getOptionLabel={etiquetaOpcionPersonaje}
      getOptionKey={claveOpcionPersonaje}
      isOptionEqualToValue={(a, b) =>
        a.excelId !== null && b.excelId !== null
          ? a.excelId === b.excelId
          : a.nombre.toLowerCase() === b.nombre.toLowerCase() && a.nivel === b.nivel
      }
      renderOption={(atributos, o) => {
        // `key` va aparte: MUI lo mete en los atributos y React avisa si se
        // esparce.
        const { key, ...resto } = atributos as typeof atributos & { key: React.Key };
        return (
          <li key={key} {...resto}>
            <span>{o.nombre}</span>
            <Typography
              component="span"
              variant="body2"
              color="text.secondary"
              sx={{ fontSize: "0.8em", whiteSpace: "nowrap", ml: 1 }}
            >
              wgt {o.nivel}{o.dinastia ? `, ${o.dinastia}` : ""}
            </Typography>
          </li>
        );
      }}
      noOptionsText="Ningún personaje coincide"
      disabled={disabled || sinCatalogo}
      autoHighlight
      size="small"
      // En el móvil el campo ocupa su propia línea (RankingModal.css) y un
      // mínimo fijo lo haría desbordar en las pantallas más estrechas.
      sx={{ minWidth: { xs: 0, sm: 220 }, width: "100%" }}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label || "Personaje"}
          helperText={ayuda}
          error={fueraDeCatalogo}
          // inputProps y no slotProps.htmlInput: es lo que trae `params` del
          // Autocomplete, y hay que extenderlo, no sustituirlo, o se pierden
          // los manejadores de teclado del desplegable.
          inputProps={{
            ...params.inputProps,
            "aria-label": ariaLabel ?? "Personaje",
          }}
        />
      )}
    />
  );
}
