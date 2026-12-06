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
import type { DinastiaLE } from "./dinastias";
import {
  asientoAdoptable,
  asientosLibres,
  controlesJugador,
  empezarEscritura,
  GUARDA_INICIAL,
  guardarMiAsiento,
  IMAGEN_ROL,
  NOMBRE_ROL,
  leerMiAsiento,
  puedeElegirDeMano,
  sincronizarIdentidad,
  terminarEscritura,
  type AsientoCompartido,
  type GuardaEscrituras,
  type MesaCompartida,
  type MiAsiento,
  type MiReparto,
  type YoUrl,
} from "./estadoMesa";
import { nombreEnMesa } from "./ilustraciones";
import MazoModal from "./MazoModal";
import { CarruselMano, urlPublica, type CartaMano, type MiRolMesa } from "./RepartoAutomatico";
import { cartaDe } from "./cartaMesa";
import { guardarEstadoPanel, leerEstadoPanel, type Vista } from "./estadoPanel";
import SelectorDinastia from "./SelectorDinastia";
import SelectorFondo from "./SelectorFondo";
import GestionarMesa from "./GestionarMesa";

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
   * Mesa automática: mi asiento y mi rol, para que TableroMesa pinte el icono en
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
  // Sólo con una mesa que ya incluye mis escrituras: ver `sincronizarIdentidad`
  // en estadoMesa.ts. La guarda la llevan `ejecutar` y la versión que devuelve
  // cada escritura.
  const guarda = useRef<GuardaEscrituras>(GUARDA_INICIAL);
  useEffect(() => {
    const s = sincronizarIdentidad(mio, miAsiento, mesa.version, guarda.current);
    if (s.tipo === "olvidar") {
      guardarMiAsiento(mesa.id, null);
      setMio(null);
      setVista("identificar");
    } else if (s.tipo === "adoptar" && mio !== null) {
      const nuevo = { ...mio, excelId: s.excelId, dinastia: s.dinastia };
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

  // El icono del rol va en mi asiento, que pinta TableroMesa. Sólo con un asiento
  // que la mesa aún me reconoce (reclamado).
  const conRol = automatica && miPosicion !== null && miAsiento?.reclamado === true;
  const rolConocido = conRol ? (miReparto?.rol ?? null) : null;
  const rolOculto = conRol && miReparto?.rolOculto === true;
  useEffect(() => {
    onMiRol(conRol && miPosicion !== null ? { posicion: miPosicion, rol: rolConocido, rolOculto } : null);
  }, [onMiRol, conRol, miPosicion, rolConocido, rolOculto]);

  /**
   * Toda escritura en la mesa pasa por aquí. `accion` devuelve la versión en
   * que dejó la mesa (null si no llegó a escribir): mientras está en vuelo, y
   * después con las mesas anteriores a esa versión, mi identidad no se compara
   * (ver `guarda` arriba).
   */
  const ejecutar = async (accion: () => Promise<number | null>) => {
    guarda.current = empezarEscritura(guarda.current);
    let version: number | null = null;
    setOcupado(true);
    setError(null);
    try {
      version = await accion();
    } catch (e: unknown) {
      setError(mensajeError(e));
    } finally {
      guarda.current = terminarEscritura(guarda.current, version);
      setOcupado(false);
      void recargar();
    }
  };

  const identificarme = (asiento: AsientoCompartido) =>
    ejecutar(async () => {
      let version: number;
      if (automatica) {
        // La BD sortea aquí el rol y reparte la mano, de forma atómica.
        const r = await reclamarAsientoReparto(mesa.id, asiento.posicion);
        guardarMio({ posicion: asiento.posicion, excelId: null, dinastia: null, clave: r.clave });
        version = r.version;
      } else {
        version = await reclamarAsiento(mesa.id, asiento.posicion);
        guardarMio({ posicion: asiento.posicion, excelId: null, dinastia: null });
      }
      setVista("mio");
      return version;
    });

  const elegirDeMiMano = (excelId: number) =>
    ejecutar(async () => {
      if (!mio?.clave) return null;
      const carta = cartaDe(personajes, excelId);
      if (!carta) return null;
      const version = await elegirDeMano(mesa.id, mio.posicion, mio.clave, {
        excelId,
        esStealth: carta.esStealth,
        esLe: carta.esLe,
      });
      guardarMio({ ...mio, excelId, dinastia: null });
      return version;
    });

  const cambiarDeJugador = () =>
    ejecutar(async () => {
      const version = mio ? await liberarAsiento(mesa.id, mio.posicion) : null;
      guardarMio(null);
      setVista("identificar");
      return version;
    });

  const elegirMiCarta = (excelId: number | null) =>
    ejecutar(async () => {
      if (!mio) return null;
      const carta = cartaDe(personajes, excelId);
      const version = await elegirPersonaje(
        mesa.id,
        mio.posicion,
        carta && excelId !== null ? { excelId, esStealth: carta.esStealth, esLe: carta.esLe } : null
      );
      guardarMio({ ...mio, excelId: carta ? excelId : null, dinastia: null });
      return version;
    });

  const elegirMiDinastia = (d: DinastiaLE) =>
    ejecutar(async () => {
      if (!mio) return null;
      const version = await elegirDinastia(mesa.id, mio.posicion, d);
      guardarMio({ ...mio, dinastia: d });
      return version;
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
