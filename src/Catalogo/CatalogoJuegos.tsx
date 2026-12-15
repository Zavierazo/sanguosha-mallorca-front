import React, { useEffect, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Navbar from "../Navbar";
import FichaJuego from "./FichaJuego";
import {
  conFiltros,
  filtrarJuegos,
  hayFiltros,
  leerFiltros,
  SIN_FILTROS,
  TRAMOS_PERSONAJES,
  TRAMOS_PRECIO,
  vecinosDe,
  type FiltrosJuegos,
} from "./filtrosJuegos";
import {
  JUEGOS,
  NOMBRE_TIPO_JUEGO,
  PROPIETARIOS,
  rutaImagenJuego,
  textoPrecio,
  TIPOS_JUEGO,
  UIS_JUEGO,
} from "./juegos";

/** Marca de una ficha abierta desde la rejilla: cerrarla es volver atrás. */
interface EstadoCatalogo {
  desdeCatalogo?: boolean;
}

const CatalogoJuegos = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const filtros = useMemo(() => leerFiltros(location.search), [location.search]);
  const visibles = useMemo(() => filtrarJuegos(JUEGOS, filtros), [filtros]);
  const abierto = useMemo(
    () => (filtros.juego ? JUEGOS.find((j) => j.id === filtros.juego) ?? null : null),
    [filtros.juego]
  );
  // Las flechas de la ficha recorren la rejilla tal como se ve (con filtros).
  const vecinos = useMemo(() => vecinosDe(visibles, abierto?.id ?? null), [visibles, abierto]);

  // Un ?juego= que no existe (enlace viejo o mal copiado) se quita.
  useEffect(() => {
    if (filtros.juego && !abierto)
      navigate({ search: conFiltros(location.search, { juego: null }) }, { replace: true });
  }, [filtros.juego, abierto, location.search, navigate]);

  // Los filtros no llenan el historial; abrir un juego sí (Atrás lo cierra).
  const cambiarFiltros = (cambios: Partial<FiltrosJuegos>) =>
    navigate(
      { search: conFiltros(location.search, cambios) },
      { replace: true, state: location.state }
    );

  const abrir = (id: string) =>
    navigate(
      { search: conFiltros(location.search, { juego: id }) },
      { state: { desdeCatalogo: true } satisfies EstadoCatalogo }
    );

  // Pasar a otra ficha sustituye ?juego= sin llenar el historial, con el
  // mismo state: Atrás (o cerrar) sigue volviendo a la rejilla.
  const irA = (id: string) =>
    navigate(
      { search: conFiltros(location.search, { juego: id }) },
      { replace: true, state: location.state }
    );

  const cerrar = () => {
    if ((location.state as EstadoCatalogo | null)?.desdeCatalogo) navigate(-1);
    else navigate({ search: conFiltros(location.search, { juego: null }) }, { replace: true });
  };

  const campo =
    "rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm shadow-sm focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-200";

  const selector = (
    id: string,
    etiqueta: string,
    valor: string | null,
    opciones: readonly { valor: string; nombre: string }[],
    onCambiar: (v: string | null) => void
  ) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-semibold text-slate-700">
        {etiqueta}
      </label>
      <select
        id={id}
        value={valor ?? ""}
        onChange={(e) => onCambiar(e.target.value || null)}
        className={campo}
      >
        <option value="">Todos</option>
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.nombre}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
        <div className="mx-auto max-w-5xl px-4 py-10 text-left sm:px-6">
          <h1 className="mb-8 bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-center text-4xl font-bold text-transparent">
            Catálogo de juegos
          </h1>

          {JUEGOS.length === 0 ? (
            <p className="text-center text-slate-600">Todavía no hay juegos en el catálogo.</p>
          ) : (
            <>
              <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {selector(
                  "filtroTipo",
                  "Tipo",
                  filtros.tipo,
                  TIPOS_JUEGO.map((t) => ({ valor: t, nombre: NOMBRE_TIPO_JUEGO[t] })),
                  (v) => cambiarFiltros({ tipo: v as FiltrosJuegos["tipo"] })
                )}
                {selector(
                  "filtroUi",
                  "UI",
                  filtros.ui,
                  UIS_JUEGO.map((u) => ({ valor: u, nombre: u })),
                  (v) => cambiarFiltros({ ui: v as FiltrosJuegos["ui"] })
                )}
                {selector(
                  "filtroPrecio",
                  "Precio",
                  filtros.precio,
                  TRAMOS_PRECIO.map((t) => ({ valor: t.id, nombre: t.nombre })),
                  (v) => cambiarFiltros({ precio: v as FiltrosJuegos["precio"] })
                )}
                {selector(
                  "filtroPersonajes",
                  "Personajes",
                  filtros.personajes,
                  TRAMOS_PERSONAJES.map((t) => ({ valor: t.id, nombre: t.nombre })),
                  (v) => cambiarFiltros({ personajes: v as FiltrosJuegos["personajes"] })
                )}
                {selector(
                  "filtroPropietario",
                  "Propietario",
                  filtros.propietario,
                  PROPIETARIOS.map((p) => ({ valor: p, nombre: p })),
                  (v) => cambiarFiltros({ propietario: v })
                )}
              </div>
              <label className="-mt-3 mb-6 inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={filtros.ocultarSuperados}
                  onChange={(e) => cambiarFiltros({ ocultarSuperados: e.target.checked })}
                  className="h-4 w-4 accent-purple-600"
                />
                Ocultar superados
              </label>

              {visibles.length === 0 ? (
                <div className="py-8 text-center text-slate-600">
                  <p className="mb-3">Ningún juego cumple los filtros.</p>
                  {hayFiltros(filtros) && (
                    <button
                      type="button"
                      onClick={() => cambiarFiltros(SIN_FILTROS)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
                    >
                      Quitar filtros
                    </button>
                  )}
                </div>
              ) : (
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                  {visibles.map((j) => (
                    <li key={j.id}>
                      <button
                        type="button"
                        onClick={() => abrir(j.id)}
                        className="flex h-full w-full flex-col overflow-hidden rounded-xl bg-white text-left shadow-md transition-shadow hover:shadow-xl focus:outline-none focus-visible:ring-4 focus-visible:ring-purple-300"
                      >
                        {/* La imagen va absoluta: si no, una vertical estira el
                            recuadro (min-height: auto de flex gana a aspect-ratio). */}
                        <span className="relative block aspect-square w-full shrink-0 bg-slate-100">
                          <img
                            src={rutaImagenJuego(j)}
                            // El nombre ya va escrito debajo: con alt el lector lo diría dos veces.
                            alt=""
                            loading="lazy"
                            className="absolute inset-0 h-full w-full object-contain p-2"
                          />
                        </span>
                        <span className="flex flex-1 flex-col gap-0.5 px-3 py-2">
                          <span className="font-semibold leading-tight text-slate-900">{j.nombre}</span>
                          <span className="text-xs text-slate-500">
                            {/* El tipo sólo sale en la ficha (decisión del cliente). */}
                            {textoPrecio(j.precio)} ·{" "}
                            {/* Espacio duro: en el móvil no separa el número de "personajes". */}
                            {`${j.personajes}\u00a0personajes`}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
      <FichaJuego
        juego={abierto}
        anterior={vecinos.anterior}
        siguiente={vecinos.siguiente}
        onIr={irA}
        onCerrar={cerrar}
      />
    </>
  );
};

export default CatalogoJuegos;
