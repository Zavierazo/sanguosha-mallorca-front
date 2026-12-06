import React from "react";
import { Link } from "react-router-dom";
import Navbar from "../Navbar";

/**
 * Lo que se ve cuando una página no se puede pintar, en lugar de una pantalla
 * en blanco.
 *
 * El caso para el que existe: las páginas se cargan bajo demanda (App.tsx), y
 * su código puede no llegar. Sin conexión, o tras publicar una versión nueva
 * con esta pestaña abierta, que pide un trozo con un hash que ya no existe
 * (index.tsx recarga sola una vez; si vuelve a fallar, el error llega aquí).
 * Un `React.lazy` que falla se queda fallado, así que reintentar exige
 * recargar: de ahí el botón.
 *
 * Recoge también cualquier otro error al pintar la página. El texto sirve
 * igual, y el detalle técnico va en letra pequeña.
 *
 * App.tsx lo monta con `key={pathname}`: al navegar a otra ruta se reinicia y
 * esa ruta se intenta pintar de cero.
 *
 * Va en el bundle principal (tiene que estar aunque falle un trozo): que no
 * importe nada pesado.
 */
interface Props {
  children: React.ReactNode;
}

interface Estado {
  error: unknown;
}

export default class ErrorCargaPagina extends React.Component<Props, Estado> {
  state: Estado = { error: null };

  static getDerivedStateFromError(error: unknown): Estado {
    return { error };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error("No se ha podido pintar la página:", error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (error === null) return this.props.children;

    const sinConexion = typeof navigator !== "undefined" && navigator.onLine === false;
    const detalle = error instanceof Error ? error.message : String(error);

    return (
      <>
        <Navbar />
        <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
          <main role="alert" className="max-w-xl mx-auto px-6 py-16 text-left">
            <h1 className="text-3xl font-bold text-slate-800 mb-4">
              No se ha podido cargar esta página
            </h1>
            <p className="text-slate-600 mb-2">
              {sinConexion
                ? "No hay conexión, y esta página no se había descargado todavía en esta pestaña. Cuando vuelva la red, recarga."
                : "Puede que se acabe de publicar una versión nueva de la web, o que la red haya fallado a mitad. Recargar suele arreglarlo."}
            </p>
            <p className="text-slate-600 mb-6">
              Las rondas apuntadas en Ranking están guardadas en este navegador:
              recargar no las pierde.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg bg-blue-600 px-5 py-2.5 font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-300"
              >
                🔄 Recargar
              </button>
              <Link
                to="/"
                className="rounded-lg bg-slate-200 px-5 py-2.5 font-medium text-slate-800 hover:bg-slate-300 focus:outline-none focus:ring-4 focus:ring-slate-300"
              >
                Ir al inicio
              </Link>
            </div>
            <p className="mt-6 text-xs text-slate-500 break-all">Detalle: {detalle}</p>
          </main>
        </div>
      </>
    );
  }
}
