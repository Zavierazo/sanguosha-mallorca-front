import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Personaje } from "../data";
import { SelectorPersonaje } from "../Ranking/SelectorPersonaje";
import { cartasDelMazo, mazoEfectivo } from "../data/mazos";
import {
  corregirMiPersonaje,
  elegirDinastia,
  elegirMiPersonaje,
  leerMano,
  liberarAsiento,
  MesaRechazoError,
  ponerRol,
  ponerTemporizador,
  reclamarAsiento,
  revelarPersonaje,
} from "../supabase/mesaCompartida";
import {
  claveDinastia,
  opcionesCambioDinastia,
  opcionesDinastia,
  type DinastiaLE,
} from "./dinastias";
import {
  asientosLibres,
  asientosParaIdentificarse,
  controlesJugador,
  empezarEscritura,
  esCorreccion,
  GUARDA_INICIAL,
  guardarMiAsiento,
  IMAGEN_CARTA_ROL,
  NOMBRE_ROL,
  leerMiAsiento,
  pedirRol,
  puedeElegirMiPersonaje,
  sincronizarIdentidad,
  terminarEscritura,
  type AsientoCompartido,
  type BloqueoPersonaje,
  type GuardaEscrituras,
  type ManoMesa,
  type MesaCompartida,
  type MiAsiento,
  type RolElegible,
} from "./estadoMesa";
import { nombreEnMesa } from "./ilustraciones";
import MazoModal from "./MazoModal";
import PuntosModal from "../RankingModal/PuntosModal";
import { leerSistemaDeMesa } from "./sistemaMesa";
import { CarruselMano, urlPublica, type CartaMano } from "./RepartoAutomatico";
import { cartaDe } from "./cartaMesa";
import { guardarEstadoPanel, leerEstadoPanel, type Vista } from "./estadoPanel";
import SelectorDinastia from "./SelectorDinastia";
import SelectorFondo from "./SelectorFondo";
import type { EstadoFondo } from "./fondos";
import GestionarMesa from "./GestionarMesa";
import { opcionesTemporizador } from "./temporizador";
import type { PantallaCompleta } from "./usePantallaCompleta";

interface Props {
  mesa: MesaCompartida;
  personajes: Personaje[] | null;
  enVivo: boolean;
  recargar: () => Promise<void>;
  /** El fondo de este dispositivo y su descarga (useFondoMesa, en MesaPage). */
  fondo: EstadoFondo;
  onElegirFondo: (id: string | null) => void;
  /** Borde con la dinastía de todos en el círculo (dinastias.ts), de este dispositivo. */
  mostrarDinastias: boolean;
  onCambiarMostrarDinastias: (mostrar: boolean) => void;
  /** El interruptor "Pantalla completa" de Gestionar (usePantallaCompleta, en MesaPage). */
  pantallaCompleta: PantallaCompleta;
  /**
   * Abre la ficha de una carta (la propia, aunque los demás no la vean).
   * `carrusel`: si se abre desde el carrusel, sus cartas a la vista, que
   * "Siguiente" recorre en vez de la mesa.
   */
  abrirFicha: (excelId: number, carrusel?: number[]) => void;
  /** El fallo de la última relectura, con la mesa ya cargada (null si fue bien). */
  errorLectura: string | null;
  /** Por qué no ha cargado la lista de personajes, o null (cargada o cargando). */
  errorCatalogo: string | null;
  /** Vuelve a pedir la lista de personajes. */
  onReintentarCatalogo: () => void;
  /**
   * El asiento de este móvil (`posicion` de la BD), o null sin identidad: la
   * mesa se mira desde él (MesaPage, indicePerspectivaDe). Se avisa en cada
   * cambio: identificarse, "No soy X", que me liberen o el reinicio.
   */
  onCambiarMiPosicion: (posicion: number | null) => void;
}

const mensajeError = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Por qué "Tu personaje" no deja elegir ahora (ver puedeElegirMiPersonaje).
 * `reyYaEligio` y `revelada` sólo salen en la automática: en la compartida
 * la carta se corrige siempre.
 */
const TEXTO_BLOQUEO: Readonly<Record<BloqueoPersonaje, string>> = {
  sinRol: "Primero pon tu rol.",
  // Va siempre debajo de "👑 X todavía no ha elegido.": no repetirlo.
  esperaRey: "Cuando elija, podrás elegir el tuyo.",
  reyYaEligio: "Ya has elegido: el rey elige una sola vez. Si te has equivocado, pide al host que reinicie la mesa.",
  revelada: "La mesa ya está revelada y ya no se cambia de personaje. Si hay un error, pide al host que reinicie la mesa.",
};

/** Tras un rol rechazado: no se puede seguir sin él (ver BD/migration/pg/34). */
const AVISO_ROL_RECHAZADO =
  "Comprueba tu carta de rol. Si es la correcta, avisa al host para que reinicie la mesa.";

/**
 * Los controles de la mesa, iguales en la compartida y en la automática
 * (script 34): quién soy, mi rol, mi personaje (con dinastía si es LE, DE, WEST o híbrida y
 * "Revelar" si es stealth) y "Gestionar mesa", abierto a cualquiera (confianza
 * total) para marcar muertos y liberar jugadores. Las cartas, dinastías y
 * revelaciones sólo las pone cada uno en su asiento.
 *
 * La única diferencia es de dónde sale mi personaje: del catálogo entero en la
 * compartida, o de la mano que me reparte la BD al poner el rol en la
 * automática (un carrusel).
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
  onElegirFondo,
  mostrarDinastias,
  onCambiarMostrarDinastias,
  pantallaCompleta,
  abrirFicha,
  errorLectura,
  errorCatalogo,
  onReintentarCatalogo,
  onCambiarMiPosicion,
}: Props) {
  const automatica = mesa.modo === "automatico";
  // El mazo que eligió el host (columna Impreso_Por): en la compartida decide qué
  // cartas ofrece "Tu personaje". En la automática ya lo aplicó el reparto.
  const mazoDeMesa = mazoEfectivo(personajes, mesa.impreso);
  const [mio, setMio] = useState<MiAsiento | null>(() => leerMiAsiento(mesa.id));
  const [vista, setVistaEstado] = useState<Vista>(() => {
    const guardado = leerEstadoPanel(mesa.id);
    if (guardado) return guardado.vista;
    return mio !== null ? null : "identificar";
  });
  const [cartaCarrusel, setCartaCarrusel] = useState<number | null>(
    () => leerEstadoPanel(mesa.id)?.carta ?? null
  );
  // Las cartas que he quitado del carrusel (sólo este móvil; ver cartasDelCarrusel).
  const [ocultas, setOcultas] = useState<number[]>(() => leerEstadoPanel(mesa.id)?.ocultas ?? []);
  const [error, setError] = useState<string | null>(null);
  const setVista = (v: Vista) => {
    setVistaEstado(v);
    // El error era de lo que se hizo en la hoja anterior.
    setError(null);
  };
  // Lo que hay que recuperar al volver de una ficha (`mesaPanel-v2`), al día
  // con cada cambio. `abrirFichaDesdeHoja` lo guarda además a mano: la ficha
  // desmonta el panel antes de que este efecto vea la carta nueva.
  useEffect(() => {
    guardarEstadoPanel({ mesaId: mesa.id, vista, carta: cartaCarrusel, ocultas });
  }, [mesa.id, vista, cartaCarrusel, ocultas]);
  /** Abre una ficha recordando que, al volver, la hoja debe seguir abierta. */
  const abrirFichaDesdeHoja = (excelId: number, carrusel?: number[]) => {
    setCartaCarrusel(excelId);
    guardarEstadoPanel({ mesaId: mesa.id, vista, carta: excelId, ocultas });
    abrirFicha(excelId, carrusel);
  };
  // Mesa automática: la mano propia (leer_mano). `errorMano`: el fallo de la
  // última lectura; `reintentoMano` la repite (Reintentar y 🔄) sin esperar a
  // que cambie la mesa.
  const [mano, setMano] = useState<ManoMesa | null>(null);
  const [errorMano, setErrorMano] = useState<string | null>(null);
  const [reintentoMano, setReintentoMano] = useState(0);
  const [mazoAbierto, setMazoAbierto] = useState(false);
  // "📊 Puntos": la tabla del sistema de la partida para esta mesa.
  const [puntosAbierto, setPuntosAbierto] = useState(false);
  const torneoMesa = mesa.torneoId;
  const sistemaDeLaMesa = useCallback(() => leerSistemaDeMesa(torneoMesa), [torneoMesa]);
  const cerrarPuntos = useCallback(() => setPuntosAbierto(false), []);
  const [ocupado, setOcupado] = useState(false);

  /*
   * El rol. Un toque lo pone, sin confirmación (decisión del cliente): no se
   * puede cambiar. `poniendoRol` frena un segundo toque que llegue antes de
   * que React pinte las cartas deshabilitadas (sería un 23505 "ya tiene rol"
   * con el rol ya puesto). `rolEnviado` tapa el hueco entre que la BD lo
   * acepta y llega la mesa releída con `rolPuesto` (sin él, la hoja volvería a
   * pedirlo un instante). Deja de contar en cuanto llega una mesa de esa
   * versión: tras reiniciar la mesa, se vuelve a pedir. `rolRechazado`: la BD
   * no lo admitió, y se avisa de que hay que pedir al host que reinicie la mesa.
   */
  const poniendoRol = useRef(false);
  const [rolEnviado, setRolEnviado] = useState<{ posicion: number; version: number } | null>(
    null
  );
  const [rolRechazado, setRolRechazado] = useState(false);
  const olvidarRol = () => {
    setRolRechazado(false);
  };
  /*
   * La dinastía recién puesta, como `rolEnviado`: tapa el hueco entre que la
   * BD la acepta y llega la mesa releída. Sin ella, tras cambiar de QUN a SHU
   * con la mesa revelada, el botón marcado volvería un momento a QUN.
   */
  const [dinastiaEnviada, setDinastiaEnviada] = useState<{
    posicion: number;
    dinastia: DinastiaLE;
    version: number;
  } | null>(null);

  const miAsiento: AsientoCompartido | undefined =
    mio === null ? undefined : mesa.asientos.find((a) => a.posicion === mio.posicion);

  const guardarMio = (nuevo: MiAsiento | null) => {
    guardarMiAsiento(mesa.id, nuevo);
    setMio(nuevo);
  };

  // Si alguien liberó mi asiento (Gestionar, o reiniciar la mesa desde
  // Ranking), ya no soy ese jugador. Y si otro cambió mi carta (entrando como
  // yo desde otro navegador) y ya es visible, se adopta la de la mesa.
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
      olvidarRol();
      setVista("identificar");
    } else if (s.tipo === "adoptar" && mio !== null) {
      const nuevo = { ...mio, excelId: s.excelId, dinastia: s.dinastia };
      guardarMiAsiento(mesa.id, nuevo);
      setMio(nuevo);
    }
  }, [mesa.id, mesa.version, mio, miAsiento]);

  // Mesa automática: la mano propia, releída con cada cambio de la mesa (al
  // poner el rol llega; si el rey elige una carta de mi mano, me llega otra).
  // Sólo con el asiento reclamado: la BD no da la de un asiento libre.
  const miPosicion = mio?.posicion ?? null;
  const miExcelId = mio?.excelId ?? null;
  useEffect(() => {
    onCambiarMiPosicion(miPosicion);
  }, [miPosicion, onCambiarMiPosicion]);
  // Las ocultas son de la mano de este asiento: al dejarlo ("No soy X", me
  // liberan o el host reinicia la mesa) se vacían, para que una mano nueva no
  // nazca con cartas ocultas. Al montar no se tocan (vienen de volver de una
  // ficha).
  const posicionDeOcultas = useRef(miPosicion);
  useEffect(() => {
    if (posicionDeOcultas.current === miPosicion) return;
    posicionDeOcultas.current = miPosicion;
    setOcultas([]);
  }, [miPosicion]);
  const reclamado = miAsiento?.reclamado === true;
  const mesaRey = mesa.rey;
  const cartaDelRey = mesa.asientos.find((a) => a.posicion === mesa.rey)?.excelId ?? null;
  useEffect(() => {
    if (!automatica || miPosicion === null || !reclamado) {
      setMano(null);
      setErrorMano(null);
      return;
    }
    let vigente = true;
    leerMano(mesa.id, miPosicion)
      .then((r) => {
        if (!vigente) return;
        setMano(r);
        setErrorMano(null);
        // El rey se ha quedado la carta que yo había elegido: la BD me la
        // quitó y me dio otra, así que vuelvo a no tener personaje. Desde que
        // Gestionar no toca cartas no debería pasar (el rey elige primero y
        // una vez, de su mano), pero las mesas de antes pueden traerlo. Se
        // mira la carta del rey y no sólo "no está en mi mano": una carta
        // puesta antes desde Gestionar tampoco está en la mano, y se adopta
        // (efecto de arriba).
        if (
          r !== null &&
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
      .catch((e: unknown) => {
        // Un fallo no quita la mano que ya hubiera: se reintenta con el
        // siguiente cambio de la mesa, con 🔄 o, si aún no hay mano, con el
        // Reintentar que sale en su lugar.
        if (vigente) setErrorMano(mensajeError(e));
      });
    return () => {
      vigente = false;
    };
  }, [
    automatica,
    mesa.id,
    mesa.version,
    miPosicion,
    reclamado,
    miExcelId,
    mesaRey,
    cartaDelRey,
    reintentoMano,
  ]);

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
      // En la automática, si soy el rey, la BD me reparte aquí la mano.
      const version = await reclamarAsiento(mesa.id, asiento.posicion);
      guardarMio({ posicion: asiento.posicion, excelId: null, dinastia: null });
      olvidarRol();
      setVista("mio");
      return version;
    });

  // "No soy X". Mi rol, mi mano y mi carta se quedan en el asiento: quien
  // entre como ese jugador (también yo, desde otro navegador) los recupera.
  const cambiarDeJugador = () =>
    ejecutar(async () => {
      const version = mio ? await liberarAsiento(mesa.id, mio.posicion) : null;
      guardarMio(null);
      olvidarRol();
      setVista("identificar");
      return version;
    });

  const elegirMiCarta = (excelId: number | null) =>
    ejecutar(async () => {
      if (!mio || excelId === null) return null;
      const carta = cartaDe(personajes, excelId);
      if (!carta) return null;
      // En la compartida, lo que elegir_mi_personaje ya no deja (el rey tras
      // elegir, todos tras la revelación) va como corrección.
      const elegir = esCorreccion(mesa, mio.posicion) ? corregirMiPersonaje : elegirMiPersonaje;
      const version = await elegir(mesa.id, mio.posicion, {
        excelId,
        esStealth: carta.esStealth,
        esLe: carta.esLe,
      });
      guardarMio({ ...mio, excelId, dinastia: null });
      return version;
    });

  const elegirMiDinastia = (d: DinastiaLE) =>
    ejecutar(async () => {
      if (!mio) return null;
      const version = await elegirDinastia(mesa.id, mio.posicion, d);
      guardarMio({ ...mio, dinastia: d });
      setDinastiaEnviada({ posicion: mio.posicion, dinastia: d, version });
      return version;
    });

  const esperandoRol =
    mio !== null &&
    rolEnviado !== null &&
    rolEnviado.posicion === mio.posicion &&
    mesa.version < rolEnviado.version;
  const tocaRol = pedirRol(mesa, mio) && !esperandoRol;

  const ponerMiRol = async (rol: RolElegible) => {
    if (poniendoRol.current) return;
    poniendoRol.current = true;
    try {
      await ejecutar(async () => {
        if (!mio) return null;
        try {
          const version = await ponerRol(mesa.id, mio.posicion, rol);
          setRolEnviado({ posicion: mio.posicion, version });
          olvidarRol();
          return version;
        } catch (e: unknown) {
          // El mensaje lo pinta `ejecutar`. Si la BD lo rechazó por una regla
          // (22023: no cabe en el reparto), se avisa de lo que hay que hacer;
          // si fue la red (sin conexión o sin respuesta), no.
          setRolRechazado(e instanceof MesaRechazoError && e.codigo === "22023");
          throw e;
        }
      });
    } finally {
      poniendoRol.current = false;
    }
  };

  const miCarta = cartaDe(personajes, mio?.excelId ?? null);
  // Entre qué dinastías elige mi carta a este nivel, y la que tiene: la de la
  // mesa (la que ven todos) o, mientras no llega releída, la recién puesta.
  const opcionesDeMiDinastia = miCarta
    ? opcionesDinastia(miCarta.personaje.dinastia, mesa.nivel)
    : [];
  const miDinastia =
    mio !== null &&
    dinastiaEnviada !== null &&
    dinastiaEnviada.posicion === mio.posicion &&
    mesa.version < dinastiaEnviada.version
      ? dinastiaEnviada.dinastia
      : miAsiento?.dinastia ?? mio?.dinastia ?? null;
  const controles = controlesJugador(
    miCarta,
    miAsiento,
    mesa.fase,
    miCarta ? opcionesCambioDinastia(miCarta.personaje.dinastia, mesa.nivel) : []
  );
  const listos = mesa.asientos.filter((a) => a.listo).length;
  const libres = asientosLibres(mesa);

  // Mesa automática con el carrusel a la vista (ya con el rol puesto).
  const conCarrusel = automatica && !tocaRol && mano !== null;
  const cartasMano = useMemo<CartaMano[]>(() => {
    if (!mano || !personajes) return [];
    const porId = new Map(personajes.map((p) => [p.excelId, p]));
    const de = (ids: number[], deRey: boolean) =>
      ids.flatMap((id) => {
        const personaje = porId.get(id);
        return personaje ? [{ personaje, deRey }] : [];
      });
    return [...de(mano.manoRey, true), ...de(mano.mano, false)];
  }, [mano, personajes]);
  /** Las cartas que la BD me ha repartido (las pinte o no este móvil). */
  const cartasEnMano = mano ? mano.mano.length + mano.manoRey.length : 0;
  const asientoRey = mesa.asientos.find((a) => a.posicion === mesa.rey);
  const cartaRey = asientoRey?.excelId != null ? cartaDe(personajes, asientoRey.excelId) : null;
  // Con el rol recién aceptado (`esperandoRol`), la mesa leída aún no lo sabe.
  const bloqueo = mio ? puedeElegirMiPersonaje(mesa, mio.posicion, esperandoRol) : null;
  const textoBloqueo = bloqueo === null ? null : TEXTO_BLOQUEO[bloqueo];

  return (
    <>
      <div className="mesa-barra" role="toolbar" aria-label="Mesa">
        <button
          type="button"
          className="mesa-esquina mesa-esquina--sup-izq"
          onClick={() => setVista(mio ? "mio" : "identificar")}
        >
          {miAsiento ? `👤 ${miAsiento.jugador}` : "👤 ¿Quién eres?"}
        </button>
        <div className="mesa-esquina mesa-esquina--sup-der">
          <button type="button" onClick={() => setVista("gestionar")}>
            ⚙️ Gestionar
          </button>
          <button
            type="button"
            className="mesa-boton-icono"
            aria-label="Fondo de la mesa"
            onClick={() => setVista("fondo")}
          >
            👕
          </button>
        </div>
        <div className="mesa-esquina mesa-esquina--inf-izq">
          <button
            type="button"
            aria-label="Ver los puntos de esta partida"
            onClick={() => setPuntosAbierto(true)}
          >
            📊 Puntos
          </button>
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
            <button
              type="button"
              onClick={() => {
                // La mano también: si su lectura falló, 🔄 la repite aunque
                // la mesa no haya cambiado.
                if (automatica) setReintentoMano((n) => n + 1);
                void recargar();
              }}
              aria-label="Recargar la mesa"
            >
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
      {puntosAbierto && (
        <PuntosModal
          numJugadores={mesa.asientos.length}
          obtenerSistema={sistemaDeLaMesa}
          onCerrar={cerrarPuntos}
        />
      )}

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
                  : vista === "mio" && tocaRol
                    ? "Elige tu rol"
                    : vista === "mio"
                      ? `Tu personaje${miAsiento ? ` · ${miAsiento.jugador}` : ""}`
                      : vista === "fondo"
                        ? "Fondo de la mesa"
                        : "Gestionar mesa"}
              </h2>
              <button type="button" onClick={() => setVista(null)} aria-label="Cerrar">
                ✕
              </button>
            </header>
            {/* Con el carrusel, cada línea se le quita a la carta: sin nivel. */}
            {/* El fondo es de este móvil: el nivel de la partida no le dice nada. */}
            {!(vista === "mio" && conCarrusel) && vista !== "fondo" && (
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
                {libres.length === 0 ? (
                  <p>Todos los jugadores ya se han identificado.</p>
                ) : (
                  /*
                   * Todos los asientos, cada uno siempre en su hueco: los que
                   * ya han entrado se quedan en gris y no se pueden pulsar. Si
                   * desaparecieran, los botones se correrían mientras otro va
                   * a tocar el suyo (ver asientosParaIdentificarse).
                   */
                  <ul className="mesa-hoja-lista">
                    {asientosParaIdentificarse(mesa).map(({ asiento: a, libre }) => (
                      <li key={a.posicion}>
                        {libre ? (
                          <button
                            type="button"
                            disabled={ocupado}
                            onClick={() => void identificarme(a)}
                          >
                            {a.posicion === mesa.rey ? "👑 " : ""}
                            {a.jugador}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="mesa-hoja-jugador--dentro"
                            disabled
                            aria-label={`${a.jugador} ya ha entrado`}
                          >
                            {a.posicion === mesa.rey ? "👑 " : ""}
                            {a.jugador}
                          </button>
                        )}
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
                {tocaRol ? (
                  /*
                   * Primero el rol (obligatorio, el que te ha tocado offline),
                   * luego el personaje. Un toque lo pone. La BD lo valida contra
                   * el reparto de la mesa; si lo rechaza, su mensaje sale arriba
                   * y no se puede seguir: o era otra carta de rol, o alguien
                   * puso uno que no era y el host tiene que reiniciar la mesa.
                   */
                  <>
                    <div className="mesa-rol-cartas">
                      {IMAGEN_CARTA_ROL.map(({ rol, imagen }) => (
                        <button
                          key={rol}
                          type="button"
                          className="mesa-rol-carta"
                          disabled={ocupado}
                          aria-label={NOMBRE_ROL[rol]}
                          onClick={() => {
                            setError(null);
                            void ponerMiRol(rol);
                          }}
                        >
                          <img src={urlPublica(imagen)} alt="" />
                          <span aria-hidden="true">{NOMBRE_ROL[rol]}</span>
                        </button>
                      ))}
                    </div>
                    <p className="mesa-rol-nota">
                      {automatica
                        ? "Nadie verá tu rol, tampoco tú, y no se puede cambiar. Decide cuántos personajes te tocan y sirve para apuntar la partida al final."
                        : "Nadie verá tu rol, tampoco tú, y no se puede cambiar: sólo sirve para apuntar la partida al final."}
                    </p>
                    {rolRechazado && <p className="mesa-hoja-aviso">{AVISO_ROL_RECHAZADO}</p>}
                  </>
                ) : (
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
                              onClick={() => abrirFichaDesdeHoja(cartaRey.personaje.excelId)}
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
                    {automatica ? (
                      /*
                        El carrusel sólo con la mano Y la lista de personajes:
                        sin la lista, sus cartas no se pueden pintar y el
                        carrusel diría que no te ha tocado ninguna.
                      */
                      mano === null ? (
                        errorMano ? (
                          <div className="mesa-hoja-aviso" role="alert">
                            <p>No se han podido cargar tus personajes: {errorMano}</p>
                            <button
                              type="button"
                              className="mesa-hoja-secundario"
                              onClick={() => setReintentoMano((n) => n + 1)}
                            >
                              Reintentar
                            </button>
                          </div>
                        ) : (
                          <p className="mesa-hoja-estado">Cargando tus personajes…</p>
                        )
                      ) : personajes === null ? (
                        errorCatalogo ? (
                          <div className="mesa-hoja-aviso" role="alert">
                            {/* El porqué ya lo dice el aviso de arriba de la Mesa. */}
                            <p>Sin la lista de personajes no se pueden enseñar tus cartas.</p>
                            <button
                              type="button"
                              className="mesa-hoja-secundario"
                              onClick={onReintentarCatalogo}
                            >
                              Reintentar
                            </button>
                          </div>
                        ) : (
                          <p className="mesa-hoja-estado">Cargando la lista de personajes…</p>
                        )
                      ) : cartasMano.length === 0 && cartasEnMano > 0 ? (
                        <p className="mesa-hoja-aviso">
                          Las cartas que te han tocado no están en la lista de personajes de
                          este móvil. Recarga la página; si sigue igual, avisa al host.
                        </p>
                      ) : (
                        <>
                          {cartasMano.length < cartasEnMano && (
                            <p className="mesa-hoja-aviso">
                              {cartasEnMano - cartasMano.length === 1
                                ? "Una de tus cartas no está"
                                : `${cartasEnMano - cartasMano.length} de tus cartas no están`}{" "}
                              en la lista de personajes de este móvil. Recarga la página para
                              verlas.
                            </p>
                          )}
                          <CarruselMano
                            cartas={cartasMano}
                            elegida={mio.excelId}
                            inicial={cartaCarrusel ?? mio.excelId}
                            bloqueo={textoBloqueo}
                            ocupado={ocupado}
                            ocultas={ocultas}
                            onElegir={(excelId) => void elegirMiCarta(excelId)}
                            onAbrirFicha={abrirFichaDesdeHoja}
                            onOcultar={(excelId) =>
                              setOcultas((o) => (o.includes(excelId) ? o : [...o, excelId]))
                            }
                            onMostrarOcultas={() => setOcultas([])}
                          />
                        </>
                      )
                    ) : (
                      <>
                        {mazoDeMesa.desconocido && (
                          <p className="mesa-hoja-aviso">
                            El mazo de esta mesa ({mesa.impreso}) no está en la lista de
                            personajes de este móvil: recarga la página. Mientras, salen
                            todos.
                          </p>
                        )}
                        <div className="mesa-hoja-selector">
                          {/*
                            Las cartas del mazo de la mesa: las mismas que el
                            modal de Ranking y el reparto (../data/mazos.ts).
                            cartasDelMazo devuelve siempre el mismo array, y las
                            sugerencias se guardan en caché por su identidad.
                            El catálogo entero, para resolver la carta ya
                            elegida.
                          */}
                          <SelectorPersonaje
                            personajes={personajes ? cartasDelMazo(personajes, mazoDeMesa.mazo) : null}
                            catalogo={personajes}
                            nivel={mesa.nivel}
                            valor={miCarta?.personaje.nombre ?? null}
                            excelId={mio.excelId}
                            onChange={(excelId) => void elegirMiCarta(excelId)}
                            disabled={ocupado || bloqueo !== null}
                            sinVaciar
                            ariaLabel={`Personaje de ${miAsiento.jugador}`}
                          />
                        </div>
                        {/*
                          Con el carrusel no hay línea de estado (decisión del
                          cliente): el bloqueo lo dice el propio carrusel.
                        */}
                        <p className="mesa-hoja-estado">
                          {textoBloqueo ??
                            (mesa.fase === "revelada"
                              ? "La mesa ya está revelada. Si te has equivocado de personaje, puedes cambiarlo: todos verán el nuevo."
                              : mesa.rey === mio.posicion
                                ? esCorreccion(mesa, mio.posicion)
                                  ? "Eres el rey: tu personaje ya se ve. Si te has equivocado, puedes cambiarlo."
                                  : "Eres el rey: eliges primero, y tu personaje se ve en cuanto lo eliges."
                                : `Esperando a que elijan todos (${listos}/${mesa.asientos.length}).`)}
                        </p>
                      </>
                    )}
                    {/*
                      Con la mesa revelada la dinastía ya no se elige: se
                      enseña la de la mesa (la que ven todos), aunque este
                      móvil no la recuerde. Un híbrido, en cambio, la cambia
                      con los botones activos (controles.cambioDinastia).
                    */}
                    {controles.pedirDinastia && (
                      <SelectorDinastia
                        opciones={controles.cambioDinastia ?? opcionesDeMiDinastia}
                        dinastiaCarta={claveDinastia(miCarta?.personaje.dinastia)}
                        valor={controles.dinastiaBloqueada ? miDinastia : mio.dinastia}
                        deshabilitado={
                          ocupado ||
                          (controles.dinastiaBloqueada && controles.cambioDinastia === null)
                        }
                        onElegir={(d) => void elegirMiDinastia(d)}
                      />
                    )}
                    {controles.pedirDinastia && !controles.dinastiaBloqueada && mio.dinastia === null && (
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
                  </>
                )}
                {/* Con el carrusel no hay "Ver ficha": tocar la carta ya la abre. */}
                <div className="mesa-hoja-acciones">
                  {!tocaRol && !automatica && miCarta && (
                    <button type="button" onClick={() => abrirFichaDesdeHoja(miCarta.personaje.excelId)}>
                      Ver ficha
                    </button>
                  )}
                  <button type="button" disabled={ocupado} onClick={() => void cambiarDeJugador()}>
                    No soy {miAsiento.jugador}
                  </button>
                </div>
              </>
            )}

            {vista === "fondo" && <SelectorFondo fondo={fondo} onElegir={onElegirFondo} />}
            {vista === "gestionar" && (
              <label className="mesa-opcion-switch">
                <input
                  type="checkbox"
                  role="switch"
                  checked={mostrarDinastias}
                  onChange={(e) => onCambiarMostrarDinastias(e.target.checked)}
                />
                Mostrar la dinastía
              </label>
            )}
            {/* En iPhone (y donde el navegador no la permita) no sale. */}
            {vista === "gestionar" && pantallaCompleta.soportada && (
              <label className="mesa-opcion-switch">
                <input
                  type="checkbox"
                  role="switch"
                  checked={pantallaCompleta.activa}
                  onChange={pantallaCompleta.alternar}
                />
                Pantalla completa
              </label>
            )}
            {/* La duración es de la mesa: cambia en todos los móviles. */}
            {vista === "gestionar" && (
              <label className="mesa-opcion-temporizador">
                Temporizador
                <select
                  value={mesa.temporizador.duracionS}
                  disabled={ocupado}
                  onChange={(e) => {
                    const segundos = Number(e.target.value);
                    void ejecutar(() => ponerTemporizador(mesa.id, segundos));
                  }}
                >
                  {opcionesTemporizador(mesa.temporizador.duracionS).map((s) => (
                    <option key={s} value={s}>
                      {s} s
                    </option>
                  ))}
                </select>
              </label>
            )}
            {vista === "gestionar" && (
              <GestionarMesa
                mesa={mesa}
                personajes={personajes}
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
