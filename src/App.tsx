import React, { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import './App.css';
import Estadisticas from './Estadisticas';
import NivelJugadores from './Estadisticas/NivelJugadores';
import Home from './Home';

// Carga diferida: cada página baja sólo lo suyo. La Mesa es la que más se
// abre (cada jugador, con el enlace en el móvil) y antes arrastraba el
// formulario de Ranking (jsonforms, react-select, react-modal) y las
// estadísticas; Espía y Bandos además se llevan @mui/x-charts. Se quedan en
// el bundle principal Home y las dos estadísticas más ligeras.
//
// Tras publicar, una pestaña abierta antes puede pedir un trozo que ya no
// existe: lo resuelve el manejador de `vite:preloadError` de index.tsx.
const Ranking = lazy(() => import('./Ranking'));
const Mesa = lazy(() => import('./Mesa/MesaPage'));
const Torneos = lazy(() => import('./Torneos'));
const PartidasJugadas = lazy(() => import('./Estadisticas/PartidasJugadas/PartidasJugadas'));
const PersonajesStats = lazy(() => import('./Estadisticas/Personajes/PersonajesStats'));
const Espia = lazy(() => import('./Estadisticas/Espia/Espia'));
const Bandos = lazy(() => import('./Estadisticas/Bandos/Bandos'));

const cargando = (
  <p className="py-12 text-center text-slate-500">Cargando…</p>
);

function App() {
  return (
    <div id="root" className="App">
      <Suspense fallback={cargando}>
        <Routes>
          <Route path='/' element={<Home />} />
          <Route path='/ranking' element={<Ranking />} />
          <Route path='/mesa' element={<Mesa />} />
          <Route path='/estadisticas' element={<Estadisticas />} />
          <Route path='/estadisticas/nivel-jugadores' element={<NivelJugadores />} />
          <Route path='/estadisticas/partidas' element={<PartidasJugadas />} />
          <Route path='/estadisticas/personajes' element={<PersonajesStats />} />
          <Route path='/estadisticas/espia' element={<Espia />} />
          <Route path='/estadisticas/bandos' element={<Bandos />} />
          <Route path='/torneos' element={<Torneos />} />
        </Routes>
      </Suspense>
    </div>
  );
}

export default App;
