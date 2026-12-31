import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import Navbar from "../Navbar";
import { describeError, type Personaje } from "../data";
import { cargarPersonajes } from "../data/catalogo";
import { isSupabaseConfigured } from "../supabase/client";
import ErrorConexion from "../ui/ErrorConexion";
import MiniaturaPersonaje from "../Estadisticas/Personajes/MiniaturaPersonaje";
import {
  indexarCatalogo,
  resolverCarta,
  type IndiceCatalogo,
} from "../Estadisticas/Personajes/agregarPersonajes";
import {
  NOMBRE_ROL,
  cursorSiguiente,
  rondaConMuertos,
  fechaDeRonda,
  fechaLegible,
  leerTorneoEnlace,
  type FilaHistorial,
  type Historial,
  type RolHistorial,
  type TorneoHistorial,
} from "./historial";
import { historialCargado, leerTanda, olvidarHistorial } from "./leerHistorial";

/**
 * Historial de partidas: las rondas con algún personaje apuntado (desde el
 * 2026-09-29), del torneo más nuevo al más viejo, con cada jugador, su rol y
 * su carta. Lee `fn_historial_partidas` (BD/migration/pg/38) por tandas
 * («Ver más») y guarda lo leído en el módulo (./leerHistorial.ts): al volver
 * de la ficha de un personaje se ve lo mismo y se baja hasta el torneo que se
 * había tocado.
 *
 * Imagen y enlace a la ficha salen del Excel, cargado aparte: si falla, se
 * siguen viendo jugadores, roles y nombres de las cartas.
 *
 * `?torneo=N` (el enlace del aviso de Telegram al guardar, avisar-partida):
 * se baja hasta ese torneo y se marca. Sólo se busca en lo cargado (la
 * primera tanda, decisión del cliente); si no está, se dice. La vuelta de una
 * ficha manda sobre el parámetro, que sigue en la URL al volver.
 */

/** El torneo cuya carta se abrió, para volver a él al regresar de la ficha. */
const CLAVE_VOLVER = "historialTorneo-v1";

const CLASE_ROL: Record<RolHistorial, string> = {
  R: "text-red-600",
  L: "text-amber-600",
  V: "text-green-600",
  A: "text-blue-600",
};

const idTorneo = (torneoId: number) => `historial-torneo-${torneoId}`;

function apuntarVuelta(torneoId: number) {
  try {
    sessionStorage.setItem(CLAVE_VOLVER, String(torneoId));
  } catch {
    // Sin sessionStorage (incógnito estricto) sólo se pierde la vuelta al sitio.
  }
}

function leerVuelta(): number | null {
  try {
    const v = sessionStorage.getItem(CLAVE_VOLVER);
    sessionStorage.removeItem(CLAVE_VOLVER);
    const n = v === null ? NaN : Number(v);
    return Number.isInteger(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

const CeldaPersonaje = ({
  fila,
  indice,
  catalogoCargando,
}: {
  fila: FilaHistorial;
  indice: IndiceCatalogo;
  catalogoCargando: boolean;
}) => {
  if (fila.nombre === null) return <span className="text-slate-400">—</span>;
  const carta = { nombre: fila.nombre, expansion: fila.expansion, version: fila.version };
  return (
    <MiniaturaPersonaje
      carta={carta}
      personaje={resolverCarta({ excelId: fila.excelId, nombre: fila.nombre }, indice)}
      cargando={catalogoCargando}
    />
  );
};

const TarjetaTorneo = ({
  torneo,
  indice,
  catalogoCargando,
  destacado,
}: {
  torneo: TorneoHistorial;
  indice: IndiceCatalogo;
  catalogoCargando: boolean;
  /** El torneo de `?torneo=` (el enlace del aviso de Telegram). */
  destacado: boolean;
}) => {
  const fecha = fechaLegible(torneo.fecha);
  return (
    <section
      id={idTorneo(torneo.torneoId)}
      aria-labelledby={`${idTorneo(torneo.torneoId)}-titulo`}
      className={`mb-6 rounded-xl bg-white p-4 shadow-lg sm:p-6 ${
        destacado ? "ring-2 ring-blue-500" : ""
      }`}
      // Un toque en cualquier carta de este torneo: al volver de la ficha se
      // baja hasta aquí.
      onClickCapture={(e) => {
        if ((e.target as HTMLElement).closest("a")) apuntarVuelta(torneo.torneoId);
      }}
    >
      <h2
        id={`${idTorneo(torneo.torneoId)}-titulo`}
        className="text-lg font-bold text-slate-800"
      >
        {fecha ?? "Sin fecha"}
        <span className="ml-2 text-sm font-normal text-slate-500">
          Torneo {torneo.torneoId}
        </span>
      </h2>
      {torneo.descripcion && (
        <p className="mt-0.5 text-sm text-slate-600">{torneo.descripcion}</p>
      )}
      {torneo.rondas.map((ronda) => {
        // Sólo las rondas guardadas desde el script 39 saben quién murió.
        const conMuertos = rondaConMuertos(ronda);
        return (
        <div key={ronda.numPartida} className="mt-4">
          <h3 className="mb-1 text-sm font-semibold uppercase text-slate-500">
            Ronda {ronda.numPartida}
            {fechaDeRonda(torneo, ronda) && (
              <span className="ml-2 font-normal normal-case">
                · {fechaLegible(fechaDeRonda(torneo, ronda))}
              </span>
            )}
          </h3>
          <table className="w-full table-fixed text-left text-sm">
            <colgroup>
              <col className={conMuertos ? "w-[30%]" : "w-[32%]"} />
              <col className={conMuertos ? "w-[19%]" : "w-[20%]"} />
              {conMuertos && <col className="w-7" />}
              <col />
            </colgroup>
            <tbody>
              {ronda.filas.map((fila, i) => (
                <tr key={`${fila.jugador}-${i}`} className="border-t border-slate-100">
                  <td className="truncate py-1.5 pr-2 font-medium text-slate-800">
                    {fila.jugador}
                  </td>
                  <td
                    className={`py-1.5 pr-2 font-semibold ${
                      fila.rol ? CLASE_ROL[fila.rol] : "text-slate-400"
                    }`}
                  >
                    {fila.rol ? NOMBRE_ROL[fila.rol] : "—"}
                  </td>
                  {conMuertos && (
                    <td className="py-1.5 pr-1 text-center">
                      {fila.muerto && (
                        <span role="img" aria-label="Muerto" title="Muerto">
                          💀
                        </span>
                      )}
                    </td>
                  )}
                  <td className="min-w-0 py-1.5">
                    <CeldaPersonaje
                      fila={fila}
                      indice={indice}
                      catalogoCargando={catalogoCargando}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        );
      })}
    </section>
  );
};

/**
 * Lo de antes en el módulo sirve si existe y, con `?torneo=`, trae ese torneo.
 * Si no lo trae puede ser de antes de guardarlo (pestaña abierta antes del
 * aviso): se vuelve a leer en vez de decir que no se encuentra.
 */
function copiaQueSirve(torneoEnlace: number | null): Historial | null {
  const copia = historialCargado();
  if (copia === null || torneoEnlace === null) return copia;
  return copia.torneos.some((t) => t.torneoId === torneoEnlace) ? copia : null;
}

const HistorialPartidas = () => {
  const location = useLocation();
  const torneoEnlace = leerTorneoEnlace(location.search);
  // Al montar, una vez: decide si se lee y adónde se baja.
  const [inicio] = useState(() => ({
    copia: copiaQueSirve(torneoEnlace),
    torneoEnlace,
  }));
  const [historial, setHistorial] = useState<Historial | null>(inicio.copia);
  const [cargando, setCargando] = useState<boolean>(inicio.copia === null);
  const [error, setError] = useState<string | null>(
    isSupabaseConfigured
      ? null
      : "Faltan VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY en este despliegue."
  );
  const [cargandoMas, setCargandoMas] = useState<boolean>(false);
  const [errorMas, setErrorMas] = useState<string | null>(null);
  const [catalogo, setCatalogo] = useState<Personaje[] | null>(null);
  const [errorCatalogo, setErrorCatalogo] = useState<string | null>(null);
  /** Descarta respuestas de una lectura ya sustituida (Reintentar) o tras salir. */
  const peticion = useRef(0);

  const leerPrimera = useCallback(() => {
    if (!isSupabaseConfigured) return;
    const n = ++peticion.current;
    olvidarHistorial();
    setCargando(true);
    setError(null);
    setErrorMas(null);
    leerTanda(null)
      .then((h) => {
        if (n === peticion.current) setHistorial(h);
      })
      .catch((err: unknown) => {
        if (n !== peticion.current) return;
        console.error("Error leyendo el historial de partidas:", err);
        setError(describeError(err));
        setHistorial(null);
      })
      .finally(() => {
        if (n === peticion.current) setCargando(false);
      });
  }, []);

  // Con lo de antes en el módulo (vuelta de una ficha) no se vuelve a pedir.
  useEffect(() => {
    if (inicio.copia === null) leerPrimera();
    // Es un contador, no un nodo: subirlo al salir descarta lo que llegue tarde.
    const contador = peticion;
    return () => {
      contador.current++;
    };
  }, [leerPrimera, inicio]);

  const verMas = () => {
    if (historial === null || cargandoMas) return;
    const antes = cursorSiguiente(historial);
    if (antes === null) return;
    const n = ++peticion.current;
    setCargandoMas(true);
    setErrorMas(null);
    leerTanda(antes)
      .then((h) => {
        if (n === peticion.current) setHistorial(h);
      })
      .catch((err: unknown) => {
        if (n !== peticion.current) return;
        console.error("Error leyendo más partidas del historial:", err);
        setErrorMas(describeError(err));
      })
      .finally(() => {
        if (n === peticion.current) setCargandoMas(false);
      });
  };

  // El catálogo es opcional (imagen y enlace): su fallo no tumba la lista.
  useEffect(() => {
    let activa = true;
    cargarPersonajes()
      .then((leido) => {
        if (activa) setCatalogo(leido);
      })
      .catch((err: unknown) => {
        if (!activa) return;
        console.error("Error cargando el catálogo de personajes:", err);
        setErrorCatalogo(describeError(err));
      });
    return () => {
      activa = false;
    };
  }, []);

  // Una sola vez por montaje, al llegar el historial: al volver de una ficha,
  // hasta el torneo de la carta tocada; si no, hasta el de `?torneo=`. Si no
  // está en lo cargado no se baja, y «Ver más» tampoco baja solo después.
  const vuelta = useRef<number | null | undefined>(undefined);
  useEffect(() => {
    if (historial === null) return;
    if (vuelta.current === undefined) vuelta.current = leerVuelta() ?? inicio.torneoEnlace;
    if (vuelta.current === null) return;
    document.getElementById(idTorneo(vuelta.current))?.scrollIntoView({ block: "start" });
    vuelta.current = null;
  }, [historial, inicio]);

  const indice = useMemo(() => indexarCatalogo(catalogo ?? []), [catalogo]);
  const catalogoCargando = catalogo === null && errorCatalogo === null;
  const enlaceNoEncontrado =
    torneoEnlace !== null &&
    historial !== null &&
    !historial.torneos.some((t) => t.torneoId === torneoEnlace);

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
        <div className="mx-auto max-w-3xl px-3 py-8 sm:px-6">
          <h1 className="mb-1 text-3xl font-bold text-slate-800">Historial de partidas</h1>
          <p className="mb-6 text-sm text-slate-600">
            Solo partidas con personajes apuntados. 
            Quién murió (💀) sólo sale en las partidas guardadas desde diciembre de 2026.
          </p>

          {errorCatalogo && (
            <p className="mb-4 text-sm text-amber-700">
              ⚠️ No se ha podido cargar la lista de personajes: salen sin imagen
              ni ficha.
            </p>
          )}

          {error ? (
            <ErrorConexion
              que="el historial de partidas"
              detalle={error}
              onReintentar={isSupabaseConfigured ? leerPrimera : undefined}
              reintentando={cargando}
            />
          ) : cargando && historial === null ? (
            <p className="py-8 text-center text-slate-500">Cargando…</p>
          ) : historial === null || historial.torneos.length === 0 ? (
            <p className="py-8 text-center text-slate-500">
              Todavía no hay partidas con personajes apuntados.
            </p>
          ) : (
            <>
              {enlaceNoEncontrado && (
                <p className="mb-4 text-sm text-amber-700">
                  ⚠️ No se encuentra el torneo {torneoEnlace} en las últimas partidas.
                </p>
              )}
              {historial.torneos.map((t) => (
                <TarjetaTorneo
                  key={t.torneoId}
                  torneo={t}
                  indice={indice}
                  catalogoCargando={catalogoCargando}
                  destacado={t.torneoId === torneoEnlace}
                />
              ))}
              {historial.hayMas && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={verMas}
                    disabled={cargandoMas}
                    className="rounded-lg bg-blue-600 px-5 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {cargandoMas ? "⏳ Cargando…" : "Ver más"}
                  </button>
                  {errorMas && (
                    <p className="mt-2 text-sm text-red-700">
                      No se han podido cargar más partidas.{" "}
                      <span className="text-xs text-slate-500">{errorMas}</span>
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default HistorialPartidas;
