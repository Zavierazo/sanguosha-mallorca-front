import React, { Suspense, lazy } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import './App.css';
import Estadisticas from './Estadisticas';
import NivelJugadores from './Estadisticas/NivelJugadores';
import Home from './Home';
import NoEncontrada from './NoEncontrada';
import ErrorCargaPagina from './ui/ErrorCargaPagina';

// Carga diferida: cada página baja sólo lo suyo. La Mesa es la que más se
// abre (cada jugador, con el enlace en el móvil) y antes arrastraba el
// formulario de Ranking (jsonforms, react-select, react-modal) y las
// estadísticas; Espía y Bandos además se llevan @mui/x-charts. Se quedan en
// el bundle principal Home, las dos estadísticas más ligeras y la página de
// ruta inexistente (diminuta, y tiene que salir aunque falle un trozo).
//
// Tras publicar, una pestaña abierta antes puede pedir un trozo que ya no
// existe: lo resuelve el manejador de `vite:preloadError` de index.tsx, que
// recarga una vez. Si aun así no carga (o no hay conexión), ErrorCargaPagina
// lo dice con un botón de recargar en lugar de dejar la pantalla en blanco.
const Ranking = lazy(() => import('./Ranking'));
const Mesa = lazy(() => import('./Mesa/MesaPage'));
const Torneos = lazy(() => import('./Torneos'));
const PartidasJugadas = lazy(() => import('./Estadisticas/PartidasJugadas/PartidasJugadas'));
const PersonajesStats = lazy(() => import('./Estadisticas/Personajes/PersonajesStats'));
const Espia = lazy(() => import('./Estadisticas/Espia/Espia'));
const Bandos = lazy(() => import('./Estadisticas/Bandos/Bandos'));
const HistorialPartidas = lazy(() => import('./Historial/HistorialPartidas'));
const CatalogoJuegos = lazy(() => import('./Catalogo/CatalogoJuegos'));
// Kingdom Wars: su propia mesa (script 46 de la BD), aparte de /mesa.
const CrearMesaKw = lazy(() => import('./Kw/CrearMesaKw'));
const MesaKw = lazy(() => import('./Kw/MesaKwPage'));

const cargando = (
  <p className="py-12 text-center text-slate-500">Cargando…</p>
);

function App() {
  // La clave reinicia el aviso de error al cambiar de ruta: la página nueva se
  // intenta pintar de cero.
  const { pathname } = useLocation();
  return (
    <div className="App">
      <ErrorCargaPagina key={pathname}>
      <Suspense fallback={cargando}>
        <Routes>
          <Route path='/' element={<Home />} />
          <Route path='/ranking' element={<Ranking />} />
          <Route path='/mesa' element={<Mesa />} />
          <Route path='/historial' element={<HistorialPartidas />} />
          <Route path='/estadisticas' element={<Estadisticas />} />
          <Route path='/estadisticas/nivel-jugadores' element={<NivelJugadores />} />
          <Route path='/estadisticas/partidas' element={<PartidasJugadas />} />
          <Route path='/estadisticas/personajes' element={<PersonajesStats />} />
          <Route path='/estadisticas/espia' element={<Espia />} />
          <Route path='/estadisticas/bandos' element={<Bandos />} />
          <Route path='/torneos' element={<Torneos />} />
          <Route path='/juegos' element={<CatalogoJuegos />} />
          <Route path='/kw' element={<CrearMesaKw />} />
          <Route path='/kw/mesa' element={<MesaKw />} />
          <Route path='*' element={<NoEncontrada />} />
        </Routes>
      </Suspense>
      </ErrorCargaPagina>
    </div>
  );
}

export default App;
