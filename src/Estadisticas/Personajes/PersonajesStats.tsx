import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Navbar from "../../Navbar";
import { getSupabase, isSupabaseConfigured } from "../../supabase/client";
import { fetchAllPages } from "../../data/supabaseSource";
import { describeError, type Personaje } from "../../data";
import { cargarPersonajes } from "../../data/catalogo";
import CampoNumero from "../../ui/CampoNumero";
import ErrorConexion from "../../ui/ErrorConexion";
import { SelectorPersonaje } from "../../Ranking/SelectorPersonaje";
import MiniaturaPersonaje from "./MiniaturaPersonaje";
import CeldaWinrate from "./CeldaWinrate";
import DesgloseJugador from "./DesgloseJugador";
import TablaWinrate, { claseCabecera, claseColumnaFija } from "./TablaWinrate";
import {
  buscarJugador,
  desgloseJugador,
  estadisticaDeCarta,
  indexarCatalogo,
  porJugador,
  resolverCarta,
  topWinrate,
  type EstadisticaCarta,
  type FilaPersonajeJugador,
} from "./agregarPersonajes";
import {
  MESES_MAX,
  MESES_MIN,
  MINIMO_MAX,
  MINIMO_MIN,
  conFiltros,
  leerFiltros,
  type FiltrosPersonajes,
} from "./urlPersonajes";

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
 * Pulsar un jugador de la tabla por jugador despliega bajo su fila sus 10
 * cartas más jugadas y las 10 de mejor win-rate (./DesgloseJugador.tsx), de
 * las mismas filas, sin otra consulta; «Ver todas» despliega las dos listas
 * enteras (en el win-rate, las que llegan al mínimo). El jugador abierto, los
 * meses, el mínimo y «Ver todas» van en la URL (./urlPersonajes.ts) para que
 * volver de una ficha lo deje todo como estaba; la URL es su única fuente.
 * Abrir otro jugador o cerrarlo vuelve a 10.
 *
 * Encima del top, un buscador con el mismo selector del modal de ronda y de la
 * Mesa (sin tramos de nivel: aquí no hay partida) enseña la fila de cualquier
 * carta del Excel, sin mínimo, y su puesto en el ranking si llega al mínimo
 * (`estadisticaDeCarta`). Cuenta toda la historia, como el top. La carta va en
 * la URL (`personaje=<excelID>`).
 *
 * No usa ../comun/graficos.tsx a propósito: importa @mui/x-charts, que esta
 * página no necesita.
 */

const TAMANO_TOP = 10;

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

const PersonajesStats = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    jugador: jugadorPedido,
    meses,
    minimo,
    todas,
    personaje: personajePedido,
  } = leerFiltros(location.search);
  // `replace`: cambiar un filtro o abrir un jugador no deja una entrada en el
  // historial (atrás tiene que salir de la página, no deshacer clics).
  const cambiarFiltros = (cambios: Partial<FiltrosPersonajes>) => {
    const search = conFiltros(location.search, cambios);
    if (search !== location.search) navigate({ search }, { replace: true });
  };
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
  // tablas.
  useEffect(() => {
    let activa = true;
    cargarPersonajes()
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
  // Un jugador de la URL que no está en la tabla (inactivo en ese plazo, mal
  // escrito) se ignora: no se abre nada.
  const abierto = buscarJugador(jugadores, jugadorPedido);
  const desglose = useMemo(
    () =>
      abierto === null
        ? null
        : desgloseJugador(filas, abierto, minimo, todas ? Infinity : TAMANO_TOP),
    [filas, abierto, minimo, todas]
  );
  // La carta del buscador. Un excelID de la URL que no está en el catálogo
  // (o mientras el catálogo no ha llegado) se ignora: el selector no podría
  // enseñarla.
  const cartaBuscada =
    personajePedido === null ? null : indice.porExcelId.get(personajePedido) ?? null;
  const buscada = useMemo(
    () =>
      cartaBuscada === null ? null : estadisticaDeCarta(filas, cartaBuscada.excelId, minimo),
    [filas, cartaBuscada, minimo]
  );

  // Al volver de una ficha la página se monta otra vez arriba del todo: en
  // cuanto hay datos, se baja una sola vez hasta el jugador abierto. Después,
  // al abrir otro, sólo lo justo para que su fila se vea (cerrar el de arriba
  // la desplaza).
  // Cambiar los meses recarga, pero no desplaza: se está escribiendo arriba.
  const filaAbierta = useRef<HTMLTableRowElement | null>(null);
  const primeraVez = useRef(true);
  const ultimoDesplazado = useRef<string | null>(null);
  useEffect(() => {
    if (cargando) return;
    const inicial = primeraVez.current;
    primeraVez.current = false;
    if (!inicial && abierto === ultimoDesplazado.current) return;
    ultimoDesplazado.current = abierto;
    filaAbierta.current?.scrollIntoView({ block: inicial ? "start" : "nearest" });
  }, [cargando, abierto]);

  // Al plegar «Ver todas» desde el final de una lista larga, la página se
  // acorta y se quedaría mirando otra sección: se vuelve a la fila del
  // jugador. Sólo al plegar el mismo jugador; cambiar de jugador ya lo
  // resuelve el efecto de arriba.
  const anterior = useRef({ abierto, todas });
  useEffect(() => {
    const antes = anterior.current;
    anterior.current = { abierto, todas };
    if (antes.todas && !todas && antes.abierto === abierto) {
      filaAbierta.current?.scrollIntoView({ block: "nearest" });
    }
  }, [abierto, todas]);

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
              <CampoNumero
                id="minimoPartidas"
                min={MINIMO_MIN}
                max={MINIMO_MAX}
                valor={minimo}
                onCambiar={(n) => cambiarFiltros({ minimo: n })}
                className={campo}
                title="Una carta con menos partidas no entra en el top ni como mejor win-rate"
              />
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="mesesActividad" className="text-sm font-semibold text-slate-700">
                Jugadores que han jugado en los últimos
              </label>
              <CampoNumero
                id="mesesActividad"
                min={MESES_MIN}
                max={MESES_MAX}
                valor={meses}
                onCambiar={(n) => cambiarFiltros({ meses: n })}
                className={campo}
                title="Sólo para la tabla por jugador"
              />
              <span className="text-sm text-slate-600">meses</span>
            </div>
          </div>

          {errorCatalogo && (
            <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800" role="status">
              {/* El mensaje ya dice qué ha fallado (../../data/catalogo.ts). */}
              {errorCatalogo} Las tablas salen sin imagen y sin enlace a la ficha,
              y no se puede buscar un personaje.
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

          {/*
            Al recargar (otro plazo de meses) se quedan a la vista las tablas
            de antes hasta que llegan las nuevas: el top no depende de los
            meses, y vaciarlo todo en cada cambio hacía saltar la página.
          */}
          {cargando && filas.length === 0 ? (
            <p className="py-12 text-center text-slate-500">Cargando…</p>
          ) : error ? null : (
            <>
              {cargando && (
                <p className="mb-2 text-sm text-slate-500" role="status">
                  Actualizando…
                </p>
              )}
              <Seccion
                id="buscar-personaje"
                titulo="Buscar un personaje"
                descripcion={
                  <>
                    El win-rate de una carta concreta, general y por rol, de
                    todos los jugadores, aunque tenga menos partidas que el
                    mínimo.
                  </>
                }
              >
                <div className="max-w-md">
                  <SelectorPersonaje
                    personajes={catalogo}
                    sinTramos
                    nivel={cartaBuscada?.nivel ?? 1}
                    valor={cartaBuscada?.nombre ?? null}
                    excelId={cartaBuscada?.excelId ?? null}
                    onChange={(excelId) => cambiarFiltros({ personaje: excelId })}
                    label="Personaje"
                    ariaLabel="Buscar un personaje"
                  />
                </div>
                {buscada && (
                  <div className="mt-4">
                    {buscada.carta === null ? (
                      <SinDatos>Nadie ha jugado aún con esta carta.</SinDatos>
                    ) : (
                      <>
                        <TablaWinrate
                          filas={[{ carta: buscada.carta, numero: buscada.puesto }]}
                          titulo="Win-rate de la carta buscada, general y por rol"
                          miniatura={miniatura}
                        />
                        <p className="mt-2 text-sm text-slate-600" role="status">
                          {buscada.puesto !== null ? (
                            <>
                              Puesto {buscada.puesto} de {buscada.total} en win-rate.
                            </>
                          ) : (
                            <>
                              No entra en el ranking de win-rate: tiene{" "}
                              {buscada.carta.partidas}{" "}
                              {buscada.carta.partidas === 1 ? "partida" : "partidas"} y el
                              mínimo es {minimo}.
                            </>
                          )}
                        </p>
                      </>
                    )}
                  </div>
                )}
              </Seccion>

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
                  // El mínimo ya lo dice la descripción, justo encima.
                  <SinDatos>Ninguna carta llega al mínimo.</SinDatos>
                ) : (
                  <TablaWinrate
                    filas={top.map((carta, i) => ({ carta, numero: i + 1 }))}
                    titulo="Personajes con más win-rate, general y por rol"
                    miniatura={miniatura}
                  />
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
                    {minimo === 1 ? "partida" : "partidas"} con ella). Pulsa un
                    jugador para ver sus {TAMANO_TOP} cartas más jugadas y sus{" "}
                    {TAMANO_TOP} de mejor win-rate, o todas con «Ver todas».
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
                          {jugadores.map((j, indice) => {
                            const esAbierto = j.jugador === abierto;
                            // Por posición, no por nombre: un nombre puede llevar espacios.
                            const idDesglose = `desglose-jugador-${indice}`;
                            const fondo = esAbierto ? "bg-blue-50" : "bg-white";
                            return (
                              <React.Fragment key={j.jugador}>
                                <tr
                                  ref={esAbierto ? filaAbierta : undefined}
                                  className={`border-t border-slate-200 align-middle ${fondo}`}
                                >
                                  <th
                                    scope="row"
                                    className={`sticky left-0 z-10 ${fondo} whitespace-nowrap px-3 py-1.5`}
                                  >
                                    <button
                                      type="button"
                                      // Otro jugador (o cerrar) vuelve a 10 por lista.
                                      onClick={() =>
                                        cambiarFiltros({ jugador: esAbierto ? null : j.jugador, todas: false })
                                      }
                                      aria-expanded={esAbierto}
                                      aria-controls={esAbierto ? idDesglose : undefined}
                                      title={esAbierto ? "Cerrar el desglose" : `Ver las cartas de ${j.jugador}`}
                                      className="flex items-center gap-1 rounded font-semibold text-blue-600 hover:underline focus:outline-none focus:ring-2 focus:ring-blue-300"
                                    >
                                      <span aria-hidden="true" className="w-3 text-xs text-slate-500">
                                        {esAbierto ? "▾" : "▸"}
                                      </span>
                                      {j.jugador}
                                    </button>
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
                                {esAbierto && desglose && (
                                  <tr id={idDesglose} className="bg-blue-50">
                                    <td colSpan={3} className="px-3 pb-4 pt-1">
                                      {/*
                                       * Pegado a la izquierda y del ancho de la pantalla: en el
                                       * móvil la tabla es más ancha que la pantalla y, sin esto,
                                       * el desglose se saldría por la derecha. Lo que se resta son
                                       * los márgenes de la página, de la sección y de la celda.
                                       */}
                                      <div className="sticky left-3 max-w-[calc(100vw-5rem)] sm:max-w-[calc(100vw-7.5rem)]">
                                        <DesgloseJugador
                                          jugador={j.jugador}
                                          desglose={desglose}
                                          minimo={minimo}
                                          miniatura={miniatura}
                                          tamano={TAMANO_TOP}
                                          todas={todas}
                                          onCambiarTodas={(t) => cambiarFiltros({ todas: t })}
                                        />
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    {algunoSinMejor && (
                      <p className="mt-2 text-xs text-slate-500">
                        «—»: ninguna llega al mínimo.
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
