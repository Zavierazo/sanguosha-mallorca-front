import React from "react";
import type { CSSProperties, Dispatch, SetStateAction } from "react";
import type { Personaje } from "../data";
import { crearEnlacesChinos } from "./enlacesChinos";
import { nombreEnMesa } from "./ilustraciones";
import IlustracionPersonaje from "./IlustracionPersonaje";
import { renderTextoExcel } from "./textoExcel";
import { PASOS_TAMANO } from "./tamanoFicha";

/** Los paneles de "Ver más". */
export type PanelFicha = "faq" | "lore" | "metadata" | "chino";

/** Lupa con un signo dentro (− para reducir, + para aumentar). */
function IconoLupa({ signo }: { signo: "mas" | "menos" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none">
      <circle cx="10" cy="10" r="6.5" stroke="currentColor" strokeWidth="1.8" />
      <line
        x1="14.8"
        y1="14.8"
        x2="20.5"
        y2="20.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <line
        x1="7"
        y1="10"
        x2="13"
        y2="10"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      {signo === "mas" && (
        <line
          x1="10"
          y1="7"
          x2="10"
          y2="13"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

interface FichaPersonajeProps {
  /** La carta de `?ficha=`, o undefined si no está en el catálogo. */
  ficha: Personaje | undefined;
  /** El catálogo aún no ha llegado. */
  cargando: boolean;
  /*
   * El estado de la ficha vive en MesaPage, que es quien lo reinicia al cambiar
   * de carta y quien cierra con Escape de dentro afuera (imagen, panel, ficha).
   */
  panelFicha: PanelFicha | null;
  setPanelFicha: (panel: PanelFicha | null) => void;
  menuInformacionVisible: boolean;
  setMenuInformacionVisible: Dispatch<SetStateAction<boolean>>;
  ilustracionAmpliada: boolean;
  setIlustracionAmpliada: (ampliada: boolean) => void;
  /** Índice en PASOS_TAMANO del texto de habilidades. */
  indiceTamano: number;
  setIndiceTamano: Dispatch<SetStateAction<number>>;
  /** Queda otro asiento (o carta del carrusel) con carta visible. */
  haySiguiente: boolean;
  onSiguiente: () => void;
  /** Lo mismo hacia atrás: sale cuando sale "Siguiente" (los dos dan la vuelta). */
  hayAnterior: boolean;
  onAnterior: () => void;
  /** "Mesa" o "Volver", según adónde lleve `onVolver`. */
  textoVolver: string;
  /**
   * Cierra la ficha como Escape. No toca la pantalla completa: el gesto de
   * atrás del navegador sí la quita (en Android lo gasta en salir de ella),
   * y este botón es la forma de volver sin perderla.
   */
  onVolver: () => void;
}

/**
 * La ficha de un personaje: ilustración (ampliable), nombre y atributos,
 * habilidades con su texto enriquecido, los paneles FAQ, LORE, Metadata y
 * Chino, "Siguiente" y la lupa del tamaño del texto. Sin estado propio.
 */
export default function FichaPersonaje({
  ficha,
  cargando,
  panelFicha,
  setPanelFicha,
  menuInformacionVisible,
  setMenuInformacionVisible,
  ilustracionAmpliada,
  setIlustracionAmpliada,
  indiceTamano,
  setIndiceTamano,
  haySiguiente,
  onSiguiente,
  hayAnterior,
  onAnterior,
  textoVolver,
  onVolver,
}: FichaPersonajeProps) {
  // Grupos flotantes sobre la ficha; se ocultan con un panel abierto para no
  // taparlo. Volver sale siempre (también si la carta no está en el
  // catálogo: si no, esa pantalla no tendría salida); la lupa, con ficha; las
  // flechas, si queda otro personaje.
  const mostrarFlotantes = Boolean(ficha) && panelFicha === null;
  const mostrarVolver = panelFicha === null;

  return (
    <section
      aria-labelledby="ficha-titulo"
    >
      <div
        className="ficha-contenedor"
        style={
          {
            "--ficha-skills-size": `${PASOS_TAMANO[indiceTamano]}rem`,
          } as CSSProperties
        }
      >
        {ficha && (
          <button
            type="button"
            className="ficha-ilustracion"
            aria-label={`Ver la ilustración completa de ${nombreEnMesa(ficha)}`}
            onClick={() => setIlustracionAmpliada(true)}
          >
            <IlustracionPersonaje
              key={ficha.excelId}
              imagen={ficha.imagen}
              alt=""
              loading="eager"
            />
          </button>
        )}
        {ficha && ilustracionAmpliada && (
          // Un toque en cualquier sitio, la ✕ o Escape la cierran. Si la
          // imagen propia falla, IlustracionPersonaje cae a la silueta.
          <div
            className="ficha-ilustracion-completa"
            role="dialog"
            aria-modal="true"
            aria-label={`Ilustración de ${nombreEnMesa(ficha)}`}
            onClick={() => setIlustracionAmpliada(false)}
          >
            <IlustracionPersonaje
              key={ficha.excelId}
              imagen={ficha.imagen}
              alt={`Ilustración de ${nombreEnMesa(ficha)}`}
              loading="eager"
            />
            <button
              type="button"
              className="ficha-ilustracion-cerrar"
              aria-label="Cerrar la ilustración"
              autoFocus
              onClick={() => setIlustracionAmpliada(false)}
            >
              ✕
            </button>
          </div>
        )}
        <div className="ficha-principal">
        <header className="ficha-cabecera">
          <div className="ficha-titulo-y-atributos">
            <h1 id="ficha-titulo">
              {ficha ? nombreEnMesa(ficha) : "Ficha de personaje"}
              {ficha && (ficha.hp || ficha.shield || ficha.charges) && (
                <span className="ficha-atributos" aria-label="Atributos del personaje">
                  {(ficha.hp || ficha.shield) && (
                    <span>
                      (
                      {ficha.hp && `${ficha.hp} HP`}
                      {ficha.hp && ficha.shield && " "}
                      {ficha.shield && (
                        <span aria-label={`Escudo ${ficha.shield}`}>
                          {ficha.shield}🛡️
                        </span>
                      )}
                      )
                    </span>
                  )}
                  {ficha.charges && <span>({ficha.charges} charges)</span>}
                </span>
              )}
            </h1>
            {ficha?.shortLore?.trim() && (
              <p className="ficha-shortlore">{ficha.shortLore}</p>
            )}
          </div>
          {ficha && (
            <div className="ficha-acciones">
              <button
                type="button"
                className="ficha-info-toggle"
                aria-expanded={menuInformacionVisible}
                aria-controls="ficha-navegacion"
                onClick={() =>
                  setMenuInformacionVisible((visible) => !visible)
                }
              >
                {menuInformacionVisible ? "Ver menos" : "Ver más"}
              </button>
            </div>
          )}
        </header>

        {cargando ? (
          <p className="ficha-estado" role="status">Cargando personaje…</p>
        ) : !ficha ? (
          <p className="ficha-estado" role="alert">
            No se ha podido encontrar la ficha de este personaje.
          </p>
        ) : (
          <>
            <div className="ficha-cuerpo">
              <div
                className={`ficha-contenido${
                  mostrarFlotantes ? " ficha-contenido--con-siguiente" : ""
                }`}
              >
                <section className="ficha-seccion">
                  <p className="ficha-skills">
                    {renderTextoExcel(
                      ficha.skills,
                      ficha.skillsRichText,
                      true
                    ) || "Sin información disponible."}
                  </p>
                  {ficha.additionalSkills?.trim() && (
                    <p className="ficha-skills">
                      {renderTextoExcel(
                        ficha.additionalSkills,
                        ficha.additionalSkillsRichText,
                        true
                      )}
                    </p>
                  )}
                </section>
              </div>

              <nav
                id="ficha-navegacion"
                className="ficha-navegacion"
                aria-label="Información adicional"
                hidden={!menuInformacionVisible}
              >
                <button
                  type="button"
                  className="ficha-boton-con-aviso"
                  aria-label={
                    ficha.faq?.trim()
                      ? "FAQ (este personaje tiene FAQ propio)"
                      : "FAQ"
                  }
                  onClick={() => setPanelFicha("faq")}
                >
                  FAQ
                  {ficha.faq?.trim() && (
                    <span className="ficha-aviso-punto" aria-hidden="true" />
                  )}
                </button>
                {ficha.lore?.trim() && (
                  <button type="button" onClick={() => setPanelFicha("lore")}>LORE</button>
                )}
                <button type="button" onClick={() => setPanelFicha("metadata")}>Metadata</button>
                {ficha.nombreDorso?.trim() && (
                  <button type="button" onClick={() => setPanelFicha("chino")}>Chino</button>
                )}
              </nav>
            </div>

            {panelFicha !== null && (
              <aside className="ficha-panel" aria-label={`Panel ${panelFicha}`}>
                <header className="ficha-panel-cabecera">
                  <button type="button" onClick={() => setPanelFicha(null)}>
                    ← <span>Volver a la ficha</span>
                  </button>
                </header>
                <div className="ficha-panel-contenido">
                  {panelFicha === "faq" && (
                    <>
                      <h2>FAQ</h2>
                      <p className="ficha-faq-texto">
                        {ficha.faq?.trim()
                          ? renderTextoExcel(ficha.faq, ficha.faqRichText)
                          : "Este personaje no tiene FAQ propio."}
                      </p>
                      <p>
                        <a
                          className="ficha-faq-general"
                          href="/docs/faq.pdf"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          FAQ general
                        </a> 📖
                      </p>
                    </>
                  )}
                  {panelFicha === "lore" && (
                    <>
                      <h2>LORE</h2>
                      <p className="ficha-lore-texto">
                        {renderTextoExcel(ficha.lore, ficha.loreRichText) ||
                          "Sin información disponible."}
                      </p>
                    </>
                  )}
                  {panelFicha === "metadata" && (
                    <>
                      <h2>Metadata</h2>
                      <dl className="ficha-metadata">
                        <dt>Nombre</dt>
                        <dd>{ficha.nombreDorso?.trim() || "—"}</dd>
                        <dt>Code</dt>
                        <dd>{ficha.codigo?.trim() || "—"}</dd>
                        <dt>Servidor</dt>
                        <dd>{ficha.servidor || "—"}</dd>
                        <dt>Expansión</dt>
                        <dd>{ficha.expansion || "—"}</dd>
                        <dt>Versión</dt>
                        <dd>{ficha.version || "—"}</dd>
                        <dt>wgt</dt>
                        <dd>{ficha.nivel ?? "—"}</dd>
                        <dt>Alternativas</dt>
                        <dd>{ficha.alternativeVersions || "—"}</dd>
                      </dl>
                    </>
                  )}
                  {panelFicha === "chino" && (
                    <>
                      <h2>Chino</h2>
                      <ul className="ficha-enlaces-chinos">
                        {crearEnlacesChinos(
                          ficha.nombreDorso,
                          ficha.servidor,
                          ficha.prefijoZh
                        ).map((enlace) => (
                          <li key={enlace.texto}>
                            <a
                              href={enlace.url}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {enlace.texto}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              </aside>
            )}
          </>
        )}
        {mostrarVolver && (
          <div className="ficha-navegacion-inferior">
            <button type="button" className="ficha-boton-volver" onClick={onVolver}>
              {textoVolver}
            </button>
            {mostrarFlotantes && hayAnterior && (
              <button
                type="button"
                className="ficha-boton-flecha"
                aria-label="Personaje anterior"
                onClick={onAnterior}
              >
                <span aria-hidden="true">←</span>
              </button>
            )}
            {mostrarFlotantes && haySiguiente && (
              <button
                type="button"
                className="ficha-boton-flecha ficha-boton-siguiente"
                aria-label="Siguiente personaje"
                onClick={onSiguiente}
              >
                <span aria-hidden="true">→</span>
              </button>
            )}
          </div>
        )}
        {mostrarFlotantes && (
          <div
            className="ficha-tamano"
            role="group"
            aria-label="Tamaño del texto de habilidades"
          >
            <button
              type="button"
              aria-label="Reducir tamaño del texto"
              disabled={indiceTamano === 0}
              onClick={() =>
                setIndiceTamano((indice) => Math.max(0, indice - 1))
              }
            >
              <IconoLupa signo="menos" />
            </button>
            <button
              type="button"
              aria-label="Aumentar tamaño del texto"
              disabled={indiceTamano === PASOS_TAMANO.length - 1}
              onClick={() =>
                setIndiceTamano((indice) =>
                  Math.min(PASOS_TAMANO.length - 1, indice + 1)
                )
              }
            >
              <IconoLupa signo="mas" />
            </button>
          </div>
        )}
        </div>
      </div>
    </section>
  );
}
