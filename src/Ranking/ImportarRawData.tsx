import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { Personaje } from "../data/types";
import {
  etiquetaRonda,
  parseRawData,
  RAW_DATA_VERSION,
  type OpcionesParseo,
  type RawDataPartida,
  type ResultadoParseo,
} from "./formatoRawData";

/**
 * Cargar en la página un Raw Data que alguien ha mandado por Telegram.
 *
 * Es la otra mitad del camino que abre `RawData.tsx`. Quien apunta la partida no
 * siempre es organizador; el organizador que sí puede insertar recibe el texto,
 * lo pega aquí, la pantalla queda igual que la de quien jugó, y guarda con el
 * botón de siempre.
 *
 * Va plegado y arriba, antes del selector de jugadores, porque cargar sustituye
 * la mesa y las puntuaciones que haya en pantalla. Abrir el panel es el gesto
 * que dice "quiero cargar otra cosa"; hasta entonces no estorba ni puede
 * borrarle a nadie una partida a medias.
 */
export interface ImportarRawDataProps {
  /** Los `scoring_system` con reglas, el actual primero. Un texto de otro se rechaza. */
  sistemasValidos: readonly string[];
  /** Las opciones del desplegable de nivel. Otro nivel se rechaza. */
  nivelesValidos: readonly number[];
  /**
   * El catálogo de characters.xlsm, o null si no ha cargado. Los `#excelID`
   * del texto se validan contra él; los que no están se importan sin personaje.
   * Si el texto trae personajes y aún no ha cargado, se espera a que llegue.
   */
  personajes: readonly Personaje[] | null;
  /** La última descarga del catálogo falló: se deja de esperar. */
  catalogoFallido: boolean;
  /** Vuelve a pedir el catálogo (🔄 Reintentar la lista). */
  onReintentarCatalogo: () => void;
  /** Si hay algo en pantalla que se perdería al cargar. */
  hayDatos: boolean;
  /**
   * Carga la partida en la pantalla. false si no se ha podido (el navegador no
   * deja guardar): entonces no se dice "Cargado" y el botón sigue disponible.
   *
   * Con `avisos`, Ranking no cambia de paso: este panel se desmonta al plegar
   * el paso y los avisos (personajes que no han entrado, una ronda sin rey...)
   * se perderían sin que nadie los leyera. Se sigue con `onSeguir`.
   */
  onImportar: (partida: RawDataPartida, avisos: readonly string[]) => boolean;
  /** "Seguir →" tras cargar con avisos: al paso que toca. */
  onSeguir: () => void;
}

type ResultadoOk = Extract<ResultadoParseo, { ok: true }>;

const ImportarRawData = ({
  sistemasValidos,
  nivelesValidos,
  personajes,
  catalogoFallido,
  onReintentarCatalogo,
  hayDatos,
  onImportar,
  onSeguir,
}: ImportarRawDataProps) => {
  const [abierto, setAbierto] = useState<boolean>(false);
  const [texto, setTexto] = useState<string>("");
  /**
   * Lo que se ha cargado en la página con el texto de ahora, o null. El
   * resumen y los avisos salen de aquí y no de volver a leer el texto: si la
   * lista de personajes llegara después, la nueva lectura contaría personajes
   * que la tabla no tiene, y sus avisos desaparecerían.
   */
  const [cargado, setCargado] = useState<ResultadoOk | null>(null);
  /**
   * Se ha pedido cargar un texto con personajes antes de que llegue la lista:
   * sin ella sus `#excelID` no se pueden validar y entrarían sin personaje. Se
   * carga solo en cuanto llegue la lista (efecto de abajo).
   */
  const [esperando, setEsperando] = useState<boolean>(false);

  const opciones = useMemo<OpcionesParseo>(
    () => ({
      sistemasValidos,
      nivelesValidos,
      excelIdsValidos:
        personajes === null
          ? null
          : new Set(
              personajes
                .map((p) => p.excelId)
                .filter((id): id is number => typeof id === "number")
            ),
    }),
    [nivelesValidos, personajes, sistemasValidos]
  );

  const resultado = useMemo<ResultadoParseo | null>(
    () => (texto.trim().length === 0 ? null : parseRawData(texto, opciones)),
    [opciones, texto]
  );

  /** Lo que se enseña: lo cargado si se ha cargado; si no, la lectura del texto. */
  const mostrado: ResultadoParseo | null = cargado ?? resultado;

  const personajesCargados = useMemo(
    () =>
      mostrado !== null && mostrado.ok
        ? mostrado.partida.filas.filter((f) => f.excelIdPersonaje !== null).length
        : 0,
    [mostrado]
  );

  const aplicar = useCallback(
    (leido: ResultadoOk) => {
      setEsperando(false);
      if (onImportar(leido.partida, leido.avisos)) setCargado(leido);
    },
    [onImportar]
  );

  /**
   * Carga la partida o, si el texto trae personajes y la lista aún no ha
   * llegado (`personajesSinCatalogo`), espera a la lista.
   */
  const intentarCargar = useCallback(
    (leido: ResultadoOk) => {
      if (leido.personajesSinCatalogo > 0) setEsperando(true);
      else aplicar(leido);
    },
    [aplicar]
  );

  // Llega la lista mientras se espera: el texto se ha vuelto a leer con ella
  // (`opciones` cambia), así que se carga ya con los personajes.
  useEffect(() => {
    if (!esperando || personajes === null || resultado === null) return;
    if (resultado.ok) aplicar(resultado);
    else setEsperando(false);
  }, [aplicar, esperando, personajes, resultado]);

  /**
   * Pegar carga la partida directamente, que es el gesto que se espera.
   *
   * Se toma el portapapeles como contenido completo del campo en lugar de
   * insertarlo donde esté el cursor: pegar un segundo mensaje encima del primero
   * daría un texto con dos partidas mezcladas, y eso no es lo que quiere nadie.
   *
   * Si el texto no se entiende no se toca la página: se queda en el campo con
   * los errores debajo, para corregirlo y darle al botón.
   */
  const handlePegar = useCallback(
    (evento: React.ClipboardEvent<HTMLTextAreaElement>) => {
      const pegado = evento.clipboardData.getData("text");
      if (!pegado.trim()) return;

      evento.preventDefault();
      setTexto(pegado);
      setCargado(null);
      setEsperando(false);

      const leido = parseRawData(pegado, opciones);
      if (leido.ok) intentarCargar(leido);
    },
    [intentarCargar, opciones]
  );

  /** Los personajes del texto que esperan a la lista (0 si no se espera). */
  const personajesEnEspera =
    esperando && resultado !== null && resultado.ok ? resultado.personajesSinCatalogo : 0;
  /**
   * Se cargó sin personajes porque la lista no estaba, y ya ha llegado: se
   * puede volver a cargar el mismo texto con ellos.
   */
  const recargableConPersonajes =
    cargado !== null &&
    cargado.personajesSinCatalogo > 0 &&
    resultado !== null &&
    resultado.ok &&
    resultado.personajesSinCatalogo === 0
      ? resultado
      : null;

  const rondas = useMemo(() => {
    if (mostrado === null || !mostrado.ok) return [];
    return Array.from(
      new Set(mostrado.partida.filas.map((fila) => fila.numPartida))
    ).sort((a, b) => a - b);
  }, [mostrado]);

  if (!abierto) {
    // Plegado es sólo el botón: Ranking lo pone en la fila de «🆕 Nueva partida».
    return (
      <button
        type="button"
        className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-200 rounded-lg hover:bg-gray-300 focus:ring-4 focus:outline-none focus:ring-gray-300"
        onClick={() => setAbierto(true)}
      >
        📥 Importar Raw Data
      </button>
    );
  }

  // Abierto, `basis-full` lo baja a su propia línea dentro de esa fila (flex-wrap).
  return (
    <div className="max-w-2xl basis-full rounded-lg border border-gray-300 p-3 text-start">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-lg font-medium">📥 Importar Raw Data</h3>
        <button
          type="button"
          className="px-2 py-1 text-sm font-medium text-gray-700 bg-gray-200 rounded-lg hover:bg-gray-300 focus:ring-4 focus:outline-none focus:ring-gray-300"
          onClick={() => {
            setAbierto(false);
            // Cerrar es "ya no lo quiero": no se carga después a escondidas.
            setEsperando(false);
          }}
        >
          Cerrar
        </button>
      </div>

      {/* Dónde se guarda después lo dice el «✅ Cargado…» de abajo. */}
      <p className="mt-1 text-sm text-gray-600">
        Pega aquí el texto que te hayan mandado y la partida se carga sola:
        jugadores, partidas (con su nivel y si son ranked), personajes, fecha
        y descripción.
      </p>

      {hayDatos && (
        <p className="mt-2 rounded border border-yellow-300 bg-yellow-100 p-2 text-sm text-yellow-900">
          ⚠️ Hay una partida en pantalla: al cargar se sustituyen los jugadores y
          las puntuaciones que haya ahora.
        </p>
      )}

      {/* Sólo para lectores de pantalla: a la vista repetiría el título. */}
      <label htmlFor="rawDataImport" className="sr-only">
        Raw Data
      </label>
      <textarea
        id="rawDataImport"
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          setCargado(null);
          setEsperando(false);
        }}
        onPaste={handlePegar}
        rows={8}
        spellCheck={false}
        placeholder={`Sanguosha Mallorca · Puntuaciones (formato v${RAW_DATA_VERSION})\nFecha: ...`}
        className="mt-2 w-full rounded border border-gray-300 p-2 font-mono text-xs"
      />

      <div aria-live="polite">
        {resultado !== null && !resultado.ok && (
          <div
            role="alert"
            className="mt-2 rounded border border-red-300 bg-red-100 p-2 text-sm text-red-900"
          >
            <p className="font-medium">No se puede cargar este texto:</p>
            <ul className="mt-1 list-disc pl-5">
              {resultado.errores.map((error, indice) => (
                <li key={indice}>{error}</li>
              ))}
            </ul>
          </div>
        )}

        {/*
          Esperando a la lista de personajes. Sin los avisos ni el resumen de
          la lectura sin lista: dirían que entra sin personajes, y no es lo que
          va a pasar.
        */}
        {esperando && !catalogoFallido && (
          <p className="mt-2 rounded border border-gray-300 bg-gray-100 p-2 text-sm text-gray-700">
            ⏳ Esperando la lista de personajes: el texto trae {personajesEnEspera}{" "}
            {personajesEnEspera === 1 ? "personaje" : "personajes"}, y sin la lista no
            entrarían. La partida se carga sola en cuanto llegue.
          </p>
        )}

        {esperando && catalogoFallido && resultado !== null && resultado.ok && (
          <div
            role="alert"
            className="mt-2 rounded border border-yellow-300 bg-yellow-100 p-2 text-sm text-yellow-900"
          >
            <p className="font-medium">
              ⚠️ No se ha podido cargar la lista de personajes.
            </p>
            <p className="mt-1">
              Sin ella, {personajesEnEspera === 1 ? "el personaje" : `los ${personajesEnEspera} personajes`}{" "}
              del texto no {personajesEnEspera === 1 ? "entra" : "entran"} en la tabla.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800"
                onClick={onReintentarCatalogo}
              >
                🔄 Reintentar la lista
              </button>
              <button
                type="button"
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-200 rounded-lg hover:bg-gray-300"
                onClick={() => aplicar(resultado)}
              >
                Cargar sin personajes
              </button>
            </div>
          </div>
        )}

        {!esperando && mostrado !== null && mostrado.avisos.length > 0 && (
          <div className="mt-2 rounded border border-yellow-300 bg-yellow-100 p-2 text-sm text-yellow-900">
            <p className="font-medium">Revisa esto antes de guardar:</p>
            <ul className="mt-1 list-disc pl-5">
              {mostrado.avisos.map((avisoTexto, indice) => (
                <li key={indice}>{avisoTexto}</li>
              ))}
            </ul>
          </div>
        )}

        {!esperando && mostrado !== null && mostrado.ok && (
          <>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm text-gray-700">
              <dt className="font-medium">Jugadores</dt>
              <dd>{mostrado.partida.jugadores.join(", ")}</dd>

              <dt className="font-medium">Partidas</dt>
              <dd>
                {rondas.join(", ")} ({mostrado.partida.filas.length} filas)
                <ul className="mt-1">
                  {mostrado.partida.rondas.map((r) => (
                    <li key={r.numPartida}>{etiquetaRonda(r.numPartida, r)}</li>
                  ))}
                </ul>
              </dd>

              <dt className="font-medium">Personajes</dt>
              <dd>
                {personajesCargados} de {mostrado.partida.filas.length} filas
              </dd>

              <dt className="font-medium">Fecha</dt>
              <dd>{mostrado.partida.fecha}</dd>

              <dt className="font-medium">Torneo</dt>
              <dd>
                {mostrado.partida.torneoId === null
                  ? "nuevo"
                  : `continuación del ${mostrado.partida.torneoId}`}
              </dd>

              <dt className="font-medium">Descripción</dt>
              <dd>
                {mostrado.partida.descripcion || <em>sin descripción</em>}
              </dd>
            </dl>

            {/*
              El botón queda para cuando el texto se ha escrito o corregido a
              mano, que no dispara el pegado. Se deshabilita si lo que hay en el
              campo es justo lo último cargado, para que no parezca que hace
              falta pulsarlo después de pegar.
            */}
            <button
              type="button"
              className="mt-2 px-4 py-2 text-sm font-medium text-white bg-green-700 rounded-lg hover:bg-green-800 focus:ring-4 focus:outline-none focus:ring-green-300 disabled:bg-gray-400 disabled:cursor-not-allowed"
              onClick={() => intentarCargar(mostrado)}
              disabled={cargado !== null}
            >
              {cargado !== null ? "Cargado" : "Cargar en la página"}
            </button>

            {cargado !== null && cargado.avisos.length === 0 && (
              <p className="mt-2 text-sm text-green-700">
                ✅ Cargado. Comprueba la tabla y guarda con{" "}
                <strong>💾 Guardar en la base de datos</strong>, en el paso «Guardar».
              </p>
            )}

            {/*
              Con avisos el asistente no ha cambiado de paso: si se plegara
              éste, el panel se desmontaría con los avisos sin que nadie los
              leyera. Se sigue a mano, después de leerlos.
            */}
            {cargado !== null && cargado.avisos.length > 0 && (
              <div className="mt-2 text-sm text-green-700">
                <p>
                  ✅ Cargado, pero revisa los avisos de arriba antes de guardar.
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {/*
                    Se cargó sin personajes porque la lista no estaba: aquí se
                    puede volver a pedir (es el único sitio, con el Reintentar
                    del aviso rojo si la BD también falló) y, cuando llega,
                    volver a cargar el texto con ellos.
                  */}
                  {cargado.personajesSinCatalogo > 0 && recargableConPersonajes === null && (
                    <button
                      type="button"
                      className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-200 rounded-lg hover:bg-gray-300 disabled:opacity-60"
                      onClick={onReintentarCatalogo}
                      disabled={!catalogoFallido}
                    >
                      {catalogoFallido ? "🔄 Reintentar la lista" : "Cargando la lista…"}
                    </button>
                  )}
                  {recargableConPersonajes !== null && (
                    <button
                      type="button"
                      className="px-4 py-2 text-sm font-medium text-white bg-green-700 rounded-lg hover:bg-green-800"
                      onClick={() => aplicar(recargableConPersonajes)}
                    >
                      Volver a cargar con los personajes
                    </button>
                  )}
                  <button
                    type="button"
                    className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800"
                    onClick={onSeguir}
                  >
                    Seguir →
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default ImportarRawData;
