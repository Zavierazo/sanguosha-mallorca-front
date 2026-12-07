import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { Personaje } from "../data";
import { cargarPersonajes } from "../data/catalogo";
import { isSupabaseConfigured } from "../supabase/client";
import {
  crearSearchFicha,
  leerCarruselDeEstado,
  leerExcelIdFicha,
  quitarExcelIdFicha,
  siguienteEnCarrusel,
  siguienteExcelIdFicha,
} from "./mesa";
import { asientosParaPintar, leerIdMesa } from "./estadoMesa";
import { guardarEstadoPanel, leerEstadoPanel } from "./estadoPanel";
import { useMesaCompartida } from "./useMesaCompartida";
import PanelMesaCompartida from "./PanelMesaCompartida";
import { buscarFondo, escribirFondo, leerFondo, urlFondo } from "./fondos";
import { useHorizontal } from "./useHorizontal";
import { usePantallaCompleta } from "./usePantallaCompleta";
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
  // Aquí y no en TableroMesa: abrir una ficha desmonta el tablero y no debe
  // sacar de la pantalla completa (ver usePantallaCompleta.ts).
  const pantallaCompleta = usePantallaCompleta();
  /*
   * `/mesa` sólo funciona con `?m=<uuid>`: la Mesa compartida, guardada en la
   * BD y al día en vivo (estadoMesa.ts, BD/migration/pg/27), que se crea en el
   * paso «Mesa de la ronda» de Ranking. Además puede llevar `?ficha=<excelId>`, la ficha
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
  const cambiarFondo = useCallback((id: string | null) => {
    setFondoId(id);
    escribirFondo(id);
  }, []);

  /*
   * El catálogo. Si falla (sin red, el tope de 30 s), `cargarPersonajes` no se
   * queda con el fallo, así que Reintentar (aquí arriba o en el carrusel de la
   * mesa automática) lo vuelve a pedir sin recargar la página.
   */
  const [intentoCatalogo, setIntentoCatalogo] = useState(0);
  const reintentarCatalogo = useCallback(() => {
    setErrorCarga("");
    setIntentoCatalogo((n) => n + 1);
  }, []);
  useEffect(() => {
    let activa = true;
    cargarPersonajes()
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
  }, [intentoCatalogo]);

  const personajesPorExcelId = useMemo(
    () => new Map(personajes?.map((personaje) => [personaje.excelId, personaje]) ?? []),
    [personajes]
  );
  const ficha = excelIdSeleccionado === null
    ? undefined
    : personajesPorExcelId.get(excelIdSeleccionado);
  /*
   * "Siguiente". Con la ficha abierta desde el carrusel de la mesa automática
   * (`carrusel` en el estado de la navegación, con la carta abierta dentro),
   * recorre esas cartas en bucle; si no, los asientos de la mesa.
   */
  const carrusel = useMemo(() => leerCarruselDeEstado(estadoNavegacion), [estadoNavegacion]);
  const siguiente = useMemo((): { excelId: number; porCarrusel: boolean } | null => {
    if (excelIdSeleccionado === null) return null;
    if (carrusel?.includes(excelIdSeleccionado)) {
      const excelId = siguienteEnCarrusel(carrusel, excelIdSeleccionado);
      return excelId === null ? null : { excelId, porCarrusel: true };
    }
    const excelId = asientos ? siguienteExcelIdFicha(asientos, excelIdSeleccionado) : null;
    return excelId === null ? null : { excelId, porCarrusel: false };
  }, [asientos, carrusel, excelIdSeleccionado]);

  const irAlSiguientePersonaje = useCallback(() => {
    if (siguiente === null) return;
    if (siguiente.porCarrusel && idMesa) {
      // Al volver, el carrusel se centra en la última carta vista. Se parte de
      // lo que guardó el panel para no perder la hoja ni las ocultas.
      const guardado = leerEstadoPanel(idMesa);
      if (guardado) guardarEstadoPanel({ ...guardado, carta: siguiente.excelId });
    }
    navigate(
      {
        pathname: location.pathname,
        search: crearSearchFicha(location.search, siguiente.excelId),
      },
      {
        replace: true,
        state: siguiente.porCarrusel ? { desdeMesa: true, carrusel } : { desdeMesa: true },
      }
    );
  }, [carrusel, idMesa, siguiente, location.pathname, location.search, navigate]);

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
          No se pudo cargar el catálogo de personajes: {errorCarga}{" "}
          <button type="button" onClick={reintentarCatalogo}>
            Reintentar
          </button>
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
          errorLectura={compartida.error}
          errorCatalogo={errorCarga || null}
          onReintentarCatalogo={reintentarCatalogo}
          abrirFicha={(excelId, carrusel) =>
            navigate(
              {
                pathname: location.pathname,
                search: crearSearchFicha(location.search, excelId),
              },
              { state: carrusel ? { desdeMesa: true, carrusel } : { desdeMesa: true } }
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
          pantallaCompleta={pantallaCompleta}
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
          haySiguiente={siguiente !== null}
          onSiguiente={irAlSiguientePersonaje}
        />
      )}
    </main>
  );
}
