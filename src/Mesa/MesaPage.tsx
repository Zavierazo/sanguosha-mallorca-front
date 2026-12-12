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
  anteriorEnCarrusel,
  anteriorExcelIdFicha,
  crearSearchFicha,
  leerCarruselDeEstado,
  leerExcelIdFicha,
  quitarExcelIdFicha,
  siguienteEnCarrusel,
  siguienteExcelIdFicha,
} from "./mesa";
import {
  asientosParaPintar,
  indicePerspectivaDe,
  leerIdMesa,
  leerMiAsiento,
} from "./estadoMesa";
import { guardarEstadoPanel, leerEstadoPanel } from "./estadoPanel";
import { useMesaCompartida } from "./useMesaCompartida";
import PanelMesaCompartida from "./PanelMesaCompartida";
import { buscarFondo, urlFondo } from "./fondos";
import { useFondoMesa } from "./useFondoMesa";
import { escribirMostrarDinastias, leerMostrarDinastias } from "./dinastias";
import { useHorizontal } from "./useHorizontal";
import { usePantallaCompleta } from "./usePantallaCompleta";
import { useTemporizador } from "./useTemporizador";
import TemporizadorMesa from "./TemporizadorMesa";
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
  // Aquí y no en el panel (el interruptor de Gestionar): abrir una ficha
  // desmonta el panel y no debe sacar de la pantalla completa (ver
  // usePantallaCompleta.ts).
  const pantallaCompleta = usePantallaCompleta();
  /*
   * `/mesa` sólo funciona con `?m=<uuid>`: la Mesa compartida, guardada en la
   * BD y al día en vivo (estadoMesa.ts, BD/migration/pg/27), que se crea en el
   * paso «Mesa de la ronda» de Ranking. Además puede llevar `?ficha=<excelId>`, la ficha
   * abierta, para que atrás/adelante del navegador funcionen.
   */
  const idMesa = leerIdMesa(location.search);
  const compartida = useMesaCompartida(idMesa);
  // Aquí y no en el tablero: con la ficha abierta la cuenta sigue y el
  // pitido suena (ver useTemporizador.ts).
  const temporizador = useTemporizador(
    compartida.mesa,
    compartida.desfaseMs,
    compartida.recargar
  );
  const asientos = useMemo(
    () => (compartida.mesa ? asientosParaPintar(compartida.mesa) : null),
    [compartida.mesa]
  );
  /*
   * La mesa se mira desde el asiento de este móvil (abajo); sin identidad, con
   * el rey arriba. La identidad la lleva PanelMesaCompartida, que avisa de cada
   * cambio; el valor inicial se lee aquí de `mesaIdentidad-v1` para que, al
   * recargar o al volver de una ficha (que desmonta el panel), la mesa ya
   * salga girada.
   */
  const [miPosicion, setMiPosicion] = useState<number | null>(() =>
    idMesa ? leerMiAsiento(idMesa)?.posicion ?? null : null
  );
  const indicePerspectiva = useMemo(
    () => (compartida.mesa ? indicePerspectivaDe(compartida.mesa, miPosicion) : null),
    [compartida.mesa, miPosicion]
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
  const desdeEstadisticas = estadoNavegacion?.desdeEstadisticas === true;
  const desdeMesa = estadoNavegacion?.desdeMesa === true || desdeEstadisticas;
  /*
   * El texto del botón de volver de la ficha: "Mesa" si vuelve a la mesa
   * (abierta desde ella o con `?m=` en un enlace pegado), "Volver" si vuelve
   * a Estadísticas o, sin mesa, a Ranking.
   */
  const textoVolver = desdeEstadisticas || !idMesa ? "Volver" : "Mesa";
  const [personajes, setPersonajes] = useState<Personaje[] | null>(null);
  const [errorCarga, setErrorCarga] = useState("");
  const [panelFicha, setPanelFicha] = useState<PanelFicha | null>(null);
  const [menuInformacionVisible, setMenuInformacionVisible] = useState(false);
  const [indiceTamano, setIndiceTamano] = useState(leerIndiceTamano);
  const [ilustracionAmpliada, setIlustracionAmpliada] = useState(false);
  // Aquí y no en el panel: una descarga en curso sigue al abrir una ficha.
  const fondoMesa = useFondoMesa();
  const [mostrarDinastias, setMostrarDinastias] = useState(leerMostrarDinastias);
  const cambiarMostrarDinastias = useCallback((mostrar: boolean) => {
    setMostrarDinastias(mostrar);
    escribirMostrarDinastias(mostrar);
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
              : "No se pudo cargar la lista de personajes."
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
   * "Siguiente" y "Anterior". Con la ficha abierta desde el carrusel de la
   * mesa automática (`carrusel` en el estado de la navegación, con la carta
   * abierta dentro), recorren esas cartas en bucle; si no, los asientos de la
   * mesa. Los dos recorren en círculo, así que existen a la vez.
   */
  const carrusel = useMemo(() => leerCarruselDeEstado(estadoNavegacion), [estadoNavegacion]);
  const destinoFicha = useCallback(
    (sentido: "siguiente" | "anterior"): { excelId: number; porCarrusel: boolean } | null => {
      if (excelIdSeleccionado === null) return null;
      if (carrusel?.includes(excelIdSeleccionado)) {
        const excelId = (sentido === "siguiente" ? siguienteEnCarrusel : anteriorEnCarrusel)(
          carrusel,
          excelIdSeleccionado
        );
        return excelId === null ? null : { excelId, porCarrusel: true };
      }
      if (!asientos) return null;
      const excelId = (sentido === "siguiente" ? siguienteExcelIdFicha : anteriorExcelIdFicha)(
        asientos,
        excelIdSeleccionado
      );
      return excelId === null ? null : { excelId, porCarrusel: false };
    },
    [asientos, carrusel, excelIdSeleccionado]
  );
  const siguiente = useMemo(() => destinoFicha("siguiente"), [destinoFicha]);
  const anterior = useMemo(() => destinoFicha("anterior"), [destinoFicha]);

  const irAPersonaje = useCallback(
    (destino: { excelId: number; porCarrusel: boolean } | null) => {
      if (destino === null) return;
      if (destino.porCarrusel && idMesa) {
        // Al volver, el carrusel se centra en la última carta vista. Se parte de
        // lo que guardó el panel para no perder la hoja ni las ocultas.
        const guardado = leerEstadoPanel(idMesa);
        if (guardado) guardarEstadoPanel({ ...guardado, carta: destino.excelId });
      }
      navigate(
        {
          pathname: location.pathname,
          search: crearSearchFicha(location.search, destino.excelId),
        },
        {
          replace: true,
          state: destino.porCarrusel ? { desdeMesa: true, carrusel } : { desdeMesa: true },
        }
      );
    },
    [carrusel, idMesa, location.pathname, location.search, navigate]
  );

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
  const fondo = excelIdSeleccionado === null ? buscarFondo(fondoMesa.fondoId) : null;

  return (
    <main
      className={`mesa-page${fondo ? " mesa-page--con-fondo" : ""}`}
      style={fondo ? { backgroundImage: `url("${urlFondo(fondo)}")` } : undefined}
    >
      {errorCarga && (
        <p className="mesa-error" role="alert">
          {/* El mensaje ya dice qué ha fallado (../data/catalogo.ts). */}
          {errorCarga}{" "}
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
          fondo={fondoMesa}
          onElegirFondo={fondoMesa.elegir}
          mostrarDinastias={mostrarDinastias}
          onCambiarMostrarDinastias={cambiarMostrarDinastias}
          pantallaCompleta={pantallaCompleta}
          errorLectura={compartida.error}
          errorCatalogo={errorCarga || null}
          onReintentarCatalogo={reintentarCatalogo}
          onCambiarMiPosicion={setMiPosicion}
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
          mostrarDinastias={mostrarDinastias}
          horizontal={horizontal}
          indicePerspectiva={indicePerspectiva}
          temporizador={
            compartida.mesa && (
              <TemporizadorMesa
                estado={temporizador.estado}
                ahora={temporizador.ahora}
                error={temporizador.error}
                horizontal={horizontal}
                onMover={temporizador.mover}
              />
            )
          }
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
          onSiguiente={() => irAPersonaje(siguiente)}
          hayAnterior={anterior !== null}
          onAnterior={() => irAPersonaje(anterior)}
          textoVolver={textoVolver}
          onVolver={volverAMesa}
        />
      )}
    </main>
  );
}
