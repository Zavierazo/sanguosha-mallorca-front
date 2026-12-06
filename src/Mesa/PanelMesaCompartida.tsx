import React, { useEffect, useMemo, useRef, useState } from "react";
import type { Personaje } from "../data";
import { SelectorPersonaje } from "../Ranking/SelectorPersonaje";
import type { PersonajeCatalogo } from "../Ranking/personajes";
import {
  elegirDeMano,
  elegirDinastia,
  elegirPersonaje,
  leerMiReparto,
  liberarAsiento,
  reclamarAsiento,
  reclamarAsientoReparto,
  revelarPersonaje,
} from "../supabase/mesaCompartida";
import { COLOR_DINASTIA, dinastiasLE, esDinastiaLE, type DinastiaLE } from "./dinastias";
import {
  asientoAdoptable,
  asientosLibres,
  controlesJugador,
  guardarMiAsiento,
  IMAGEN_ROL,
  NOMBRE_ROL,
  leerMiAsiento,
  puedeElegirDeMano,
  type AsientoCompartido,
  type MesaCompartida,
  type MiAsiento,
  type MiReparto,
  type YoUrl,
} from "./estadoMesa";
import { nombreEnMesa } from "./ilustraciones";
import { FONDOS, urlFondo } from "./fondos";
import MazoModal from "./MazoModal";
import { CarruselMano, urlPublica, type CartaMano, type MiRolMesa } from "./RepartoAutomatico";

type Vista = "identificar" | "mio" | "gestionar" | null;

interface Props {
  mesa: MesaCompartida;
  personajes: Personaje[] | null;
  enVivo: boolean;
  recargar: () => Promise<void>;
  /** Id del fondo de este dispositivo (fondos.ts); null = sin fondo. */
  fondo: string | null;
  onCambiarFondo: (id: string | null) => void;
  /** Abre la ficha de una carta (la propia, aunque los demás no la vean). */
  abrirFicha: (excelId: number) => void;
  /**
   * Mesa automática: mi asiento y mi rol, para que MesaPage pinte el icono en
   * mi asiento del círculo. null si no soy nadie o la mesa no es automática.
   */
  onMiRol: (miRol: MiRolMesa | null) => void;
  /** El fallo de la última relectura, con la mesa ya cargada (null si fue bien). */
  errorLectura: string | null;
  /** La identidad que trae la URL (`yo`), para recuperarla en otro navegador. */
  yoUrl: YoUrl | null;
  /** Pone en la URL la identidad de este dispositivo (o la quita, con null). */
  onCambiarYo: (mio: MiAsiento | null) => void;
}

const mensajeError = (e: unknown) => (e instanceof Error ? e.message : String(e));

/*
 * MesaPage desmonta este panel mientras hay una ficha abierta. Para que al
 * volver atrás siga abierta la misma hoja (y el carrusel en la misma carta),
 * se apunta en sessionStorage justo antes de abrir la ficha.
 */
const CLAVE_PANEL = "mesaPanel-v1";
interface EstadoPanel {
  mesaId: string;
  vista: Vista;
  carta: number | null;
}

function leerEstadoPanel(mesaId: string): EstadoPanel | null {
  try {
    const e = JSON.parse(window.sessionStorage.getItem(CLAVE_PANEL) ?? "null") as EstadoPanel | null;
    return e && e.mesaId === mesaId ? e : null;
  } catch {
    return null;
  }
}

function guardarEstadoPanel(estado: EstadoPanel): void {
  try {
    window.sessionStorage.setItem(CLAVE_PANEL, JSON.stringify(estado));
  } catch {
    // Sin almacenamiento: al volver de la ficha la hoja sale cerrada.
  }
}

/** La carta del catálogo con lo que la mesa necesita saber de ella. */
function cartaDe(personajes: Personaje[] | null, excelId: number | null) {
  if (excelId === null) return null;
  const p = personajes?.find((x) => x.excelId === excelId);
  return p ? { personaje: p, esStealth: p.esStealth === true, esLe: esDinastiaLE(p.dinastia) } : null;
}

/** Botones de dinastía para un LE (los de JIN, sólo a nivel 9 o más). */
function SelectorDinastia({
  nivel,
  valor,
  onElegir,
  deshabilitado,
}: {
  nivel: number;
  valor: DinastiaLE | null;
  onElegir: (d: DinastiaLE) => void;
  deshabilitado: boolean;
}) {
  return (
    <fieldset className="mesa-panel-dinastias">
      <legend>Dinastía (personaje LE)</legend>
      <div>
        {dinastiasLE(nivel).map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={valor === d}
            disabled={deshabilitado}
            style={{ borderColor: COLOR_DINASTIA[d] }}
            onClick={() => onElegir(d)}
          >
            <span aria-hidden="true" style={{ background: COLOR_DINASTIA[d] }} />
            {d}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** El fondo de la mesa en este dispositivo. Se aplica al pulsar, con la hoja abierta. */
function SelectorFondo({
  valor,
  onElegir,
}: {
  valor: string | null;
  onElegir: (id: string | null) => void;
}) {
  return (
    <fieldset className="mesa-fondos">
      <legend>Fondo de la mesa (sólo en este dispositivo)</legend>
      <div>
        <button type="button" aria-pressed={valor === null} onClick={() => onElegir(null)}>
          <span className="mesa-fondos-muestra mesa-fondos-muestra--vacia" aria-hidden="true" />
          Sin fondo
        </button>
        {FONDOS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={valor === f.id}
            onClick={() => onElegir(f.id)}
          >
            <img className="mesa-fondos-muestra" src={urlFondo(f)} alt="" loading="lazy" />
            {f.id}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Los controles de la Mesa compartida: quién soy, mi personaje (con dinastía
 * si es LE y "Revelar" si es stealth) y "Gestionar mesa", abierto a cualquiera
 * (confianza total) para asignar o corregir el personaje de otro.
 *
 * La mesa enmascarada no devuelve la carta propia hasta la revelación, así que
 * la que se ve aquí sale de lo que recuerda este dispositivo (estadoMesa.ts,
 * `mesaIdentidad-v1`).
 */
export default function PanelMesaCompartida({
  mesa,
  personajes,
  enVivo,
  recargar,
  fondo,
  onCambiarFondo,
  abrirFicha,
  onMiRol,
  errorLectura,
  yoUrl,
  onCambiarYo,
}: Props) {
  const automatica = mesa.modo === "automatico";
  const [mio, setMio] = useState<MiAsiento | null>(() => leerMiAsiento(mesa.id));
  /*
   * Otro navegador (p. ej. tras "Abrir en el navegador" desde Telegram): este
   * dispositivo no sabe quién soy, pero la URL sí. Mientras se comprueba, ni se
   * abre "¿Quién eres?" ni se toca el `yo` de la URL. Si el dispositivo ya
   * tiene identidad, manda la suya y la URL se reescribe con ella.
   */
  const [recuperando, setRecuperando] = useState(() => mio === null && yoUrl !== null);
  const [vista, setVistaEstado] = useState<Vista>(() => {
    const guardado = leerEstadoPanel(mesa.id);
    if (guardado) return guardado.vista;
    return mio !== null || recuperando ? null : "identificar";
  });
  const [cartaCarrusel, setCartaCarrusel] = useState<number | null>(
    () => leerEstadoPanel(mesa.id)?.carta ?? null
  );
  const [error, setError] = useState<string | null>(null);
  const setVista = (v: Vista) => {
    setVistaEstado(v);
    // El error era de lo que se hizo en la hoja anterior.
    setError(null);
    guardarEstadoPanel({ mesaId: mesa.id, vista: v, carta: cartaCarrusel });
  };
  /** Abre una ficha recordando que, al volver, la hoja debe seguir abierta. */
  const abrirFichaDesdeHoja = (excelId: number) => {
    setCartaCarrusel(excelId);
    guardarEstadoPanel({ mesaId: mesa.id, vista, carta: excelId });
    abrirFicha(excelId);
  };
  // Mesa automática: el rol y la mano propios (leer_mi_asiento).
  const [miReparto, setMiReparto] = useState<MiReparto | null>(null);
  const [mazoAbierto, setMazoAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const catalogo = useMemo<PersonajeCatalogo[] | null>(
    () =>
      personajes?.map(({ nombre, nivel, dinastia, excelId }) => ({
        nombre,
        nivel,
        dinastia,
        excelId,
      })) ?? null,
    [personajes]
  );

  const miAsiento: AsientoCompartido | undefined =
    mio === null ? undefined : mesa.asientos.find((a) => a.posicion === mio.posicion);

  const guardarMio = (nuevo: MiAsiento | null) => {
    guardarMiAsiento(mesa.id, nuevo);
    setMio(nuevo);
    // Cualquier identidad escrita (también la de identificarse a mano mientras
    // se comprobaba la URL) termina la recuperación: lo que llegue después de
    // esa comprobación ya no manda.
    setRecuperando(false);
  };

  // Recuperar la identidad del `yo` de la URL (ver estadoMesa.ts, YoUrl).
  // Automática: vale si leer_mi_asiento acepta la clave. Compartida: si el
  // asiento sigue reclamado. Si no vale, se ignora (y el `yo` se quita).
  const yoPosicion = yoUrl?.posicion ?? null;
  const yoClave = yoUrl?.clave ?? null;
  useEffect(() => {
    if (!recuperando) return;
    const descartar = () => {
      setRecuperando(false);
      setVistaEstado("identificar");
    };
    if (yoPosicion === null) {
      descartar();
      return;
    }
    if (!automatica) {
      const a = asientoAdoptable(mesa, { posicion: yoPosicion });
      if (a) guardarMio({ posicion: a.posicion, excelId: null, dinastia: null });
      else descartar();
      return;
    }
    if (yoClave === null) {
      descartar();
      return;
    }
    let vigente = true;
    leerMiReparto(mesa.id, yoPosicion, yoClave)
      .then((r) => {
        if (!vigente) return;
        if (r === null) descartar();
        else guardarMio({ posicion: yoPosicion, excelId: null, dinastia: null, clave: yoClave });
      })
      .catch(() => {
        // Fallo de red: no se descarta el enlace; se reintenta con la
        // siguiente versión de la mesa (o al pulsar 🔄).
      });
    return () => {
      vigente = false;
    };
    // `mesa` entera no: basta con su versión para reintentar.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `mesa` va por id+version; `guardarMio` es nueva en cada render pero sólo usa mesa.id y setters
  }, [recuperando, automatica, mesa.id, mesa.version, yoPosicion, yoClave]);

  // La URL sigue a la identidad: al identificarme, al cambiar de jugador o si
  // me liberan. No mientras se comprueba la de la URL, o se borraría antes.
  useEffect(() => {
    if (!recuperando) onCambiarYo(mio);
  }, [recuperando, mio, onCambiarYo]);

  // Si alguien liberó mi asiento (Gestionar mesa), ya no soy ese jugador. Y si
  // otro cambió mi carta y ya es visible, se adopta la de la mesa.
  //
  // Sólo con una mesa leída DESPUÉS de la última escritura propia: justo tras
  // reclamar o elegir, la mesa que hay en pantalla es la de antes, y comparar
  // con ella desharía lo que se acaba de hacer.
  const versionAlEscribir = useRef(-1);
  useEffect(() => {
    if (mio === null || miAsiento === undefined) return;
    if (mesa.version <= versionAlEscribir.current) return;
    if (!miAsiento.reclamado) {
      guardarMiAsiento(mesa.id, null);
      setMio(null);
      setVista("identificar");
      return;
    }
    if (miAsiento.excelId !== null && miAsiento.excelId !== mio.excelId) {
      const nuevo = { ...mio, excelId: miAsiento.excelId, dinastia: miAsiento.dinastia };
      guardarMiAsiento(mesa.id, nuevo);
      setMio(nuevo);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `setVista` es nueva en cada render: con ella el efecto correría siempre; la que se usa es la del render en curso
  }, [mesa.id, mesa.version, mio, miAsiento]);

  // Mesa automática: se relee el reparto propio con cada cambio de la mesa (si
  // el rey elige una carta de mi mano, me llega otra). Si la clave ya no vale
  // (me liberaron desde Gestionar), dejo de ser ese jugador.
  const miPosicion = mio?.posicion ?? null;
  const miClave = mio?.clave ?? null;
  const miExcelId = mio?.excelId ?? null;
  const mesaRey = mesa.rey;
  const cartaDelRey = mesa.asientos.find((a) => a.posicion === mesa.rey)?.excelId ?? null;
  useEffect(() => {
    if (!automatica || miPosicion === null) {
      setMiReparto(null);
      return;
    }
    if (miClave === null) {
      // Una identidad sin clave no sirve en una mesa automática.
      guardarMiAsiento(mesa.id, null);
      setMio(null);
      setVistaEstado("identificar");
      return;
    }
    let vigente = true;
    leerMiReparto(mesa.id, miPosicion, miClave)
      .then((r) => {
        if (!vigente) return;
        if (r === null) {
          guardarMiAsiento(mesa.id, null);
          setMio(null);
          setMiReparto(null);
          setVistaEstado("identificar");
          return;
        }
        setMiReparto(r);
        // El rey se ha quedado la carta que yo había elegido (sólo posible si
        // la suya se cambió desde Gestionar): la BD me la quitó y me dio otra,
        // así que vuelvo a no tener personaje. Se mira la carta del rey y no
        // sólo "no está en mi mano": una carta puesta desde Gestionar tampoco
        // está en la mano, y se adopta (efecto de arriba).
        if (
          !r.rolOculto &&
          miExcelId !== null &&
          miPosicion !== mesaRey &&
          cartaDelRey === miExcelId &&
          !r.mano.includes(miExcelId)
        ) {
          setMio((actual) => {
            if (!actual) return actual;
            const nuevo = { ...actual, excelId: null, dinastia: null };
            guardarMiAsiento(mesa.id, nuevo);
            return nuevo;
          });
        }
      })
      .catch(() => {
        // Un fallo de red no quita la identidad: se reintenta con el siguiente cambio.
      });
    return () => {
      vigente = false;
    };
  }, [automatica, mesa.id, mesa.version, miPosicion, miClave, miExcelId, mesaRey, cartaDelRey]);

  // El icono del rol va en mi asiento, que pinta MesaPage. Sólo con un asiento
  // que la mesa aún me reconoce (reclamado).
  const conRol = automatica && miPosicion !== null && miAsiento?.reclamado === true;
  const rolConocido = conRol ? (miReparto?.rol ?? null) : null;
  const rolOculto = conRol && miReparto?.rolOculto === true;
  useEffect(() => {
    onMiRol(conRol && miPosicion !== null ? { posicion: miPosicion, rol: rolConocido, rolOculto } : null);
  }, [onMiRol, conRol, miPosicion, rolConocido, rolOculto]);

  const ejecutar = async (accion: () => Promise<void>) => {
    versionAlEscribir.current = mesa.version;
    setOcupado(true);
    setError(null);
    try {
      await accion();
    } catch (e: unknown) {
      setError(mensajeError(e));
    } finally {
      setOcupado(false);
      void recargar();
    }
  };

  const identificarme = (asiento: AsientoCompartido) =>
    ejecutar(async () => {
      if (automatica) {
        // La BD sortea aquí el rol y reparte la mano, de forma atómica.
        const clave = await reclamarAsientoReparto(mesa.id, asiento.posicion);
        guardarMio({ posicion: asiento.posicion, excelId: null, dinastia: null, clave });
      } else {
        await reclamarAsiento(mesa.id, asiento.posicion);
        guardarMio({ posicion: asiento.posicion, excelId: null, dinastia: null });
      }
      setVista("mio");
    });

  const elegirDeMiMano = (excelId: number) =>
    ejecutar(async () => {
      if (!mio?.clave) return;
      const carta = cartaDe(personajes, excelId);
      if (!carta) return;
      await elegirDeMano(mesa.id, mio.posicion, mio.clave, {
        excelId,
        esStealth: carta.esStealth,
        esLe: carta.esLe,
      });
      guardarMio({ ...mio, excelId, dinastia: null });
    });

  const cambiarDeJugador = () =>
    ejecutar(async () => {
      if (mio) await liberarAsiento(mesa.id, mio.posicion);
      guardarMio(null);
      setVista("identificar");
    });

  const elegirMiCarta = (excelId: number | null) =>
    ejecutar(async () => {
      if (!mio) return;
      const carta = cartaDe(personajes, excelId);
      await elegirPersonaje(
        mesa.id,
        mio.posicion,
        carta && excelId !== null ? { excelId, esStealth: carta.esStealth, esLe: carta.esLe } : null
      );
      guardarMio({ ...mio, excelId: carta ? excelId : null, dinastia: null });
    });

  const elegirMiDinastia = (d: DinastiaLE) =>
    ejecutar(async () => {
      if (!mio) return;
      await elegirDinastia(mesa.id, mio.posicion, d);
      guardarMio({ ...mio, dinastia: d });
    });

  const miCarta = cartaDe(personajes, mio?.excelId ?? null);
  const controles = controlesJugador(miCarta, miAsiento);
  const listos = mesa.asientos.filter((a) => a.listo).length;
  const libres = asientosLibres(mesa);

  // Mesa automática con la mano a la vista (no tras liberar el asiento).
  const conMano = automatica && miReparto !== null && !miReparto.rolOculto;
  /** El rol que se enseña en el título de la hoja: sólo con el carrusel. */
  const rolTitulo = conMano ? (miReparto?.rol ?? null) : null;
  const cartasMano = useMemo<CartaMano[]>(() => {
    if (!miReparto || !personajes) return [];
    const porId = new Map(personajes.map((p) => [p.excelId, p]));
    const de = (ids: number[], deRey: boolean) =>
      ids.flatMap((id) => {
        const personaje = porId.get(id);
        return personaje ? [{ personaje, deRey }] : [];
      });
    return [...de(miReparto.manoRey, true), ...de(miReparto.mano, false)];
  }, [miReparto, personajes]);
  const asientoRey = mesa.asientos.find((a) => a.posicion === mesa.rey);
  const cartaRey = asientoRey?.excelId != null ? cartaDe(personajes, asientoRey.excelId) : null;
  const permiso = mio ? puedeElegirDeMano(mesa, mio.posicion) : null;
  const bloqueoMano =
    permiso === null
      ? null
      : permiso.motivo === "esperaRey"
        ? "Espera a que elija el rey: después podrás elegir el tuyo."
        : permiso.motivo === "reyYaEligio"
          ? "Ya has elegido. Si hay que corregirlo, se hace desde ⚙️ Gestionar."
          : mesa.fase === "revelada"
            ? "La mesa ya está revelada."
            : null;

  return (
    <>
      <div className="mesa-barra" role="toolbar" aria-label="Mesa compartida">
        {automatica && miAsiento && miReparto?.rolOculto ? (
          <div className="mesa-esquina mesa-esquina--sup-izq mesa-rol">
            <button type="button" className="mesa-rol-nombre" onClick={() => setVista("mio")}>
              👤 {miAsiento.jugador}
            </button>
            <span className="mesa-rol-aviso">Rol no disponible aquí</span>
          </div>
        ) : (
          <button
            type="button"
            className="mesa-esquina mesa-esquina--sup-izq"
            onClick={() => setVista(mio ? "mio" : "identificar")}
          >
            {miAsiento ? `👤 ${miAsiento.jugador}` : "👤 ¿Quién eres?"}
          </button>
        )}
        <button
          type="button"
          className="mesa-esquina mesa-esquina--sup-der"
          onClick={() => setVista("gestionar")}
        >
          ⚙️ Gestionar
        </button>
        <div className="mesa-esquina mesa-esquina--inf-izq">
          <button
            type="button"
            aria-label="Abrir el recuento de cartas del mazo"
            onClick={() => setMazoAbierto(true)}
          >
            🃏 Deck
          </button>
        </div>
        <div className="mesa-esquina mesa-esquina--inf-der">
          {/* Con la última relectura fallida, también en vivo: lo que se ve puede ser viejo. */}
          {(!enVivo || errorLectura) && (
            <button type="button" onClick={() => void recargar()} aria-label="Recargar la mesa">
              🔄
            </button>
          )}
          {errorLectura ? (
            <span
              className="mesa-barra-estado mesa-barra-estado--error"
              role="status"
              title={`No se ha podido releer la mesa: ${errorLectura}`}
            >
              ⚠️ Sin actualizar
            </span>
          ) : (
            <span
              className={`mesa-barra-estado${enVivo ? " mesa-barra-estado--vivo" : ""}`}
              title={enVivo ? "Los cambios llegan solos" : "Sin conexión en vivo: se recarga cada 20 s"}
            >
              {mesa.fase === "revelada" ? "Revelada" : `${listos}/${mesa.asientos.length} listos`}
              {enVivo ? " · en vivo" : ""}
            </span>
          )}
        </div>
      </div>

      {mazoAbierto && <MazoModal onCerrar={() => setMazoAbierto(false)} />}

      {vista !== null && (
        <div className="mesa-hoja-fondo" onClick={() => setVista(null)}>
          <section
            className="mesa-hoja"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mesa-hoja-titulo"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="mesa-hoja-cabecera">
              <h2 id="mesa-hoja-titulo">
                {vista === "identificar"
                  ? "¿Quién eres?"
                  : vista === "mio"
                    ? `Tu personaje${miAsiento ? ` · ${miAsiento.jugador}` : ""}`
                    : "Gestionar mesa"}
                {/*
                  Con el carrusel, el rol propio va en el título (texto e icono).
                  Siempre el del rol, también con la mesa revelada: esta hoja
                  sólo la abre su dueño (el icono del círculo sí se tapa).
                */}
                {vista === "mio" && miAsiento && rolTitulo !== null && (
                  <>
                    {` · ${NOMBRE_ROL[rolTitulo]}`}
                    <img className="mesa-hoja-rol" src={urlPublica(IMAGEN_ROL[rolTitulo])} alt="" />
                  </>
                )}
              </h2>
              <button type="button" onClick={() => setVista(null)} aria-label="Cerrar">
                ✕
              </button>
            </header>
            {/* Con el carrusel, cada línea se le quita a la carta: sin nivel. */}
            {!(vista === "mio" && conMano) && (
              <p className="mesa-hoja-nivel">
                Partida de nivel {mesa.nivel}
                {mesa.isRanked ? "" : " · no ranked"}
              </p>
            )}

            {error && (
              <p className="mesa-hoja-error" role="alert">
                {error}
              </p>
            )}

            {vista === "identificar" && (
              <>
                {automatica && (
                  <p className="mesa-hoja-aviso">
                    Al elegir quién eres te tocan un rol secreto y tus personajes. Elige
                    sólo tu nombre: no se puede cambiar después.
                  </p>
                )}
                {libres.length === 0 ? (
                  <p>Todos los jugadores ya se han identificado.</p>
                ) : (
                  <ul className="mesa-hoja-lista">
                    {libres.map((a) => (
                      <li key={a.posicion}>
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() => void identificarme(a)}
                        >
                          {a.posicion === mesa.rey ? "👑 " : ""}
                          {a.jugador}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <button type="button" className="mesa-hoja-secundario" onClick={() => setVista(null)}>
                  Sólo mirar
                </button>
              </>
            )}

            {vista === "mio" && mio && miAsiento && (
              <>
                {automatica && miReparto === null ? (
                  <p className="mesa-hoja-estado">Cargando tu rol y tus personajes…</p>
                ) : conMano ? (
                  <>
                    {mio.posicion !== mesa.rey && asientoRey && (
                      <p className="mesa-hoja-estado">
                        👑 {asientoRey.jugador}{" "}
                        {cartaRey ? (
                          <>
                            ha elegido{" "}
                            {/* Como en el carrusel: tocar el personaje abre su ficha. */}
                            <button
                              type="button"
                              className="mesa-hoja-enlace"
                              onClick={() => abrirFichaDesdeHoja(cartaRey.personaje.excelId!)}
                            >
                              <strong>{nombreEnMesa(cartaRey.personaje)}</strong>
                            </button>
                          </>
                        ) : asientoRey.oculto ? (
                          "ha elegido un personaje stealth."
                        ) : (
                          "todavía no ha elegido."
                        )}
                      </p>
                    )}
                    <CarruselMano
                      cartas={cartasMano}
                      elegida={mio.excelId}
                      inicial={cartaCarrusel ?? mio.excelId}
                      bloqueo={bloqueoMano}
                      ocupado={ocupado}
                      onElegir={(excelId) => void elegirDeMiMano(excelId)}
                      onAbrirFicha={abrirFichaDesdeHoja}
                    />
                  </>
                ) : (
                  <>
                    {automatica && (
                      <p className="mesa-hoja-aviso">
                        Este asiento se liberó y se volvió a ocupar: aquí ya no se ve tu
                        rol ni tu mano. Elige el personaje que te tocó.
                      </p>
                    )}
                    <SelectorPersonaje
                      personajes={catalogo}
                      nivel={mesa.nivel}
                      valor={miCarta?.personaje.nombre ?? null}
                      excelId={mio.excelId}
                      onChange={(excelId) => void elegirMiCarta(excelId)}
                      disabled={ocupado}
                      ariaLabel={`Personaje de ${miAsiento.jugador}`}
                    />
                  </>
                )}
                {controles.pedirDinastia && (
                  <SelectorDinastia
                    nivel={mesa.nivel}
                    valor={mio.dinastia}
                    deshabilitado={ocupado}
                    onElegir={(d) => void elegirMiDinastia(d)}
                  />
                )}
                {controles.pedirDinastia && mio.dinastia === null && (
                  <p className="mesa-hoja-aviso">
                    Elige la dinastía: hasta entonces no se revela la mesa.
                  </p>
                )}
                {controles.avisoStealth && (
                  <p className="mesa-hoja-aviso">
                    Tu personaje tiene <strong>stealth</strong>: los demás verán
                    «Stealth» hasta que lo reveles.
                  </p>
                )}
                {controles.puedeRevelar && (
                  <button
                    type="button"
                    className="mesa-hoja-principal"
                    disabled={ocupado}
                    onClick={() => void ejecutar(() => revelarPersonaje(mesa.id, mio.posicion))}
                  >
                    Revelar mi personaje
                  </button>
                )}
                {/*
                  Con el carrusel no hay línea de estado: "esperando" sobra (la
                  mesa ya lo enseña), "revelada" ya la dice el aviso del carrusel
                  y el rol (también el de rey) va en el título.
                */}
                {!conMano && (
                  <p className="mesa-hoja-estado">
                    {mesa.fase === "revelada"
                      ? "Todos han elegido: la mesa está revelada."
                      : mesa.rey === mio.posicion
                        ? "Eres el rey: tu personaje se ve en cuanto lo eliges."
                        : `Esperando a que elijan todos (${listos}/${mesa.asientos.length}).`}
                  </p>
                )}
                {/*
                  Con el carrusel no hay "Ver ficha": tocar la carta ya la abre. Y
                  en la mesa automática tampoco "No soy X": cambiar de jugador
                  dejaría ver el rol de otro (para corregir un error está "Liberar
                  jugador" en Gestionar, que además oculta el rol del asiento).
                */}
                {!conMano && (miCarta || !automatica) && (
                  <div className="mesa-hoja-acciones">
                    {miCarta && (
                      <button type="button" onClick={() => abrirFichaDesdeHoja(miCarta.personaje.excelId!)}>
                        Ver ficha
                      </button>
                    )}
                    {!automatica && (
                      <button type="button" disabled={ocupado} onClick={() => void cambiarDeJugador()}>
                        No soy {miAsiento.jugador}
                      </button>
                    )}
                  </div>
                )}
              </>
            )}

            {vista === "gestionar" && (
              <SelectorFondo valor={fondo} onElegir={onCambiarFondo} />
            )}
            {vista === "gestionar" && (
              <GestionarMesa
                mesa={mesa}
                personajes={personajes}
                catalogo={catalogo}
                ocupado={ocupado}
                ejecutar={ejecutar}
              />
            )}
          </section>
        </div>
      )}
    </>
  );
}

/**
 * Asignar, cambiar o liberar el asiento de cualquiera: para quien no tiene
 * móvil o se ha equivocado. No enseña qué ha elegido cada uno antes de la
 * revelación (sólo si está listo), para no romper el secreto.
 */
function GestionarMesa({
  mesa,
  personajes,
  catalogo,
  ocupado,
  ejecutar,
}: {
  mesa: MesaCompartida;
  personajes: Personaje[] | null;
  catalogo: PersonajeCatalogo[] | null;
  ocupado: boolean;
  ejecutar: (accion: () => Promise<void>) => Promise<void>;
}) {
  const [abierto, setAbierto] = useState<number | null>(null);
  // Lo que se acaba de asignar desde aquí, para saber si pedir dinastía.
  const [asignados, setAsignados] = useState<Record<number, number | null>>({});
  const porExcelId = useMemo(
    () => new Map(personajes?.map((p) => [p.excelId, p]) ?? []),
    [personajes]
  );

  return (
    <ul className="mesa-gestion">
      {mesa.asientos.map((a) => {
        const visible = a.excelId !== null ? porExcelId.get(a.excelId) : undefined;
        // Lo que enseña la mesa manda: el jugador puede haber cambiado de carta
        // desde su móvil después. Lo asignado desde aquí sólo cubre lo que la
        // mesa aún no enseña (antes de la revelación).
        const asignado = a.excelId ?? asignados[a.posicion] ?? null;
        const cartaAsignada = cartaDe(personajes, asignado ?? null);
        const estado = a.oculto
          ? "Stealth"
          : visible
            ? nombreEnMesa(visible)
            : a.listo
              ? "elegido"
              : "pendiente";
        return (
          <li key={a.posicion}>
            <div className="mesa-gestion-fila">
              <span>
                {a.posicion === mesa.rey ? "👑 " : ""}
                <strong>{a.jugador}</strong>
                {a.reclamado ? " · conectado" : ""}
              </span>
              <span className="mesa-gestion-estado">
                {estado}
                {a.dinastia ? ` · ${a.dinastia}` : ""}
              </span>
              <button
                type="button"
                aria-expanded={abierto === a.posicion}
                onClick={() => setAbierto(abierto === a.posicion ? null : a.posicion)}
              >
                {abierto === a.posicion ? "Cerrar" : "Cambiar"}
              </button>
            </div>
            {abierto === a.posicion && (
              <div className="mesa-gestion-detalle">
                <SelectorPersonaje
                  personajes={catalogo}
                  nivel={mesa.nivel}
                  valor={cartaAsignada?.personaje.nombre ?? null}
                  excelId={asignado ?? null}
                  disabled={ocupado}
                  ariaLabel={`Personaje de ${a.jugador}`}
                  onChange={(excelId) =>
                    void ejecutar(async () => {
                      const carta = cartaDe(personajes, excelId);
                      await elegirPersonaje(
                        mesa.id,
                        a.posicion,
                        carta && excelId !== null
                          ? { excelId, esStealth: carta.esStealth, esLe: carta.esLe }
                          : null
                      );
                      setAsignados((prev) => ({ ...prev, [a.posicion]: carta ? excelId : null }));
                    })
                  }
                />
                {cartaAsignada?.esLe && (
                  <SelectorDinastia
                    nivel={mesa.nivel}
                    valor={a.dinastia}
                    deshabilitado={ocupado}
                    onElegir={(d) => void ejecutar(() => elegirDinastia(mesa.id, a.posicion, d))}
                  />
                )}
                <div className="mesa-hoja-acciones">
                  {a.oculto && (
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => void ejecutar(() => revelarPersonaje(mesa.id, a.posicion))}
                    >
                      Revelar
                    </button>
                  )}
                  {a.reclamado && (
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => void ejecutar(() => liberarAsiento(mesa.id, a.posicion))}
                      title={
                        mesa.modo === "automatico"
                          ? "Quien vuelva a entrar como este jugador ya no verá su rol ni su mano"
                          : undefined
                      }
                    >
                      {mesa.modo === "automatico" ? "Liberar jugador (oculta su rol)" : "Liberar jugador"}
                    </button>
                  )}
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
