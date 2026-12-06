import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import Navbar from '../Navbar';

/**
 * Lo que se ve en una ruta que no existe (un enlace viejo o con erratas).
 *
 * Cloudflare sirve la web con `not_found_handling: "single-page-application"`
 * (wrangler.jsonc): cualquier URL devuelve index.html con un 200, así que el
 * "no existe" sólo lo puede decir la propia web. Sin esta ruta, React Router
 * no pintaba nada y quedaba una pantalla en blanco.
 */
const NoEncontrada = () => {
  const { pathname } = useLocation();

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
        <main className="max-w-xl mx-auto px-6 py-16">
          <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent mb-4">
            No existe esta página
          </h1>
          <p className="text-slate-600 mb-8">
            La dirección <code className="rounded bg-slate-200 px-1.5 py-0.5 text-slate-800 break-all">{pathname}</code>{' '}
            no corresponde a ninguna página de la web. Puede que el enlace esté
            mal escrito o que sea de una versión anterior.
          </p>
          <Link
            to="/"
            className="inline-block rounded-lg bg-blue-600 px-5 py-2.5 font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-300"
          >
            Ir al inicio
          </Link>
        </main>
      </div>
    </>
  );
};

export default NoEncontrada;
