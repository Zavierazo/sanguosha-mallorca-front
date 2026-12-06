import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { Personaje } from "../data";
import { isSupabaseConfigured } from "../supabase/client";
import {
  crearSearchFicha,
  leerExcelIdFicha,
  quitarExcelIdFicha,
  siguienteExcelIdFicha,
} from "./mesa";
import {
  asientosParaPintar,
  conYo,
  leerIdMesa,
  leerYoDeUrl,
  type MiAsiento,
} from "./estadoMesa";
import { useMesaCompartida } from "./useMesaCompartida";
import PanelMesaCompartida from "./PanelMesaCompartida";
import type { MiRolMesa } from "./RepartoAutomatico";
import { buscarFondo, escribirFondo, leerFondo, urlFondo } from "./fondos";
import { useHorizontal } from "./useHorizontal";
import { escribirIndiceTamano, leerIndiceTamano } from "./tamanoFicha";
import TableroMesa from "./TableroMesa";
import FichaPersonaje, { type PanelFicha } from "./FichaPersonaje";
import "./Mesa.css";

/**
 * La pantalla `/mesa`: la mesa compartida de una ronda (`?m=`) y, con
 * `?ficha=`, la ficha de un personaje. Aquí vive el estado de las dos vistas;
 * TableroMesa y FichaPersonaje sólo pintan.
 */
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
  const excelIdSiguiente = useMemo(
    () =>
      asientos && excelIdSeleccionado !== null
        ? siguienteExcelIdFicha(asientos, excelIdSeleccionado)
        : null,
    [asientos, excelIdSeleccionado]
  );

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

  // Con una ficha abierta, Escape es de la ficha (efecto de arriba): si este
  // también actuara, un solo Escape cerraría la ficha y, por detrás, el menú.
  // El menú sigue abierto al volver a la mesa, como lo dejó el usuario. El
  // Deck (MazoModal) se queda su Escape antes de que llegue aquí.
  useEffect(() => {
    if (!selectorPerspectivaAbierto || excelIdSeleccionado !== null) return;
    const cerrarConEscape = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setSelectorPerspectivaAbierto(false);
    };
    window.addEventListener("keydown", cerrarConEscape);
    return () => window.removeEventListener("keydown", cerrarConEscape);
  }, [selectorPerspectivaAbierto, excelIdSeleccionado]);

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
              {/* Sin las variables de Supabase reintentar no arregla nada. */}
              {isSupabaseConfigured && (
                <button type="button" onClick={() => void compartida.recargar()}>
                  Reintentar
                </button>
              )}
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
        <TableroMesa
          asientos={asientos}
          personajes={personajes}
          personajesPorExcelId={personajesPorExcelId}
          conFondo={Boolean(fondo)}
          horizontal={horizontal}
          jugadorPerspectiva={jugadorPerspectiva}
          setJugadorPerspectiva={setJugadorPerspectiva}
          selectorPerspectivaAbierto={selectorPerspectivaAbierto}
          setSelectorPerspectivaAbierto={setSelectorPerspectivaAbierto}
          miRol={miRol}
          fase={compartida.mesa ? compartida.mesa.fase : null}
          onAbrirFicha={(excelId) => {
            navigate(
              {
                pathname: location.pathname,
                search: crearSearchFicha(location.search, excelId),
              },
              { state: { desdeMesa: true } }
            );
            setPanelFicha(null);
          }}
        />
      ) : (
        <FichaPersonaje
          ficha={ficha}
          cargando={personajes === null}
          panelFicha={panelFicha}
          setPanelFicha={setPanelFicha}
          menuInformacionVisible={menuInformacionVisible}
          setMenuInformacionVisible={setMenuInformacionVisible}
          ilustracionAmpliada={ilustracionAmpliada}
          setIlustracionAmpliada={setIlustracionAmpliada}
          indiceTamano={indiceTamano}
          setIndiceTamano={setIndiceTamano}
          haySiguiente={excelIdSiguiente !== null}
          onSiguiente={irAlSiguientePersonaje}
        />
      )}
    </main>
  );
}
