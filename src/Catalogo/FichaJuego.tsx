import React, { useEffect, useRef, useState } from "react";
import Dialog from "@mui/material/Dialog";
import useMediaQuery from "@mui/material/useMediaQuery";
import { datosDeFicha, rutaImagenJuego, trozosDeNotas, type Juego } from "./juegos";

interface Props {
  /** null = ventana cerrada. */
  juego: Juego | null;
  /** Los vecinos en la rejilla (null en los extremos). */
  anterior: Juego | null;
  siguiente: Juego | null;
  /** Pasar a otra ficha sin cerrar la ventana. */
  onIr: (id: string) => void;
  onCerrar: () => void;
}

const enlaceDe = (juego: Juego) =>
  `${window.location.origin}/juegos?juego=${encodeURIComponent(juego.id)}`;

/** Con el foco en un campo de texto, ← y → mueven el cursor, no la ficha. */
const escribiendo = (el: EventTarget | null) =>
  el instanceof HTMLElement &&
  (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

/**
 * La ficha de un juego en una ventana encima del catálogo. A pantalla
 * completa bajo 640 px (como el modal de la ronda); recuadro centrado encima.
 */
const FichaJuego = ({ juego, anterior, siguiente, onIr, onCerrar }: Props) => {
  const movil = useMediaQuery("(max-width: 639.98px)");
  // Lo último abierto: la ventana se cierra con una transición y, si el
  // contenido se vaciara en el acto, se vería saltar.
  const [ultimo, setUltimo] = useState<Juego | null>(juego);
  useEffect(() => {
    if (juego) setUltimo(juego);
  }, [juego]);
  const j = juego ?? ultimo;

  const [copia, setCopia] = useState<"" | "copiado" | "fallo">("");
  const temporizador = useRef<number | undefined>(undefined);
  useEffect(() => {
    setCopia("");
    return () => window.clearTimeout(temporizador.current);
  }, [juego?.id]);

  // Otra ficha empieza arriba, no a la altura de scroll de la anterior.
  const cuerpo = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (cuerpo.current) cuerpo.current.scrollTop = 0;
  }, [juego?.id]);

  const teclas = (e: React.KeyboardEvent) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (escribiendo(e.target)) return;
    const destino = e.key === "ArrowLeft" ? anterior : e.key === "ArrowRight" ? siguiente : null;
    if (!destino) return;
    e.preventDefault();
    onIr(destino.id);
  };

  const copiar = async () => {
    if (!j) return;
    window.clearTimeout(temporizador.current);
    try {
      await navigator.clipboard.writeText(enlaceDe(j));
      setCopia("copiado");
      temporizador.current = window.setTimeout(() => setCopia(""), 2000);
    } catch {
      setCopia("fallo");
    }
  };

  const boton =
    "inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-semibold shadow-sm transition-colors";

  // Fijas a media altura. Van dentro del Paper (pulsarlas no es "clic fuera")
  // pero con position: fixed salen de él: en el escritorio, junto al borde del
  // recuadro (900 px de `md`); con menos sitio, pegadas al borde de la pantalla.
  const flecha = (lado: "anterior" | "siguiente", destino: Juego | null) => (
    <button
      type="button"
      onClick={() => destino && onIr(destino.id)}
      disabled={!destino}
      aria-label={
        lado === "anterior"
          ? `Juego anterior${destino ? `: ${destino.nombre}` : ""}`
          : `Juego siguiente${destino ? `: ${destino.nombre}` : ""}`
      }
      title={destino?.nombre}
      style={
        lado === "anterior"
          ? { left: "max(0.25rem, calc(50vw - 450px - 3.5rem))" }
          : { right: "max(0.25rem, calc(50vw - 450px - 3.5rem))" }
      }
      className="fixed top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 pb-1 text-3xl leading-none text-slate-700 shadow-lg ring-1 ring-slate-300 transition-colors hover:bg-white hover:text-purple-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-purple-300 disabled:cursor-default disabled:text-slate-300 disabled:hover:bg-white/90 disabled:hover:text-slate-300"
    >
      <span aria-hidden="true">{lado === "anterior" ? "‹" : "›"}</span>
    </button>
  );

  return (
    <Dialog
      open={juego !== null}
      onClose={onCerrar}
      fullScreen={movil}
      maxWidth="md"
      fullWidth
      scroll="paper"
      aria-labelledby="ficha-juego-titulo"
      // MUI enfoca el Paper al abrir (para el lector de pantalla) y el
      // navegador le pintaba un contorno naranja; no es un control.
      slotProps={{ paper: { sx: { outline: "none" } } }}
      onKeyDown={teclas}
    >
      {/* Sin vecinos (el juego no está en la rejilla filtrada) no hay flechas. */}
      {juego && (anterior || siguiente) && (
        <>
          {flecha("anterior", anterior)}
          {flecha("siguiente", siguiente)}
        </>
      )}
      {j && (
        // min-h-0: sin él el contenido no encoge dentro del Paper (flex) y
        // la cabecera con ✕ se iría con el scroll.
        <div className="flex min-h-0 flex-col text-left">
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6">
            <div>
              <h2 id="ficha-juego-titulo" className="text-xl font-bold text-slate-900 sm:text-2xl">
                {j.nombre}
              </h2>
              {j.nombreChino && (
                // lang: fuente china en el navegador y pronunciación en el lector.
                <p lang="zh-CN" className="mt-0.5 text-base text-slate-500 sm:text-lg">
                  {j.nombreChino}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar"
              className="-mr-1 rounded-lg px-2 py-1 text-xl leading-none text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              ✕
            </button>
          </div>

          <div ref={cuerpo} className="overflow-y-auto px-4 py-4 sm:px-6">
            <div className="grid gap-6 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
              <div className="flex items-start justify-center rounded-lg bg-slate-100 p-2">
                <img
                  src={rutaImagenJuego(j)}
                  alt={j.nombre}
                  className="max-h-[60vh] w-full object-contain"
                />
              </div>

              <div className="space-y-5">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                  {/* Siempre las mismas casillas: cada dato en el mismo sitio en todas las fichas. */}
                  {datosDeFicha(j).map(({ etiqueta, valor }) => (
                    <div key={etiqueta}>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {etiqueta}
                      </dt>
                      <dd className="text-slate-800">
                        {valor ?? (
                          <>
                            <span aria-hidden="true" className="text-slate-400">
                              -----
                            </span>
                            <span className="sr-only">Sin datos</span>
                          </>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>

                {j.superado && (
                  <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
                    Superado: hay una versión mejor.
                  </p>
                )}

                {j.notas && (
                  <p className="whitespace-pre-line break-words text-slate-700">
                    {trozosDeNotas(j.notas).map((t, i) =>
                      t.tipo === "texto" ? (
                        <React.Fragment key={i}>{t.texto}</React.Fragment>
                      ) : (
                        <a
                          key={i}
                          href={t.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="break-all text-purple-700 underline hover:text-purple-900"
                        >
                          {t.url}
                        </a>
                      )
                    )}
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  {j.unboxing && (
                    <a
                      href={j.unboxing}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`${boton} bg-red-600 text-white hover:bg-red-700`}
                    >
                      ▶️ Ver unboxing
                    </a>
                  )}
                  {j.compra && (
                    <a
                      href={j.compra}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`${boton} bg-green-600 text-white hover:bg-green-700`}
                    >
                      🛒 Comprar
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={copiar}
                    className={`${boton} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}
                  >
                    {copia === "copiado" ? "✅ Copiado" : "🔗 Copiar enlace"}
                  </button>
                </div>
                {copia === "fallo" && (
                  <p className="text-sm text-slate-600">
                    No se pudo copiar. El enlace es:{" "}
                    <input
                      readOnly
                      value={enlaceDe(j)}
                      onFocus={(e) => e.currentTarget.select()}
                      aria-label="Enlace al juego"
                      className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-sm"
                    />
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </Dialog>
  );
};

export default FichaJuego;
