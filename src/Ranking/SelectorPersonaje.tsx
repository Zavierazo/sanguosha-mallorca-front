import React, { useCallback, useMemo } from "react";
import Autocomplete, { createFilterOptions } from "@mui/material/Autocomplete";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import {
  GRUPO_OTROS,
  claveOpcionPersonaje,
  etiquetaOpcionPersonaje,
  grupoDelNivel,
  nombreOpcionPersonaje,
  opcionDelValor,
  opcionesPersonajeSinTramo,
  sugerenciasPersonajeCompartidas,
  type PersonajeCatalogo,
  type OpcionPersonaje,
} from "./personajes";

const filtrarOpciones = createFilterOptions<OpcionPersonaje>({ limit: 100 });
const opcionesVacias: OpcionPersonaje[] = [];

export interface SelectorPersonajeProps {
  /**
   * Las cartas que se ofrecen (las del mazo de la mesa: ../data/mazos.ts).
   * null: el catálogo no ha cargado (o falló). El campo se deshabilita.
   * Tiene que ser siempre el mismo array para el mismo conjunto (la caché de
   * sugerencias va por su identidad): `cartasDelMazo` ya lo es.
   */
  personajes: PersonajeCatalogo[] | null;
  /**
   * El catálogo entero, para resolver el valor que ya tiene el campo: una
   * carta apuntada fuera del mazo no sale en rojo. Por defecto, `personajes`.
   */
  catalogo?: PersonajeCatalogo[] | null;
  /**
   * El nivel de la partida: decide el tramo sugerido. Con `sinTramos` sólo
   * se usa para resolver un valor sin `excelId` (`opcionDelValor`).
   */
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
  /**
   * Todo el catálogo en orden alfabético, sin el grupo del tramo ni
   * «Otros niveles»: el buscador de Estadísticas › Personajes, donde no hay
   * partida.
   */
  sinTramos?: boolean;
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
  catalogo: catalogoEntero,
  nivel,
  valor: valorCrudo,
  excelId,
  onChange,
  disabled = false,
  sinVaciar = false,
  sinTramos = false,
  label,
  ariaLabel,
}: SelectorPersonajeProps) {
  const valor = valorCrudo?.trim() ? valorCrudo.trim() : null;
  const [catalogoAbierto, setCatalogoAbierto] = React.useState(false);

  const catalogo = catalogoEntero === undefined ? personajes : catalogoEntero;

  // El valor actual, resuelto contra el catálogo entero (ver opcionDelValor).
  const delValor = useMemo(
    () => (valor === null ? null : opcionDelValor(catalogo, valor, excelId, nivel)),
    [catalogo, valor, excelId, nivel]
  );
  const esLaDelValor = useCallback(
    (opcion: OpcionPersonaje): boolean =>
      delValor !== null &&
      (delValor.excelId !== null
        ? opcion.excelId === delValor.excelId
        : opcion.excelId === null && opcion.nombre.toLowerCase() === delValor.nombre.toLowerCase()),
    [delValor]
  );

  const opciones = useMemo<OpcionPersonaje[]>(() => {
    const base = !catalogoAbierto || !personajes
      ? opcionesVacias
      : sinTramos
        ? opcionesPersonajeSinTramo(personajes)
        : sugerenciasPersonajeCompartidas(personajes, nivel);
    // El valor se enseña aunque no esté entre las ofrecidas: fuera del mazo,
    // o fuera del catálogo (se recargó después de apuntarlo), y así se ve y
    // se puede cambiar. Va con los "Otros niveles".
    if (delValor && !base.some(esLaDelValor)) return [...base, delValor];
    return base;
  }, [catalogoAbierto, personajes, nivel, sinTramos, delValor, esLaDelValor]);

  const seleccionada = opciones.find(esLaDelValor) ?? null;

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
      groupBy={sinTramos ? undefined : (o) => (o.delNivel ? grupoDelNivel(nivel) : GRUPO_OTROS)}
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
            <span>{nombreOpcionPersonaje(o)}</span>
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
