import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../../Navbar";
import { getSupabase, isSupabaseConfigured } from "../../supabase/client";
import { fetchAllPages } from "../../data/supabaseSource";
import { describeError, type Personaje } from "../../data";
import ErrorConexion from "../../ui/ErrorConexion";
import MiniaturaPersonaje from "./MiniaturaPersonaje";
import {
  ROLES,
  fmtPorcentaje,
  indexarCatalogo,
  porJugador,
  resolverCarta,
  topWinrate,
  type EstadisticaCarta,
  type FilaPersonajeJugador,
  type Recuento,
  type Rol,
} from "./agregarPersonajes";

/**
 * Estadísticas de personajes.
 *
 * Una lectura, `fn_personajes_por_jugador(p_meses)` (BD/migration/pg/30): una
 * fila por jugador, carta y rol, con `activo` ya calculado en Europe/Madrid.
 * Se suma en el navegador (./agregarPersonajes.ts). Toda la historia, todas
 * las partidas, sólo las que llevan personaje apuntado (desde 2026-09-29).
 *
 * Imagen, nombre en pinyin y enlace a la ficha salen del Excel
 * (characters.xlsm), cargado aparte: si falla, las tablas siguen sin imagen.
 *
 * No usa ../comun/graficos.tsx a propósito: importa @mui/x-charts y esta
 * página va en el bundle principal.
 */

const MESES_POR_DEFECTO = 3;
const MINIMO_POR_DEFECTO = 3;
const TAMANO_TOP = 10;

const NOMBRE_ROL: Record<Rol, string> = {
  R: "Rey",
  L: "Leal",
  V: "Rebelde",
  A: "Espía",
};

const acotar = (valor: string, min: number, max: number, defecto: number) =>
  Math.max(min, Math.min(max, parseInt(valor, 10) || defecto));

/** "60 %" arriba y "3/5" debajo; "—" si no hay partidas. */
const CeldaWinrate = ({ r, destacada = false }: { r: Recuento | null; destacada?: boolean }) =>
  r === null ? (
    <span className="text-slate-400" title="Nunca jugado con este rol">—</span>
  ) : (
    <span className="inline-flex flex-col items-end leading-tight">
      <span className={destacada ? "font-bold text-slate-900" : "text-slate-800"}>
        {fmtPorcentaje(r)}
      </span>
      <span className="text-xs text-slate-500">
        {r.ganadas}/{r.partidas}
      </span>
    </span>
  );

const Seccion = ({
  id,
  titulo,
  descripcion,
  children,
}: {
  id: string;
  titulo: string;
  descripcion: React.ReactNode;
  children: React.ReactNode;
}) => (
  <section aria-labelledby={id} className="mb-8 rounded-xl bg-white p-4 shadow-lg sm:p-6">
    <h2 id={id} className="text-xl font-bold text-slate-800">
      {titulo}
    </h2>
    <p className="mb-4 mt-1 text-sm text-slate-600">{descripcion}</p>
    {children}
  </section>
);

const SinDatos = ({ children }: { children: React.ReactNode }) => (
  <p className="py-8 text-center text-slate-500">{children}</p>
);

const claseCabecera = "px-3 py-2 text-xs font-semibold uppercase";
/** Primera columna fija al hacer scroll horizontal en el móvil. */
const claseColumnaFija = "sticky left-0 z-10 bg-white";

const PersonajesStats = () => {
  const [meses, setMeses] = useState<number>(MESES_POR_DEFECTO);
  const [minimo, setMinimo] = useState<number>(MINIMO_POR_DEFECTO);
  const [filas, setFilas] = useState<FilaPersonajeJugador[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  /** Falta configuración del despliegue: reintentar no lo arregla. */
  const [sinConfigurar, setSinConfigurar] = useState<boolean>(false);
  /** Sólo existe para relanzar el efecto desde el botón de reintentar. */
  const [recarga, setRecarga] = useState<number>(0);
  const [catalogo, setCatalogo] = useState<Personaje[] | null>(null);
  const [errorCatalogo, setErrorCatalogo] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setSinConfigurar(true);
      setError(
        "Faltan VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY en este despliegue."
      );
      setCargando(false);
      return;
    }

    let cancelado = false;
    setCargando(true);
    setError(null);

    // Se pagina: jugador × carta × rol crece con cada partida, y PostgREST
    // corta en 1000 sin avisar. El `order` hace estable la paginación.
    fetchAllPages((from, to, signal) =>
      getSupabase()
        .rpc("fn_personajes_por_jugador", { p_meses: meses })
        .order("jugador", { ascending: true })
        .order("personaje_id", { ascending: true })
        .order("rol", { ascending: true })
        .range(from, to)
        .abortSignal(signal)
    )
      .then((leidas) => {
        if (!cancelado) setFilas(leidas as FilaPersonajeJugador[]);
      })
      .catch((err: unknown) => {
        if (cancelado) return;
        console.error("Error leyendo las estadísticas de personajes:", err);
        setError(describeError(err));
        setFilas([]);
      })
      .finally(() => {
        if (!cancelado) setCargando(false);
      });

    return () => {
      cancelado = true;
    };
  }, [meses, recarga]);

  // El catálogo es opcional (imagen, pinyin, enlace): su fallo no tumba las
  // tablas. Import dinámico, como en Ranking y Mesa, para no arrastrar
  // read-excel-file al bundle principal.
  useEffect(() => {
    let activa = true;
    import("../../data/personajes")
      .then(({ cargarPersonajes }) => cargarPersonajes())
      .then((leido) => {
        if (activa) setCatalogo(leido);
      })
      .catch((err: unknown) => {
        if (!activa) return;
        console.error("Error cargando el catálogo de personajes:", err);
        setErrorCatalogo(err instanceof Error ? err.message : String(err));
      });
    return () => {
      activa = false;
    };
  }, []);

  const indice = useMemo(() => indexarCatalogo(catalogo ?? []), [catalogo]);
  const top = useMemo(() => topWinrate(filas, minimo, TAMANO_TOP), [filas, minimo]);
  const jugadores = useMemo(() => porJugador(filas, minimo), [filas, minimo]);
  const algunoSinMejor = jugadores.some((j) => j.mejorWinrate === null);
  const catalogoCargando = catalogo === null && errorCatalogo === null;

  const miniatura = (carta: EstadisticaCarta) => (
    <MiniaturaPersonaje
      carta={carta}
      personaje={resolverCarta(carta, indice)}
      cargando={catalogoCargando}
    />
  );

  const campo = "w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200";

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
        <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
          <div className="mb-8">
            <h1 className="mb-2 bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-4xl font-bold text-transparent">
              Personajes
            </h1>
            <p className="text-slate-600">
              Con qué personajes se gana y cuáles juega cada uno. Toda la
              historia, contando también las partidas no puntuables, pero sólo
              las que tienen el personaje apuntado (desde septiembre de 2026).
              Cada carta va por separado: la misma figura de otra expansión o
              versión es otra fila. Pulsa un personaje para ver su ficha.
            </p>
          </div>

          <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="flex items-center gap-2">
              <label htmlFor="minimoPartidas" className="text-sm font-semibold text-slate-700">
                Mínimo de partidas para el win-rate
              </label>
              <input
                id="minimoPartidas"
                type="number"
                min={1}
                max={50}
                value={minimo}
                onChange={(e) => setMinimo(acotar(e.target.value, 1, 50, MINIMO_POR_DEFECTO))}
                className={campo}
                title="Una carta con menos partidas no entra en el top ni como mejor win-rate"
              />
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="mesesActividad" className="text-sm font-semibold text-slate-700">
                Jugadores que han jugado en los últimos
              </label>
              <input
                id="mesesActividad"
                type="number"
                min={1}
                max={120}
                value={meses}
                onChange={(e) => setMeses(acotar(e.target.value, 1, 120, MESES_POR_DEFECTO))}
                className={campo}
                title="Sólo para la tabla por jugador"
              />
              <span className="text-sm text-slate-600">meses</span>
            </div>
          </div>

          {errorCatalogo && (
            <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800" role="status">
              No se pudo cargar el catálogo de personajes: las tablas salen sin
              imagen y sin enlace a la ficha. ({errorCatalogo})
            </p>
          )}

          {error && (
            <ErrorConexion
              que="las estadísticas de personajes"
              detalle={error}
              onReintentar={sinConfigurar ? undefined : () => setRecarga((n) => n + 1)}
              reintentando={cargando}
            />
          )}

          {cargando ? (
            <p className="py-12 text-center text-slate-500">Cargando…</p>
          ) : error ? null : (
            <>
              <Seccion
                id="top-winrate"
                titulo={`Los ${TAMANO_TOP} personajes con más win-rate`}
                descripcion={
                  <>
                    Partidas ganadas con cada carta, de todos los jugadores.
                    Sólo cartas con al menos {minimo}{" "}
                    {minimo === 1 ? "partida" : "partidas"}. Ordenado por el
                    win-rate general; en las columnas de cada rol, «—» es que
                    nunca se ha jugado con ese rol.
                  </>
                }
              >
                {top.length === 0 ? (
                  <SinDatos>
                    Ninguna carta llega a {minimo} {minimo === 1 ? "partida" : "partidas"}.
                  </SinDatos>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full border-collapse text-left text-sm">
                      <caption className="sr-only">
                        Personajes con más win-rate, general y por rol
                      </caption>
                      <thead>
                        <tr className="border-b-2 border-slate-300 text-slate-600">
                          <th scope="col" className={`${claseCabecera} ${claseColumnaFija} text-left`}>
                            Personaje
                          </th>
                          <th scope="col" className={`${claseCabecera} text-right`}>
                            General
                          </th>
                          {ROLES.map((rol) => (
                            <th key={rol} scope="col" className={`${claseCabecera} text-right`}>
                              {NOMBRE_ROL[rol]}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {top.map((c, i) => (
                          <tr key={c.personajeId} className="border-t border-slate-200">
                            <th scope="row" className={`${claseColumnaFija} px-3 py-1.5 font-normal`}>
                              <span className="flex items-center gap-2">
                                <span className="w-5 shrink-0 text-right text-xs text-slate-400">
                                  {i + 1}
                                </span>
                                <span className="min-w-0 max-w-[12rem] sm:max-w-xs">{miniatura(c)}</span>
                              </span>
                            </th>
                            <td className="px-3 py-1.5 text-right tabular-nums">
                              <CeldaWinrate r={c} destacada />
                            </td>
                            {ROLES.map((rol) => (
                              <td key={rol} className="px-3 py-1.5 text-right tabular-nums">
                                <CeldaWinrate r={c.porRol[rol]} />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Seccion>

              <Seccion
                id="por-jugador"
                titulo="El personaje de cada jugador"
                descripcion={
                  <>
                    Para cada jugador activo en los últimos {meses}{" "}
                    {meses === 1 ? "mes" : "meses"}, la carta que más ha jugado y
                    la carta con la que tiene mejor win-rate (al menos {minimo}{" "}
                    {minimo === 1 ? "partida" : "partidas"} con ella).
                  </>
                }
              >
                {jugadores.length === 0 ? (
                  <SinDatos>
                    Nadie de los que han jugado en ese plazo tiene personajes apuntados.
                  </SinDatos>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="min-w-full border-collapse text-left text-sm">
                        <caption className="sr-only">
                          Personaje más jugado y de mejor win-rate de cada jugador
                        </caption>
                        <thead>
                          <tr className="border-b-2 border-slate-300 text-slate-600">
                            <th scope="col" className={`${claseCabecera} ${claseColumnaFija} text-left`}>
                              Jugador
                            </th>
                            <th scope="col" className={`${claseCabecera} text-left`}>
                              Más jugado
                            </th>
                            <th scope="col" className={`${claseCabecera} text-left`}>
                              Mejor win-rate
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {jugadores.map((j) => (
                            <tr key={j.jugador} className="border-t border-slate-200 align-middle">
                              <th
                                scope="row"
                                className={`${claseColumnaFija} whitespace-nowrap px-3 py-1.5 font-semibold text-slate-800`}
                              >
                                {j.jugador}
                              </th>
                              <td className="px-3 py-1.5">
                                <span className="flex items-center justify-between gap-3">
                                  <span className="min-w-0 max-w-[12rem]">{miniatura(j.masJugado)}</span>
                                  <span className="whitespace-nowrap text-xs text-slate-500 tabular-nums">
                                    {j.masJugado.partidas}{" "}
                                    {j.masJugado.partidas === 1 ? "partida" : "partidas"}
                                  </span>
                                </span>
                              </td>
                              <td className="px-3 py-1.5">
                                {j.mejorWinrate === null ? (
                                  <span className="text-slate-400">—</span>
                                ) : (
                                  <span className="flex items-center justify-between gap-3">
                                    <span className="min-w-0 max-w-[12rem]">{miniatura(j.mejorWinrate)}</span>
                                    <span className="tabular-nums">
                                      <CeldaWinrate r={j.mejorWinrate} />
                                    </span>
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {algunoSinMejor && (
                      <p className="mt-2 text-xs text-slate-500">
                        «—»: ninguna de sus cartas llega a {minimo}{" "}
                        {minimo === 1 ? "partida" : "partidas"}.
                      </p>
                    )}
                  </>
                )}
              </Seccion>
            </>
          )}

          <p className="mt-2">
            <Link to="/estadisticas" className="text-blue-600 hover:font-semibold">
              ← Clasificación de la temporada
            </Link>
          </p>
        </div>
      </div>
    </>
  );
};

export default PersonajesStats;
