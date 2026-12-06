import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import { BrowserRouter } from 'react-router-dom';

/*
 * Las páginas se cargan bajo demanda (App.tsx). Tras publicar una versión
 * nueva, una pestaña abierta antes pide trozos con un hash que ya no existe:
 * Cloudflare contesta con index.html (vuelta a la SPA) y el import falla. Se
 * recarga para coger la versión nueva. Una sola vez cada 10 s: si el trozo
 * sigue sin cargar tras recargar, el fallo es otro y se deja ver en vez de
 * entrar en bucle.
 *
 * Recargar pierde lo que no está en localStorage (el orden de introducción de
 * Ranking), pero sólo pasa al navegar a una página que esta pestaña aún no
 * había cargado.
 *
 * Sin conexión no se recarga: el fallo no es de versión, y recargar cambiaría
 * la web por la página de error del navegador. El error sigue su camino y lo
 * enseña ErrorCargaPagina (App.tsx), con un botón para recargar cuando vuelva
 * la red. Lo mismo cuando se deja de recargar para no entrar en bucle.
 */
const CLAVE_RECARGA = 'recargaPorTrozo-v1';
window.addEventListener('vite:preloadError', (evento) => {
  if (navigator.onLine === false) return;
  let ultima = 0;
  try {
    ultima = Number(window.sessionStorage.getItem(CLAVE_RECARGA)) || 0;
  } catch {
    // Sin sessionStorage no hay forma de evitar el bucle: no se recarga.
    return;
  }
  if (Date.now() - ultima < 10_000) return;
  try {
    window.sessionStorage.setItem(CLAVE_RECARGA, String(Date.now()));
  } catch {
    return;
  }
  evento.preventDefault();
  window.location.reload();
});

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);
root.render(
  <React.StrictMode>
    <BrowserRouter>
    <App />
    </BrowserRouter>
  </React.StrictMode>
);
