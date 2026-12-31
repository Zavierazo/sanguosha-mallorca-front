import React, { useEffect, useState } from "react";
import { nombreSistema, reglasDe } from "./sistemas";
import { tablaDeJugadores, type TablaJugadores } from "./tablaJugadores";
import "./PuntosModal.css";

/*
 * "📊 Puntos": la tabla del sistema de puntuación de la partida, sólo la de su
 * número de jugadores. Lo abren el botón de la Mesa (el sistema sale de su
 * torneo, ../Mesa/sistemaMesa.ts) y el enlace de las reglas de Ranking. La
 * tabla se recorta de la página de reglas de public/docs (./tablaJugadores.ts),
 * que sigue siendo la única copia escrita.
 *
 * Lleva su propio CSS (y no el de la Mesa) porque Ranking no carga Mesa.css.
 */

const TIMEOUT_MS = 10_000;

/** Las páginas ya descargadas, por href. Una descarga fallida no se queda. */
const paginas = new Map<string, Promise<string>>();

function descargarPagina(href: string): Promise<string> {
  const guardada = paginas.get(href);
  if (guardada) return guardada;
  const promesa = fetch(href, { signal: AbortSignal.timeout(TIMEOUT_MS) }).then((r) => {
    if (!r.ok) throw new Error(`No se ha podido descargar la página de puntos (${r.status}).`);
    return r.text();
  });
  paginas.set(href, promesa);
  promesa.catch(() => paginas.delete(href));
  return promesa;
}

function mensajeDeError(e: unknown): string {
  if (e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError")) {
    return `No ha respondido en ${TIMEOUT_MS / 1000} s.`;
  }
  // fetch sin red lanza TypeError ("Failed to fetch", "Load failed"...).
  if (e instanceof TypeError) return "No hay conexión: comprueba la red y vuelve a intentarlo.";
  return e instanceof Error ? e.message : String(e);
}

type Estado =
  | { tipo: "cargando" }
  | { tipo: "tabla"; sistema: string; tabla: TablaJugadores }
  | { tipo: "aviso"; sistema: string | null; texto: string }
  | { tipo: "error"; texto: string };

interface Props {
  numJugadores: number;
  /**
   * El `scoring_system` de la partida. Memorizado (useCallback): cada función
   * nueva vuelve a cargar.
   */
  obtenerSistema: () => Promise<string>;
  onCerrar: () => void;
}

export default function PuntosModal({ numJugadores, obtenerSistema, onCerrar }: Props) {
  const [estado, setEstado] = useState<Estado>({ tipo: "cargando" });
  const [intento, setIntento] = useState(0);

  // En captura y sin propagar, como el Deck: su Escape no debe cerrar nada más.
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onCerrar();
    };
    window.addEventListener("keydown", alTeclear, true);
    return () => window.removeEventListener("keydown", alTeclear, true);
  }, [onCerrar]);

  useEffect(() => {
    let vigente = true;
    setEstado({ tipo: "cargando" });
    (async () => {
      const sistema = await obtenerSistema();
      const reglas = reglasDe(sistema);
      if (!reglas) {
        return {
          tipo: "aviso",
          sistema,
          texto: `El sistema de puntuación ${sistema} no tiene tablas en la web.`,
        } as const;
      }
      const tabla = tablaDeJugadores(await descargarPagina(reglas.reglamento.href), numJugadores);
      if (!tabla) {
        return {
          tipo: "aviso",
          sistema,
          texto: `Las tablas de ${reglas.nombre} no tienen la mesa de ${numJugadores} jugadores.`,
        } as const;
      }
      return { tipo: "tabla", sistema, tabla } as const;
    })().then(
      (nuevo) => {
        if (vigente) setEstado(nuevo);
      },
      (e: unknown) => {
        if (vigente) setEstado({ tipo: "error", texto: mensajeDeError(e) });
      }
    );
    return () => {
      vigente = false;
    };
  }, [obtenerSistema, numJugadores, intento]);

  const sistema = estado.tipo === "tabla" || estado.tipo === "aviso" ? estado.sistema : null;

  return (
    <div className="puntos-fondo" onClick={onCerrar}>
      <section
        className="puntos-hoja"
        role="dialog"
        aria-modal="true"
        aria-labelledby="puntos-titulo"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="puntos-cabecera">
          <h2 id="puntos-titulo">📊 Puntos</h2>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" autoFocus>
            ✕
          </button>
        </header>
        <p className="puntos-subtitulo">
          {sistema ? `Sistema ${nombreSistema(sistema)} · ` : ""}
          {numJugadores} jugadores
        </p>

        {estado.tipo === "cargando" && <p className="puntos-estado">Cargando…</p>}
        {estado.tipo === "aviso" && <p className="puntos-estado">{estado.texto}</p>}
        {estado.tipo === "error" && (
          <div className="puntos-error" role="alert">
            <p>No se han podido cargar los puntos. {estado.texto}</p>
            <button type="button" onClick={() => setIntento((n) => n + 1)}>
              Reintentar
            </button>
          </div>
        )}
        {estado.tipo === "tabla" && (
          <div className="puntos-tabla-caja">
            <table className="puntos-tabla">
              <thead>
                <tr>
                  {estado.tabla.cabecera.map((texto, i) => (
                    <th key={i} scope="col">
                      {texto}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {estado.tabla.filas.map((fila, i) => (
                  <tr key={i}>
                    {fila.map((lineas, j) => {
                      const contenido = lineas.map((linea, k) => (
                        <span key={k} className="puntos-linea">
                          {linea}
                        </span>
                      ));
                      return j === 0 ? (
                        <th key={j} scope="row">
                          {contenido}
                        </th>
                      ) : (
                        <td key={j}>{contenido}</td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
