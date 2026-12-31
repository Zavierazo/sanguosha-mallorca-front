import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import catalogo from "virtual:catalogo-kw";
import Navbar from "../Navbar";
import { isSupabaseConfigured } from "../supabase/client";
import { crearMesaKw } from "../supabase/mesaKw";
import { DINASTIAS_KW, packsDelCatalogo, type DinastiaKw } from "./catalogoKw";
import {
  crearRutaMesaKw,
  leerIdiomaRecordado,
  mensajeErrorKw,
  recordarIdioma,
} from "./estadoMesaKw";
import {
  MINIMO_CARTAS_KW,
  cartasPorJugador,
  dosDinastiasAlAzar,
  poolKw,
  repartirKw,
} from "./reglasKw";
import {
  IDIOMAS_KW,
  IDIOMA_INICIAL_KW,
  LANG_HTML,
  NOMBRE_IDIOMA,
  TEXTOS_KW,
  esIdiomaKw,
  type IdiomaKw,
} from "./textosKw";

const JUGADORES = [2, 3, 4, 5, 6, 7, 8, 9, 10];
const CARTAS = [5, 6, 7, 8, 9, 10, 11, 12];
const CLASE_SELECT = "rounded border border-gray-300 bg-white px-2 py-1";

/**
 * /kw: crear una mesa de Kingdom Wars. Cualquiera, sin login. Al crear, este
 * navegador baraja y reparte (repartirKw) y la BD guarda las manos.
 */
const CrearMesaKw = () => {
  const [idioma, setIdioma] = useState<IdiomaKw>(() => leerIdiomaRecordado() ?? IDIOMA_INICIAL_KW);
  const [jugadores, setJugadores] = useState(6);
  const [pedidas, setPedidas] = useState(7);
  const [baneadas, setBaneadas] = useState<[DinastiaKw, DinastiaKw]>(() =>
    dosDinastiasAlAzar(DINASTIAS_KW)
  );
  const todosLosPacks = useMemo(() => packsDelCatalogo(catalogo), []);
  const [packs, setPacks] = useState<string[]>(todosLosPacks);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creada, setCreada] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const t = TEXTOS_KW[idioma];
  const disponibles = poolKw(catalogo, packs, baneadas).length;
  const porJugador = cartasPorJugador(disponibles, jugadores, pedidas);
  const bloqueo =
    packs.length === 0 ? t.sinExpansiones : porJugador < MINIMO_CARTAS_KW ? t.pocasCartas : null;
  const enlace = creada
    ? crearRutaMesaKw(new URL(import.meta.env.BASE_URL, window.location.origin).toString(), creada)
    : null;

  const cambiarIdioma = (valor: string) => {
    if (!esIdiomaKw(valor)) return;
    setIdioma(valor);
    recordarIdioma(valor);
  };

  const cambiarBaneada = (i: 0 | 1, valor: string) => {
    const d = DINASTIAS_KW.find((x) => x === valor);
    if (!d) return;
    setBaneadas((previas) => (i === 0 ? [d, previas[1]] : [previas[0], d]));
  };

  const alternarPack = (pack: string) =>
    setPacks((previos) =>
      previos.includes(pack) ? previos.filter((p) => p !== pack) : [...previos, pack]
    );

  const crear = async () => {
    if (bloqueo || creando) return;
    setCreando(true);
    setError(null);
    try {
      const manos = repartirKw(poolKw(catalogo, packs, baneadas), jugadores, pedidas, baneadas);
      const id = await crearMesaKw({ idioma, jugadores, cartasPedidas: pedidas, baneadas, packs, manos });
      setCreada(id);
      setAviso(null);
    } catch (e: unknown) {
      setError(t.noSeCrea(mensajeErrorKw(e, t, "crear")));
    } finally {
      setCreando(false);
    }
  };

  const copiar = async () => {
    if (!enlace) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error();
      await navigator.clipboard.writeText(enlace);
      setAviso(t.enlaceCopiado);
    } catch {
      setAviso(t.noSeCopia);
    }
  };

  const compartir = async () => {
    if (!enlace || typeof navigator.share !== "function") return;
    try {
      await navigator.share({ title: t.titulo, url: enlace });
    } catch {
      // Cancelado por el usuario: nada que decir.
    }
  };

  return (
    <>
      <Navbar />
      <main lang={LANG_HTML[idioma]} className="mx-auto max-w-xl space-y-6 px-4 py-8 text-left">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-slate-800">{t.titulo}</h1>
          <label className="flex items-center gap-2 text-sm font-medium">
            {t.idioma}
            <select value={idioma} onChange={(e) => cambiarIdioma(e.target.value)} className={CLASE_SELECT}>
              {IDIOMAS_KW.map((i) => (
                <option key={i} value={i}>
                  {NOMBRE_IDIOMA[i]}
                </option>
              ))}
            </select>
          </label>
        </div>

        {creada && enlace ? (
          <section className="space-y-3 rounded-lg border border-green-300 bg-green-50 p-4">
            <p className="font-medium text-green-900">{t.mesaCreada}</p>
            <p className="break-all rounded bg-white p-2 font-mono text-sm">{enlace}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void copiar()}
                className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-medium text-white hover:bg-blue-800"
              >
                {t.copiarEnlace}
              </button>
              {typeof navigator.share === "function" && (
                <button
                  type="button"
                  onClick={() => void compartir()}
                  className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-medium text-white hover:bg-blue-800"
                >
                  {t.compartir}
                </button>
              )}
              <Link
                to={`/kw/mesa?m=${creada}`}
                className="rounded-lg bg-green-700 px-3 py-2 text-sm font-medium text-white hover:bg-green-800"
              >
                {t.irALaMesa}
              </Link>
              <button
                type="button"
                onClick={() => {
                  setCreada(null);
                  setAviso(null);
                }}
                className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium hover:bg-gray-50"
              >
                {t.otraMesa}
              </button>
            </div>
            {aviso && <p role="status" className="text-sm text-gray-700">{aviso}</p>}
          </section>
        ) : (
          <section className="space-y-5">
            <div className="flex flex-wrap gap-x-6 gap-y-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                {t.jugadores}
                <select
                  value={jugadores}
                  onChange={(e) => setJugadores(Number(e.target.value))}
                  className={CLASE_SELECT}
                >
                  {JUGADORES.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm font-medium">
                {t.cartasPorJugador}
                <select
                  value={pedidas}
                  onChange={(e) => setPedidas(Number(e.target.value))}
                  className={CLASE_SELECT}
                >
                  {CARTAS.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">{t.dinastiasBaneadas}</legend>
              <div className="flex flex-wrap items-center gap-2">
                {([0, 1] as const).map((i) => (
                  <select
                    key={i}
                    aria-label={`${t.dinastiasBaneadas} ${i + 1}`}
                    value={baneadas[i]}
                    onChange={(e) => cambiarBaneada(i, e.target.value)}
                    className={CLASE_SELECT}
                  >
                    {/* La del otro desplegable no se ofrece: nunca la misma dos veces. */}
                    {DINASTIAS_KW.filter((d) => d !== baneadas[1 - i]).map((d) => (
                      <option key={d} value={d}>
                        {t.dinastia[d]}
                      </option>
                    ))}
                  </select>
                ))}
                <button
                  type="button"
                  onClick={() => setBaneadas(dosDinastiasAlAzar(DINASTIAS_KW))}
                  className="rounded-lg border border-gray-300 bg-white px-3 py-1 text-sm font-medium hover:bg-gray-50"
                >
                  {t.aleatorio}
                </button>
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">{t.expansiones}</legend>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {todosLosPacks.map((p) => (
                  <label key={p} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={packs.includes(p)}
                      onChange={() => alternarPack(p)}
                      className="h-4 w-4"
                    />
                    {p}
                  </label>
                ))}
              </div>
            </fieldset>

            <p role="status" className="text-sm text-gray-700">
              {bloqueo ?? t.disponibles(disponibles, porJugador, pedidas)}
            </p>

            {!isSupabaseConfigured ? (
              <p className="text-sm text-red-700">
                Faltan VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY en este despliegue.
              </p>
            ) : (
              <button
                type="button"
                onClick={() => void crear()}
                disabled={bloqueo !== null || creando}
                aria-busy={creando}
                className="rounded-lg bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {creando ? t.creando : t.crearMesa}
              </button>
            )}
            {error && (
              <p role="alert" className="rounded border border-red-300 bg-red-50 p-2 text-sm text-red-800">
                {error}
              </p>
            )}
          </section>
        )}
      </main>
    </>
  );
};

export default CrearMesaKw;
