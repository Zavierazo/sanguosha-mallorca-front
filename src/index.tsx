import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import reportWebVitals from './reportWebVitals';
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
 * Ranking, la fecha de un Raw Data importado), pero sólo pasa al navegar a
 * una página que esta pestaña aún no había cargado.
 */
const CLAVE_RECARGA = 'recargaPorTrozo-v1';
window.addEventListener('vite:preloadError', (evento) => {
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

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();
