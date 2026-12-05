import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type { CSSProperties } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { Personaje, PersonajeFragmentoTexto } from "../data";
import {
  crearSearchFicha,
  FORMA_MESA_HORIZONTAL,
  FORMA_MESA_VERTICAL,
  leerExcelIdFicha,
  posicionAsiento,
  quitarExcelIdFicha,
  siguienteExcelIdFicha,
} from "./mesa";
import { crearEnlacesChinos } from "./enlacesChinos";
import { ILUSTRACION_STEALTH, nombreEnMesa } from "./ilustraciones";
import IlustracionPersonaje from "./IlustracionPersonaje";
import {
  asientosParaPintar,
  conYo,
  leerIdMesa,
  leerYoDeUrl,
  type MiAsiento,
} from "./estadoMesa";
import { useMesaCompartida } from "./useMesaCompartida";
import PanelMesaCompartida from "./PanelMesaCompartida";
import { IconoRol, type MiRolMesa } from "./RepartoAutomatico";
import { COLOR_DINASTIA } from "./dinastias";
import { contieneManoEmoji, trocearMano } from "./emojiTexto";
import IconoMano from "./IconoMano";
import { buscarFondo, escribirFondo, leerFondo, urlFondo } from "./fondos";
import "./Mesa.css";

type PanelFicha = "faq" | "lore" | "metadata" | "chino";

/** Tamaños en rem del texto de habilidades; el índice 1 (1.2rem) es el base. */
const PASOS_TAMANO = [1, 1.2, 1.4, 1.6, 1.8];
const INDICE_TAMANO_BASE = 1;
const CLAVE_TAMANO = "mesaFichaSkillsSize-v1";

function leerIndiceTamano(): number {
  try {
    const crudo = window.localStorage.getItem(CLAVE_TAMANO);
    if (crudo === null) return INDICE_TAMANO_BASE;
    const indice = Number(crudo);
    return Number.isInteger(indice) && indice >= 0 && indice < PASOS_TAMANO.length
      ? indice
      : INDICE_TAMANO_BASE;
  } catch {
    // Sin almacenamiento o sin permiso: tamaño base. La ficha sigue funcionando.
    return INDICE_TAMANO_BASE;
  }
}

function escribirIndiceTamano(indice: number): void {
  try {
    window.localStorage.setItem(CLAVE_TAMANO, String(indice));
  } catch {
    // Sin sitio o sin permiso: la preferencia dura lo que dure la pestaña.
  }
}

function estilosFragmento(
  fragmento: PersonajeFragmentoTexto,
  omitirTamano = false
): CSSProperties {
  const estilo: CSSProperties = {};
  if (fragmento.negrita) estilo.fontWeight = 700;
  if (fragmento.cursiva) estilo.fontStyle = "italic";
  if (fragmento.subrayado || fragmento.tachado) {
    estilo.textDecorationLine = [
      fragmento.subrayado ? "underline" : "",
      fragmento.tachado ? "line-through" : "",
    ]
      .filter(Boolean)
      .join(" ");
    if (fragmento.subrayado === "double") estilo.textDecorationStyle = "double";
    if (fragmento.subrayado === "dotted") estilo.textDecorationStyle = "dotted";
    if (fragmento.subrayado === "dashed") estilo.textDecorationStyle = "dashed";
    if (fragmento.subrayado === "wavy") estilo.textDecorationStyle = "wavy";
  }
  if (fragmento.color && /^#[\da-f]{6}$/i.test(fragmento.color)) {
    estilo.color = fragmento.color;
  }
  if (fragmento.familiaFuente) {
    const familia = fragmento.familiaFuente.replace(/[^a-z\d _-]/gi, "").trim();
    if (familia) estilo.fontFamily = `"${familia}", sans-serif`;
  }
  // En skills se omite el tamaño absoluto del Excel para que el zoom (la
  // variable --ficha-skills-size del párrafo) mande. El super/subíndice se
  // mantiene porque "smaller" es relativo al texto heredado.
  if (
    !omitirTamano &&
    fragmento.tamanoFuentePuntos &&
    Number.isFinite(fragmento.tamanoFuentePuntos)
  ) {
    estilo.fontSize = `${fragmento.tamanoFuentePuntos}pt`;
  }
  if (fragmento.alineacionVertical) {
    estilo.verticalAlign = fragmento.alineacionVertical === "superscript" ? "super" : "sub";
    estilo.fontSize = "smaller";
  }
  return estilo;
}

/** Sustituye cada 🖐 del texto por el icono SVG monocromo (ver emojiTexto.ts). */
function conManoSvg(texto: string): React.ReactNode {
  if (!contieneManoEmoji(texto)) return texto;
  return trocearMano(texto).map((trozo, i) =>
    trozo.mano ? <IconoMano key={i} /> : <React.Fragment key={i}>{trozo.texto}</React.Fragment>
  );
}

function renderTextoExcel(
  texto: string | null | undefined,
  fragmentos: PersonajeFragmentoTexto[] | null | undefined,
  omitirTamano = false
): React.ReactNode {
  if (fragmentos?.length) {
    return fragmentos.map((fragmento, indice) => (
      <span
        key={`${indice}-${fragmento.texto}`}
        style={estilosFragmento(fragmento, omitirTamano)}
      >
        {conManoSvg(fragmento.texto)}
      </span>
    ));
  }
  return texto ? conManoSvg(texto) : texto;
}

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

/** Misma consulta que usan las reglas `@media (orientation: landscape)` de Mesa.css. */
const CONSULTA_HORIZONTAL = "(orientation: landscape)";

function suscribirOrientacion(avisar: () => void): () => void {
  const consulta = window.matchMedia(CONSULTA_HORIZONTAL);
  consulta.addEventListener("change", avisar);
  return () => consulta.removeEventListener("change", avisar);
}

/** ¿Está el móvil en horizontal? Se actualiza al girarlo. */
function useHorizontal(): boolean {
  return useSyncExternalStore(
    suscribirOrientacion,
    () => window.matchMedia(CONSULTA_HORIZONTAL).matches,
    () => false
  );
}

export default function MesaPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const horizontal = useHorizontal();
  /*
   * `/mesa` sólo funciona con `?m=<uuid>`: la Mesa compartida, guardada en la
   * BD y al día en vivo (estadoMesa.ts, BD/migration/pg/27), que se crea en el
   * paso 3 de Ranking. Además puede llevar `?ficha=<excelId>`, la ficha
   * abierta, para que atrás/adelante del navegador funcionen.
   */
  const idMesa = leerIdMesa(location.search);
  const compartida = useMesaCompartida(idMesa);
  const asientos = useMemo(
    () => (compartida.mesa ? asientosParaPintar(compartida.mesa) : null),
    [compartida.mesa]
  );
  const totalJugadores = asientos?.length ?? 0;
  const excelIdSeleccionado = leerExcelIdFicha(location.search);
  /*
   * Si la ficha se abrió desde la propia mesa o desde /estadisticas/personajes,
   * volver es ir atrás en el historial (la página de origen conserva su
   * estado). Sin ese estado (enlace pegado), volver va a la mesa o a Ranking.
   */
  const estadoNavegacion =
    typeof location.state === "object" && location.state !== null
      ? (location.state as Record<string, unknown>)
      : null;
  const desdeMesa =
    estadoNavegacion?.desdeMesa === true ||
    estadoNavegacion?.desdeEstadisticas === true;
  const [personajes, setPersonajes] = useState<Personaje[] | null>(null);
  const [errorCarga, setErrorCarga] = useState("");
  const [panelFicha, setPanelFicha] = useState<PanelFicha | null>(null);
  const [menuInformacionVisible, setMenuInformacionVisible] = useState(false);
  const [jugadorPerspectiva, setJugadorPerspectiva] = useState<string | null>(null);
  const [selectorPerspectivaAbierto, setSelectorPerspectivaAbierto] = useState(false);
  const [indiceTamano, setIndiceTamano] = useState(leerIndiceTamano);
  const [ilustracionAmpliada, setIlustracionAmpliada] = useState(false);
  const [fondoId, setFondoId] = useState(leerFondo);
  // Mesa automática: mi rol, que conoce PanelMesaCompartida, para pintarlo en
  // mi asiento. Se conserva mientras la ficha desmonta el panel: al volver, el
  // panel lo relee y lo vuelve a fijar.
  const [miRol, setMiRol] = useState<MiRolMesa | null>(null);
  const cambiarFondo = useCallback((id: string | null) => {
    setFondoId(id);
    escribirFondo(id);
  }, []);
  /*
   * La identidad del jugador viaja también en la URL (`yo`, ver estadoMesa.ts)
   * para que "Abrir en el navegador" desde Telegram la conserve. Se reescribe
   * con `replace` y conservando el estado de navegación: no es una página
   * nueva en el historial.
   */
  const yoUrl = leerYoDeUrl(location.search);
  const modoMesa = compartida.mesa?.modo ?? null;
  const cambiarYo = useCallback(
    (mio: MiAsiento | null) => {
      if (modoMesa === null) return;
      const search = conYo(location.search, mio, modoMesa);
      if (search === location.search) return;
      navigate(
        { pathname: location.pathname, search },
        { replace: true, state: location.state }
      );
    },
    [location.pathname, location.search, location.state, modoMesa, navigate]
  );

  useEffect(() => {
    let activa = true;
    import("../data/personajes")
      .then(({ cargarPersonajes }) => cargarPersonajes())
      .then((catalogo) => {
        if (activa) setPersonajes(catalogo);
      })
      .catch((error: unknown) => {
        if (activa) {
          setErrorCarga(
            error instanceof Error
              ? error.message
              : "No se pudo cargar el catálogo de personajes."
          );
        }
      });
    return () => {
      activa = false;
    };
  }, []);

  const personajesPorExcelId = useMemo(
    () => new Map(personajes?.map((personaje) => [personaje.excelId, personaje]) ?? []),
    [personajes]
  );
  const ficha = excelIdSeleccionado === null
    ? undefined
    : personajesPorExcelId.get(excelIdSeleccionado);
  const indicePerspectiva = jugadorPerspectiva === null
    ? null
    : asientos?.findIndex(
        ({ jugadorId }) => jugadorId === jugadorPerspectiva
      ) ?? -1;
  const excelIdSiguiente = useMemo(
    () =>
      asientos && excelIdSeleccionado !== null
        ? siguienteExcelIdFicha(asientos, excelIdSeleccionado)
        : null,
    [asientos, excelIdSeleccionado]
  );

  // Grupos flotantes sobre la ficha; se ocultan con un panel abierto para no
  // taparlo. Los botones de tamaño salen siempre que hay ficha; "Siguiente"
  // sólo si queda otro personaje.
  const mostrarFlotantes = Boolean(ficha) && panelFicha === null;
  const mostrarSiguiente = mostrarFlotantes && excelIdSiguiente !== null;

  const irAlSiguientePersonaje = useCallback(() => {
    if (excelIdSiguiente === null) return;
    navigate(
      {
        pathname: location.pathname,
        search: crearSearchFicha(location.search, excelIdSiguiente),
      },
      { replace: true, state: { desdeMesa: true } }
    );
  }, [excelIdSiguiente, location.pathname, location.search, navigate]);

  const volverAMesa = useCallback(() => {
    setPanelFicha(null);
    if (desdeMesa) {
      navigate(-1);
      return;
    }
    if (!asientos) {
      navigate("/ranking", { replace: true });
      return;
    }
    navigate(
      {
        pathname: location.pathname,
        search: quitarExcelIdFicha(location.search),
      },
      { replace: true, state: null }
    );
  }, [
    asientos,
    desdeMesa,
    location.pathname,
    location.search,
    navigate,
  ]);

  useEffect(() => {
    if (excelIdSeleccionado === null) return;
    const cerrarConEscape = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape") return;
      // Se cierra de dentro afuera: imagen ampliada, panel y, por último, la ficha.
      if (ilustracionAmpliada) {
        setIlustracionAmpliada(false);
      } else if (panelFicha !== null) {
        setPanelFicha(null);
      } else {
        volverAMesa();
      }
    };
    window.addEventListener("keydown", cerrarConEscape);
    return () => window.removeEventListener("keydown", cerrarConEscape);
  }, [excelIdSeleccionado, ilustracionAmpliada, panelFicha, volverAMesa]);

  useEffect(() => {
    setPanelFicha(null);
    setMenuInformacionVisible(false);
    setIlustracionAmpliada(false);
  }, [excelIdSeleccionado]);

  useEffect(() => {
    escribirIndiceTamano(indiceTamano);
  }, [indiceTamano]);

  useEffect(() => {
    if (!selectorPerspectivaAbierto) return;
    const cerrarConEscape = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setSelectorPerspectivaAbierto(false);
    };
    window.addEventListener("keydown", cerrarConEscape);
    return () => window.removeEventListener("keydown", cerrarConEscape);
  }, [selectorPerspectivaAbierto]);

  if (!idMesa && excelIdSeleccionado === null) {
    return (
      <main className="mesa-page">
        <section className="mesa-message" role="alert">
          <h1>Este enlace no es de una mesa</h1>
          <p>
            El enlace de cada mesa se genera en Ranking (paso 3, «Mesa de la
            ronda»). Pide al host el de la ronda actual.
          </p>
        </section>
      </main>
    );
  }

  if (idMesa && !compartida.mesa && excelIdSeleccionado === null) {
    return (
      <main className="mesa-page">
        <section
          className="mesa-message"
          role={compartida.cargando ? "status" : "alert"}
        >
          {compartida.cargando ? (
            <h1>Cargando la mesa…</h1>
          ) : compartida.error ? (
            <>
              <h1>No se ha podido cargar la mesa</h1>
              <p>{compartida.error}</p>
              <button type="button" onClick={() => void compartida.recargar()}>
                Reintentar
              </button>
            </>
          ) : (
            <>
              <h1>Esta mesa no existe o ha caducado</h1>
              <p>Las mesas duran 14 días. Pide al host el enlace de la ronda actual.</p>
            </>
          )}
        </section>
      </main>
    );
  }

  // El fondo elegido sólo se pinta en la vista de la mesa, no en la ficha.
  const fondo = excelIdSeleccionado === null ? buscarFondo(fondoId) : null;

  return (
    <main
      className={`mesa-page${fondo ? " mesa-page--con-fondo" : ""}`}
      style={fondo ? { backgroundImage: `url("${urlFondo(fondo)}")` } : undefined}
    >
      {errorCarga && (
        <p className="mesa-error" role="alert">
          No se pudo cargar el catálogo de personajes: {errorCarga}
        </p>
      )}
      {excelIdSeleccionado === null && compartida.mesa && (
        <PanelMesaCompartida
          mesa={compartida.mesa}
          personajes={personajes}
          enVivo={compartida.enVivo}
          recargar={compartida.recargar}
          fondo={fondoId}
          onCambiarFondo={cambiarFondo}
          onMiRol={setMiRol}
          errorLectura={compartida.error}
          yoUrl={yoUrl}
          onCambiarYo={cambiarYo}
          abrirFicha={(excelId) =>
            navigate(
              {
                pathname: location.pathname,
                search: crearSearchFicha(location.search, excelId),
              },
              { state: { desdeMesa: true } }
            )
          }
        />
      )}
      {excelIdSeleccionado === null ? (
        <section className="mesa-board" aria-label="Jugadores sentados alrededor de la mesa">
          {!fondo && <div className="mesa-superficie" aria-hidden="true" />}
          <div className="mesa-selector-perspectiva">
            <button
              type="button"
              className="mesa-selector-perspectiva-boton"
              aria-label="Elegir perspectiva de la mesa"
              aria-expanded={selectorPerspectivaAbierto}
              aria-controls="mesa-selector-jugadores"
              onClick={() => setSelectorPerspectivaAbierto((abierto) => !abierto)}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                width="24"
                height="24"
                fill="none"
              >
                <path
                  d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
                <circle cx="12" cy="12" r="2.8" stroke="currentColor" strokeWidth="1.8" />
              </svg>
            </button>
            {selectorPerspectivaAbierto && (
              <div
                id="mesa-selector-jugadores"
                className="mesa-selector-perspectiva-menu"
                role="group"
                aria-label="Elegir jugador para orientar la mesa"
              >
                {asientos?.map((asiento) => (
                  <button
                    type="button"
                    className="mesa-selector-jugador"
                    key={asiento.jugadorId}
                    aria-pressed={jugadorPerspectiva === asiento.jugadorId}
                    onClick={() => {
                      setJugadorPerspectiva(asiento.jugadorId);
                      setSelectorPerspectivaAbierto(false);
                    }}
                  >
                    {asiento.jugadorId}
                  </button>
                ))}
              </div>
            )}
          </div>
          {asientos?.map((asiento, indice) => {
            const anchoAsiento = Math.min(
              34,
              20 + (10 - totalJugadores) * 2.5
            );
            const { x, y } = posicionAsiento(
              indice,
              totalJugadores,
              indicePerspectiva === null || indicePerspectiva < 0
                ? null
                : indicePerspectiva,
              horizontal ? FORMA_MESA_HORIZONTAL : FORMA_MESA_VERTICAL
            );
            const personaje = asiento.excelIdPersonaje
              ? personajesPorExcelId.get(asiento.excelIdPersonaje)
              : undefined;
            // "listo": ya ha elegido, aún no se enseña. "stealth":
            // hidden_image.jpg hasta que su dueño lo revela.
            const stealth = asiento.estado === "stealth";
            const listo = asiento.estado === "listo";
            const tituloPersonaje = stealth
              ? "Stealth"
              : asiento.excelIdPersonaje
                ? personajes === null
                  ? "Cargando…"
                  : personaje
                    ? nombreEnMesa(personaje)
                    : `Personaje ${asiento.excelIdPersonaje} no encontrado`
                : listo
                  ? "elegido"
                  : "pendiente";
            const pendiente = asiento.excelIdPersonaje === null && !stealth;
            const colorDinastia = asiento.dinastia
              ? COLOR_DINASTIA[asiento.dinastia]
              : undefined;
            const etiquetaEstado = stealth
              ? "Personaje con stealth, oculto"
              : listo
                ? "Personaje elegido, aún sin revelar"
                : pendiente
                  ? "Personaje pendiente"
                  : tituloPersonaje;

            const rolAqui = miRol?.posicion === asiento.posicion ? miRol : null;

            // El hueco coloca el asiento; dentro van el botón (la carta) y, en
            // mi asiento de una mesa automática, el icono del rol, que no puede
            // ir dentro del botón porque también se toca.
            return (
              <div
                className="mesa-asiento-hueco"
                key={`${asiento.jugadorId}-${indice}`}
                style={{
                  left: `${x}%`,
                  top: `${y}%`,
                  // El % del translate se mide sobre el propio asiento: ver posicionAsiento.
                  transform: `translate(-${x}%, -${y}%)`,
                  width: `${anchoAsiento}%`,
                }}
              >
              <button
                type="button"
                className={`mesa-asiento${colorDinastia ? " mesa-asiento--dinastia" : ""}${
                  totalJugadores >= 9 ? " mesa-asiento--compacto" : ""
                }`}
                style={colorDinastia ? { borderColor: colorDinastia } : undefined}
                aria-label={`${etiquetaEstado}${
                  asiento.dinastia ? `, dinastía ${asiento.dinastia}` : ""
                }, ${asiento.esRey ? "rey " : ""}${asiento.jugadorId}`}
                disabled={asiento.excelIdPersonaje === null}
                onClick={() => {
                  if (asiento.excelIdPersonaje !== null) {
                    navigate(
                      {
                        pathname: location.pathname,
                        search: crearSearchFicha(location.search, asiento.excelIdPersonaje),
                      },
                      { state: { desdeMesa: true } }
                    );
                    setPanelFicha(null);
                  }
                }}
              >
                <span className="mesa-numero">{indice + 1}</span>
                <span
                  className={`mesa-ilustracion${
                    pendiente ? " mesa-ilustracion--pendiente" : ""
                  }`}
                  aria-hidden="true"
                >
                  {/* Mientras carga el catálogo no se pide nada: si no, se
                      bajaría la silueta para cambiarla enseguida. */}
                  {(personajes !== null || pendiente || stealth) && (
                    <IlustracionPersonaje
                      imagen={stealth ? ILUSTRACION_STEALTH : personaje?.imagen}
                      alt=""
                    />
                  )}
                </span>
                <strong
                  className={`mesa-personaje ${personaje || stealth ? "" : "mesa-pendiente"}`}
                  title={tituloPersonaje}
                >
                  {tituloPersonaje}
                </strong>
                <span className="mesa-jugador">
                  {asiento.esRey && <span aria-hidden="true">👑 </span>}
                  {asiento.jugadorId}
                </span>
              </button>
              {rolAqui && compartida.mesa && (
                <IconoRol
                  rol={rolAqui.rol}
                  rolOculto={rolAqui.rolOculto}
                  fase={compartida.mesa.fase}
                />
              )}
              </div>
            );
          })}
        </section>
      ) : (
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

            {personajes === null ? (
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
                              ficha.servidor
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
            {mostrarSiguiente && (
              <button
                type="button"
                className="ficha-boton-siguiente"
                aria-label="Siguiente personaje"
                onClick={irAlSiguientePersonaje}
              >
                Siguiente
                <span aria-hidden="true"> →</span>
              </button>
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
      )}
    </main>
  );
}
