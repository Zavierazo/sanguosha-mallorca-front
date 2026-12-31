import React, { useEffect, useMemo, useState } from "react";
import Navbar from "../Navbar";
import { describeError, leerConReintento, llamarRpcConTope } from "../data";
import { getSupabase, isSupabaseConfigured } from "../supabase/client";
import ErrorConexion from "../ui/ErrorConexion";
import type { Database } from "../supabase/database.types";

type Fila = Database["public"]["Functions"]["fn_torneos"]["Returns"][number];
type TorneoCompleto = Pick<
  Database["public"]["Views"]["v_torneos_completos"]["Row"],
  "torneo_id" | "fecha"
>;

/** Valor del selector cuando no se filtra por temporada. */
const TODAS = "todas" as const;
type Temporada = number | typeof TODAS;

// ---------------------------------------------------------------------------

const columnas = [
  { clave: "pos", texto: "Pos", ayuda: "Puesto en la clasificación: ponderado, torneos ganados y, para deshacer el empate, podios. Sólo se comparte puesto cuando coinciden en las tres", centrada: true },
  { clave: "jugador", texto: "Jugador" },
  { clave: "ganados", texto: "🏆 Ganados", ayuda: "Torneos completos ganados", centrada: true },
  { clave: "podio", texto: "🏅 Podio", ayuda: "Veces entre los tres primeros por puntos del torneo", centrada: true },
  { clave: "participados", texto: "Participados", ayuda: "Torneos completos en los que ha jugado", centrada: true },
  { clave: "pct_wins", texto: "★ % Wins", ayuda: "Torneos ganados sobre torneos jugados", centrada: true },
];

// `fn_torneos` devuelve además `ponderado` y `elo`. No se pintan, pero son las
// dos claves que ordenan la tabla y de las que sale `pos`, así que se quedan en
// la función: son la explicación de por qué las filas van en ese orden y no en el
// de la columna de torneos ganados.

const Torneos = () => {
  const [temporada, setTemporada] = useState<Temporada>(TODAS);
  const [torneos, setTorneos] = useState<TorneoCompleto[]>([]);
  const [filas, setFilas] = useState<Fila[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  /**
   * El fallo es de configuración del despliegue, no de la base de datos.
   * Reintentar no lo arregla, así que no se ofrece el botón.
   */
  const [sinConfigurar, setSinConfigurar] = useState<boolean>(false);

  /**
   * Contador que sólo existe para relanzar los efectos sin cambiar la
   * temporada. Es lo que hacen los botones de reintentar: repetir las mismas
   * consultas (la clasificación y la lista de torneos completos).
   */
  const [recarga, setRecarga] = useState<number>(0);
  /** Si la lista de torneos completos no se pudo leer, por qué. */
  const [errorTorneos, setErrorTorneos] = useState<string | null>(null);

  // Lista de torneos completos: da a la vez las temporadas del selector y el
  // recuento que sirve de denominador del ponderado.
  //
  // Se traen las 50 filas y se agrupan aquí en lugar de pedir una vista
  // agregada: son pocas y crecen despacio (50 en once años), así que el corte
  // de PostgREST en 1000 filas queda muy lejos.
  //
  // Con el tope y el reintento de las demás lecturas: antes un fallo sólo iba
  // a la consola, y el selector se quedaba con "Todas" y sin el recuento de
  // torneos sin decir por qué. Si falla, se conserva la lista que hubiera.
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelado = false;

    leerConReintento("v_torneos_completos", () =>
      llamarRpcConTope((signal) =>
        getSupabase()
          .from("v_torneos_completos")
          .select("torneo_id, fecha")
          .order("fecha", { ascending: false })
          .abortSignal(signal)
      )
    )
      .then((data) => {
        if (cancelado) return;
        setTorneos(data ?? []);
        setErrorTorneos(null);
      })
      .catch((err: unknown) => {
        if (!cancelado) setErrorTorneos(describeError(err));
      });

    return () => {
      cancelado = true;
    };
  }, [recarga]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setCargando(false);
      setSinConfigurar(true);
      setError(
        "Faltan VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY en este " +
          "despliegue."
      );
      setFilas([]);
      return;
    }

    // Cambiar de temporada relanza el efecto, y esta bandera descarta la
    // respuesta de la consulta anterior: sin ella, la más lenta podría llegar
    // la última y pintar otra temporada bajo el título de la elegida.
    let cancelado = false;
    setCargando(true);
    setError(null);

    // Sin argumentos, fn_torneos recorre toda la historia. Es como se lanzaba la
    // consulta original, que llevaba el filtro de fechas comentado.
    //
    // Con tope de 10 s (sin él, una petición colgada dejaba "Cargando…" para
    // siempre) y un reintento para el 57014 del statement_timeout de anon.
    leerConReintento("fn_torneos", () =>
      llamarRpcConTope((signal) =>
        getSupabase()
          .rpc(
            "fn_torneos",
            temporada === TODAS
              ? {}
              : { p_desde: `${temporada}-01-01`, p_hasta: `${temporada}-12-31` }
          )
          .abortSignal(signal)
      )
    )
      .then((data) => {
        if (cancelado) return;
        setFilas(data ?? []);
        setCargando(false);
      })
      .catch((err: unknown) => {
        if (cancelado) return;
        setError(describeError(err));
        setFilas([]);
        setCargando(false);
      });

    return () => {
      cancelado = true;
    };
  }, [temporada, recarga]);

  const temporadas = useMemo(() => {
    const anyos = new Set<number>();
    for (const t of torneos) {
      if (t.fecha) anyos.add(Number(t.fecha.slice(0, 4)));
    }
    return Array.from(anyos).sort((a, b) => b - a);
  }, [torneos]);

  const torneosEnRango = useMemo(() => {
    if (temporada === TODAS) return torneos.length;
    return torneos.filter((t) => t.fecha?.startsWith(`${temporada}`)).length;
  }, [torneos, temporada]);

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
        <div className="max-w-3xl mx-auto px-4 py-10 sm:px-6">
          <div className="mb-8">
            <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent mb-2">
              Torneos
            </h1>
            <p className="text-slate-600">
              Quién gana torneos, no partidas. Sólo cuentan los torneos que
              completaron la liguilla: tantas partidas jugadas como jugadores en
              la mesa, de forma que todos han sido Rey una vez.
            </p>
          </div>

          {/* Selector de temporada */}
          <div className="mb-6 flex flex-wrap items-center gap-4">
            <label
              htmlFor="temporada"
              className="text-sm font-semibold text-slate-700"
            >
              Temporada
            </label>
            <select
              id="temporada"
              value={temporada}
              onChange={(e) =>
                setTemporada(
                  e.target.value === TODAS ? TODAS : Number(e.target.value)
                )
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
            >
              <option value={TODAS}>Todas</option>
              {temporadas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>

            {/* Los ganadores sólo con la clasificación ya llegada: mientras
                carga son los de la temporada anterior, y tras un fallo, 0. */}
            {torneos.length > 0 && (
              <span className="text-sm text-slate-500">
                {torneosEnRango} torneos completos
                {!cargando && !error && ` · ${filas.length} ganadores`}
              </span>
            )}

            {/*
              Con el aviso rojo general a la vista sobra: su Reintentar repite
              también esta lectura.
            */}
            {errorTorneos && !error && (
              <span role="alert" className="text-sm text-amber-700" title={errorTorneos}>
                ⚠️ No se ha podido leer la lista de temporadas.{" "}
                <button
                  type="button"
                  className="font-semibold underline hover:text-amber-900"
                  onClick={() => setRecarga((n) => n + 1)}
                >
                  Reintentar
                </button>
              </span>
            )}
          </div>

          {/*
            Como en Estadísticas, aquí no hay nada que enseñar sin la base de
            datos: sólo ella sabe qué torneos completaron la liguilla.
          */}
          {error && (
            <ErrorConexion
              que="la clasificación de torneos"
              detalle={error}
              onReintentar={
                sinConfigurar ? undefined : () => setRecarga((n) => n + 1)
              }
              reintentando={cargando}
            />
          )}

          {cargando ? (
            <p className="py-12 text-center text-slate-500">Cargando…</p>
          ) : filas.length === 0 && !error ? (
            <p className="py-12 text-center text-slate-500">
              {temporada === TODAS
                ? "No hay ningún torneo completo registrado."
                : `Ningún torneo completo en ${temporada}.`}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl bg-white shadow-lg">
              <table className="w-full border-collapse text-sm">
                <caption className="sr-only">
                  Clasificación por torneos ganados
                  {temporada === TODAS ? " (toda la historia)" : ` en ${temporada}`}
                </caption>
                <thead>
                  <tr className="bg-slate-800 text-white">
                    {columnas.map((c) => (
                      <th
                        key={c.clave}
                        scope="col"
                        title={c.ayuda}
                        className={`whitespace-nowrap px-3 py-3 text-xs font-semibold uppercase tracking-wide ${
                          c.centrada ? "text-center" : "text-left"
                        }`}
                      >
                        {c.texto}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filas.map((f, i) => (
                    <tr
                      key={f.jugador}
                      className={i % 2 === 0 ? "bg-white" : "bg-slate-50"}
                    >
                      <td className="px-3 py-1 text-center font-mono text-slate-500 tabular-nums">
                        {f.pos}
                      </td>
                      <th
                        scope="row"
                        className="whitespace-nowrap px-3 py-1 text-left font-semibold text-slate-800"
                      >
                        {f.jugador}
                      </th>
                      <td className="px-3 py-1 text-center font-semibold tabular-nums">
                        {f.ganados}
                      </td>
                      <td className="px-3 py-1 text-center tabular-nums">
                        {f.podio}
                      </td>
                      <td className="px-3 py-1 text-center tabular-nums">
                        {f.participados}
                      </td>
                      <td className="whitespace-nowrap px-3 py-1 text-center tabular-nums">
                        <span aria-hidden="true" className="text-amber-400">
                          ★
                        </span>{" "}
                        <span className="font-semibold">{f.pct_wins} %</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-6 space-y-1 text-xs text-slate-500">
            <p>
              Sólo aparece quien haya ganado al menos un torneo completo. El
              ganador de un torneo es quien más puntos suma. Si hay empate,
              deciden, por este orden: la mejor partida; la mejor partida de
              espía, de Rey y de leal; las partidas jugadas de espía, de Rey y
              de leal; las partidas ganadas; los puntos sin contar las partidas
              perdidas de Rey, leal o rebelde; y, si siguen empatados, el orden
              alfabético.
            </p>
            <p>
              Aquí cuentan todas las partidas del torneo, también las de cuatro
              jugadores y las no puntuables. Es lo contrario que en Estadísticas,
              y por eso las dos secciones no tienen que cuadrar.
            </p>
            <p>
              El podio se reparte por puntos, sin desempate: si dos jugadores
              empatan comparten puesto, así que un torneo puede dar más de tres
              podios.
            </p>
            <p>
              El orden no es el de la columna de torneos ganados: manda el
              ponderado, que es torneos ganados × torneos jugados ÷ total de
              torneos completos. Premia ganar habiendo jugado mucho, así que dos
              victorias en veinticuatro torneos valen más que cuatro en diez. A
              igualdad de ponderado y de torneos ganados, sube quien tenga más
              podios; dos jugadores sólo comparten puesto si coinciden en los
              tres.
            </p>
          </div>
        </div>
      </div>
    </>
  );
};

export default Torneos;
