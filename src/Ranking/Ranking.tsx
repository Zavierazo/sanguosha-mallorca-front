import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Navbar from "../Navbar";
import Modal from "react-modal";
import RankingModal from "../RankingModal";
import { guardarJuntas, useLocalStorage } from "./useLocalStorage";
import { claveDeMesa, indiceTorneosPorMesa } from "./torneosDeMesa";
import GuardarPartida from "./GuardarPartida";
import SesionOrganizador from "./SesionOrganizador";
import RawData from "./RawData";
import { vistaGuardar } from "./vistaGuardar";
import ImportarRawData from "./ImportarRawData";
import { useAuth } from "../supabase/useAuth";
import { formatRawData, type RawDataPartida } from "./formatoRawData";
import {
  filasRawData,
  gameScoreVacio,
  limpiarImportadas,
  marcarGuardadas,
  playerScoreVacio,
  puntuacionesDesdeRawData,
  rondaGuardada,
} from "./rawDataPantalla";
import { NIVELES_PARTIDA } from "./niveles";
import {
  calcularAvisoNivel,
  indiceNiveles,
  nivelAutomaticoMesa,
  valoresInicialesRonda,
  valoresParaModal,
} from "./datosRonda";
import {
  baseDeRonda,
  cerrado,
  escribirBorradores,
  firmaMesa,
  leerBorradores,
  rondaAReabrir,
} from "../RankingModal/borrador";
import {
  buildFilas,
  datosDePartidas,
  emparejarFilas,
  muertosDeFilas,
  personajesSinResolver,
  type CrearTorneoResultado,
} from "../supabase/crearTorneo";
import Stepper from "@mui/material/Stepper";
import Step from "@mui/material/Step";
import StepButton from "@mui/material/StepButton";
import StepContent from "@mui/material/StepContent";
import MesaDeRonda from "./MesaDeRonda";
import { mazoEfectivo } from "../data/mazos";
import {
  claveEleccion,
  eleccionDelPaso,
  esUltimaRonda,
  leerEleccionGuardada,
  mesaVigente,
  PASO_GUARDAR,
  pasoInicial,
  pasoTrasEnviar,
  reyPorDefecto,
  siguienteRondaSinEnviar,
  type DestinoTrasRonda,
  type EleccionMesa,
  type EleccionMesaGuardada,
  type MesasPorRonda,
  type Paso,
} from "./mesaRonda";
import {
  datos,
  describeError,
  type Personaje,
  type PlayerLevel,
} from "../data";
import { cargarPersonajes } from "../data/catalogo";
import type { GameScore, PlayerScore, TournamentData } from "./tipos";
import {
  escribirCacheJugadores,
  leerCacheJugadores,
  MESES_ACTIVIDAD,
  opcionesJugadores,
  type CacheJugadores,
} from "./cacheJugadores";
import { ordenDelTorneo, reordenarPorNombre, rondasDeTorneo } from "./continuarTorneo";
import PasoJugadores from "./PasoJugadores";
import TablaPuntuaciones from "./TablaPuntuaciones";
import ErrorDatosRanking from "./ErrorDatosRanking";
import { despuesDePintar } from "../ui/despuesDePintar";
import {
  REGLAS_ACTUALES,
  reglasDe,
  SISTEMA_ACTUAL,
  SISTEMAS_CON_REGLAS,
} from "../RankingModal/sistemas";
import {
  CLAVE_TORNEO_CONTINUADO,
  leerTorneoContinuado,
  torneoContinuado as torneoContinuadoDe,
  type TorneoContinuado,
} from "./torneoContinuado";

/*
 * El sistema de puntuación (`torneo.scoring_system`) con el que se calculan
 * los puntos de la partida: el del torneo que se continúa o, en un torneo
 * nuevo, el actual (../RankingModal/sistemas.ts). `crear_torneo` exige que
 * coincida con el del torneo al continuarlo.
 */

/*
 * Las tres claves de la partida en curso que sólo tienen sentido juntas: la
 * mesa, las puntuaciones de cada jugador y los datos de cada ronda (se leen
 * por el mismo índice). Se escriben siempre con `guardarJuntas`, nunca con un
 * setter suelto: así, si el navegador no deja guardar, no queda una a medias.
 *
 * Las tres cambian juntas de versión cuando cambia la forma de lo guardado
 * (./tipos.ts). Lo de una versión anterior se abandona sin convertir: se
 * publica con la web en mantenimiento, sin partidas a medias.
 */
const CLAVE_JUGADORES = "playerChoice-v2";
const CLAVE_PUNTUACIONES = "playerScore-v5";
const CLAVE_RONDAS = "gameScore-v5";

const MENSAJE_SIN_ALMACENAMIENTO =
  "No se ha podido guardar en este navegador (almacenamiento lleno o bloqueado): la pantalla no ha cambiado.";

/*
 * El nivel y el ranked se eligen en el modal de cada ronda y viven en
 * `GameScore.nivel` / `GameScore.isRanked` (ver ./datosRonda.ts). Los niveles
 * válidos (1..15 y 6.5) están en ./niveles.ts.
 */

/**
 * Fecha de la sesión de juego, en formato ISO.
 *
 * toISOString() da la fecha en UTC, no en hora local: una partida cerrada a la
 * 00:30 en Mallorca (UTC+2) queda fechada el día anterior. Para sesiones de
 * juego nocturnas es justo lo que se quiere, así que se mantiene tal cual
 * estaba. El mismo valor va en el Raw Data y en la inserción directa, así que
 * las dos fechan la partida igual.
 */
function fechaDeHoy(): string {
  return new Date().toISOString().split("T")[0];
}

/**
 * El paso del asistente tras cargar un Raw Data: guardar si trae rondas
 * jugadas (lo normal: revisar y guardar) o, si no, la mesa de la primera.
 */
function pasoTrasImportar(scores: PlayerScore[][]): Paso {
  return scores.some((r) => r?.some((p) => p?.role)) ? PASO_GUARDAR : 2;
}

Modal.setAppElement("#root");

const Ranking = () => {
  /*
   * Una única instancia de useAuth() para toda la pantalla. La comparten la
   * cabecera (SesionOrganizador), el bloque de guardar (GuardarPartida) y el
   * paso de la mesa (MesaDeRonda, que la publica en Telegram). Elevarla aquí
   * evita varias suscripciones a la sesión y varias llamadas a
   * soy_organizador(); no se usa un contexto porque los consumidores son
   * hijos directos.
   */
  const auth = useAuth();

  /*
   * Qué enseña el paso Guardar: al organizador, guardar en la BD (y el texto
   * plegado); a los demás, el texto para pasárselo a uno (./vistaGuardar.ts).
   * Se recalcula en cada render: salir de la sesión no recarga la página.
   */
  const vista = vistaGuardar(auth);

  /**
   * "Mostrar todos los jugadores" del paso de jugadores. No se guarda (decisión
   * del cliente): cada visita empieza con los de los últimos MESES_ACTIVIDAD.
   */
  const [mostrarTodos, setMostrarTodos] = useState<boolean>(false);

  /**
   * De dónde sale la lista del selector: la copia guardada, o null si no hay.
   *
   * Se inicializa leyendo el navegador, así que en un arranque normal el selector
   * ya nace con la lista de la última sesión y no con la del bundle. Se actualiza
   * en cada lectura correcta.
   */
  const [cacheJugadores, setCacheJugadores] = useState<CacheJugadores | null>(
    () => leerCacheJugadores()
  );

  /**
   * Las opciones del selector, derivadas y no estado (ver `opcionesJugadores`
   * en ./cacheJugadores.ts: el filtro de meses y por qué la semilla no se
   * filtra).
   */
  const playerOptions = useMemo(
    () => opcionesJugadores(cacheJugadores, mostrarTodos ? null : MESES_ACTIVIDAD),
    [cacheJugadores, mostrarTodos]
  );

  /**
   * El fallo de la última lectura, o null. Es lo que dispara el aviso de error.
   */
  const [errorDatos, setErrorDatos] = useState<string | null>(null);
  /**
   * El catálogo de personajes (de characters.xlsm, convertido al compilar: ver
   * ../data/catalogo.ts), o null mientras no haya llegado.
   *
   * Va aparte del `Promise.all` de `refrescarDatos` a propósito: es un dato opcional (el
   * personaje se puede dejar en blanco), y si su lectura falla no tiene que
   * tumbar niveles y torneos, que sí son necesarios para guardar. Sin catálogo
   * el campo del modal sale deshabilitado y lo dice.
   *
   * Se pide al montar y otra vez con cada Reintentar del aviso rojo: si la
   * primera descarga falló (sin red, o el tope de 30 s), así se reintenta sin
   * recargar la página. Si ya está cargado no cuesta nada: `cargarPersonajes`
   * devuelve el de la pestaña.
   */
  const [personajes, setPersonajes] = useState<Personaje[] | null>(null);
  /**
   * La última descarga del catálogo falló (y no hay otra en curso). Lo usa el
   * panel de importar Raw Data, que espera a la lista para no perder los
   * personajes del texto: así sabe cuándo dejar de esperar y ofrecer
   * reintentar o cargar sin ellos.
   */
  const [catalogoFallido, setCatalogoFallido] = useState<boolean>(false);
  const montado = useRef(false);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);
  const cargarCatalogo = useCallback(() => {
    setCatalogoFallido(false);
    cargarPersonajes()
      .then((lista) => {
        if (montado.current) setPersonajes(lista);
      })
      .catch((error) => {
        console.error("No se ha podido cargar el catálogo de personajes:", error);
        if (montado.current) setCatalogoFallido(true);
      });
  }, []);

  /**
   * Recarga jugadores, niveles y torneos (y reintenta el catálogo).
   *
   * Las tres consultas son independientes, así que van en paralelo. Cada una
   * reintenta por su cuenta (ver src/data/index.ts); si alguna acaba fallando,
   * `Promise.all` rechaza y se enseña el aviso con el botón de reintentar. No se
   * aplican resultados parciales a propósito: media pantalla con datos nuevos y
   * media con los viejos es difícil de interpretar cuando lo que se va a hacer
   * con ellos es guardar puntuaciones.
   */
  const refrescarDatos = useCallback(async () => {
    setActualizando(true);
    cargarCatalogo();

    try {
      const [actividad, niveles, torneos] = await Promise.all([
        datos.fetchPlayerActivity(),
        datos.fetchPlayerLevels(),
        datos.fetchTournaments(),
      ]);

      // Una respuesta vacía no pisa la copia anterior: sería cambiar una lista
      // buena por un selector vacío. No debería pasar (hay 174 jugadores), pero
      // el precio de la guarda es una línea.
      if (actividad.length > 0) {
        const cache: CacheJugadores = {
          fecha: new Date().toISOString(),
          jugadores: actividad,
        };
        escribirCacheJugadores(cache);
        setCacheJugadores(cache);
      }

      // Por nombre sin mayúsculas, como el citext de la BD (ver indiceNiveles).
      setPlayerLevels(indiceNiveles(niveles));
      setTournamentsData(torneos);

      setErrorDatos(null);
    } catch (error) {
      console.error("No se han podido cargar los datos:", error);
      setErrorDatos(describeError(error));
    } finally {
      setActualizando(false);
    }
    // `fetchPlayerActivity` no recibe el filtro de meses, que se aplica al
    // derivar `playerOptions`: marcar "Mostrar todos los jugadores" no relanza
    // las tres consultas.
  }, [cargarCatalogo]);

  useEffect(() => {
    refrescarDatos();
  }, [refrescarDatos]);

  // Sin setter a propósito: se escriben con `guardarPartidaEnCurso` (ver
  // CLAVE_JUGADORES arriba).
  const [playerChoice] = useLocalStorage<string[]>(CLAVE_JUGADORES, []);
  const [playerScores] = useLocalStorage<PlayerScore[][]>(CLAVE_PUNTUACIONES, []);
  const [gameScores] = useLocalStorage<GameScore[]>(CLAVE_RONDAS, []);
  /*
   * La mesa y las puntuaciones de ahora, para lo que termina después de un
   * `await` (la respuesta de Continue Tournament, el guardado en la BD): el
   * valor del render en que se pulsó puede estar viejo.
   */
  const jugadoresActuales = useRef(playerChoice);
  const puntuacionesActuales = useRef(playerScores);
  useEffect(() => {
    jugadoresActuales.current = playerChoice;
    puntuacionesActuales.current = playerScores;
  }, [playerChoice, playerScores]);

  /**
   * Si la última escritura de la partida en curso falló, el aviso; si no, null.
   * Lo pinta una línea roja encima del asistente.
   */
  const [errorAlmacenamiento, setErrorAlmacenamiento] = useState<string | null>(null);
  /**
   * Escribe juntas las claves de la partida en curso que se pasen (o todas o
   * ninguna: ver `guardarJuntas`). Devuelve si se ha podido; si no, la pantalla
   * no cambia, se avisa, y quien llama no debe tocar el resto del estado.
   */
  const guardarPartidaEnCurso = useCallback(
    (cambios: {
      jugadores?: string[];
      puntuaciones?: PlayerScore[][];
      rondas?: GameScore[];
    }): boolean => {
      const entradas: Array<readonly [string, unknown]> = [];
      if (cambios.jugadores !== undefined) entradas.push([CLAVE_JUGADORES, cambios.jugadores]);
      if (cambios.puntuaciones !== undefined) {
        entradas.push([CLAVE_PUNTUACIONES, cambios.puntuaciones]);
      }
      if (cambios.rondas !== undefined) entradas.push([CLAVE_RONDAS, cambios.rondas]);
      const ok = guardarJuntas(entradas);
      setErrorAlmacenamiento(ok ? null : MENSAJE_SIN_ALMACENAMIENTO);
      return ok;
    },
    []
  );
  const [currentRound, setCurrentRound] = useState<number>(0);
  const [isOpen, setIsOpen] = React.useState(false);
  /**
   * La ronda cuyo modal se está abriendo (el aviso "⏳ Abriendo…"), o null.
   * `aperturaPendiente` cancela la apertura si Ranking se desmonta antes.
   */
  const [abriendoRonda, setAbriendoRonda] = useState<number | null>(null);
  const aperturaPendiente = useRef<(() => void) | null>(null);
  useEffect(() => () => aperturaPendiente.current?.(), []);
  const [gameDescription, setGameDescription] = useLocalStorage<string>(
    "gameDescription-v1",
    ""
  );
  /*
   * El torneo que se continúa y su sistema de puntuación (./torneoContinuado.ts).
   * De él salen el torneo de destino al guardar, el `scoring_system` y las
   * tablas con que puntúa el modal. null: un torneo nuevo, del sistema actual.
   */
  const [torneoContinuadoGuardado, setTorneoContinuado] =
    useLocalStorage<TorneoContinuado | null>(CLAVE_TORNEO_CONTINUADO, null);
  const torneoContinuado = useMemo(
    () => leerTorneoContinuado(torneoContinuadoGuardado),
    [torneoContinuadoGuardado]
  );
  const sistemaPartida = torneoContinuado?.scoringSystem ?? SISTEMA_ACTUAL;
  // `leerTorneoContinuado` sólo da sistemas con reglas: el respaldo no se usa.
  const reglasPartida = reglasDe(sistemaPartida) ?? REGLAS_ACTUALES;
  const [tournamentsData, setTournamentsData] = useState<TournamentData[]>([]);
  const [tournamentCheckMessage, setTournamentCheckMessage] = useState<string>("");
  const [activeTournament, setActiveTournament] = useState<TournamentData | null>(null);
  /** Hay una lectura de jugadores, niveles y torneos en curso (el Reintentar del aviso rojo espera). */
  const [actualizando, setActualizando] = useState<boolean>(false);
  const [originalPlayerOrder, setOriginalPlayerOrder] = useState<string[]>([]);
  const [introductionOrder, setIntroductionOrder] = useState<string[]>([]);
  const [hasBeenRandomized, setHasBeenRandomized] = useState<boolean>(false);
  const [playerLevels, setPlayerLevels] = useState<Map<string, PlayerLevel>>(new Map());
  /**
   * La fecha que traía un Raw Data importado, o null si la partida es de hoy.
   *
   * Sin esto, importar el texto de la sesión de anoche la guardaría con la fecha
   * de hoy: `fechaDeHoy()` se evalúa al pintar. La fecha decide en qué temporada
   * cuenta la partida y alimenta el filtro de meses del informe de niveles, así
   * que no es un detalle cosmético.
   *
   * Guardada en el navegador: el móvil descarta la pestaña en standby y, al
   * recargar, la partida importada se guardaba con la fecha de hoy. Y como la
   * fecha entra en la huella del envío (BD/migration/pg/31), reintentar tras
   * un tope de tiempo y una recarga creaba otro torneo. Se descarta al cambiar
   * la mesa: era la fecha de otra partida.
   */
  const [fechaImportadaGuardada, setFechaImportada] = useLocalStorage<string | null>(
    "fechaImportada-v1",
    null
  );
  const fechaImportada =
    typeof fechaImportadaGuardada === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(fechaImportadaGuardada)
      ? fechaImportadaGuardada
      : null;

  /**
   * La Mesa compartida de cada ronda (paso «Mesa de la ronda»), por número de ronda. Guardada
   * en el navegador porque lleva la `claveHost`, lo único que deja leer los
   * stealth sin revelar al cerrar la ronda. Se vacía al cambiar los jugadores;
   * si sólo cambia el orden, `mesaVigente` la deja de dar por buena.
   */
  const [mesasRonda, setMesasRonda] = useLocalStorage<MesasPorRonda>("mesasRonda-v2", {});

  /**
   * El mazo del desplegable del paso «Mesa de la ronda» (columna IMPRESO; null:
   * "Todos"). Se recuerda en el navegador: el host suele usar su móvil, y la
   * ronda siguiente (o la próxima sesión) propone el mismo. Sin mesa compartida
   * es el que usa el modal de la ronda; con mesa, el de la mesa.
   */
  const [mazoGuardado, setMazoGuardado] = useLocalStorage<string | null>("mazoMesa-v1", null);
  const mazoDesplegable = mazoEfectivo(
    personajes,
    typeof mazoGuardado === "string" ? mazoGuardado : null
  );

  /**
   * Rey, nivel y ranked elegidos en el paso «Mesa de la ronda» para una ronda
   * y un orden de asiento (ver `eleccionDelPaso`). En el navegador porque, sin
   * mesa, el modal los usa sin enseñarlos: al recargar con el modal abierto
   * tienen que ser los mismos. Se vacía donde se vacían las mesas.
   */
  const [eleccionGuardada, setEleccionGuardada] = useLocalStorage<EleccionMesaGuardada | null>(
    "eleccionMesa-v1",
    null
  );

  /**
   * La ronda con la que trabaja el asistente (paso «Mesa de la ronda» y su
   * botón «Cerrar la ronda»): siempre la
   * siguiente a la última con puntuación. Derivada y no estado, para que ningún
   * camino (nueva partida, importar, Continue Tournament, Submit) tenga que
   * acordarse de ponerla. null: ya están todas apuntadas.
   */
  const rondaPendiente = siguienteRondaSinEnviar(playerScores, playerChoice.length);
  const rondaEnCurso = rondaPendiente ?? playerChoice.length;

  /** El paso del asistente. Tras una recarga, el que toca según lo guardado. */
  const [paso, setPaso] = useState<Paso>(() => {
    const ronda = siguienteRondaSinEnviar(playerScores, playerChoice.length);
    return pasoInicial({
      numJugadores: playerChoice.length,
      ronda,
      rondaTieneMesa:
        ronda !== null && mesaVigente(mesasRonda[String(ronda)], playerChoice),
      hayRondasEnviadas: playerScores.some((r) => r?.some((p) => p?.role)),
    });
  });

  /** La fecha de esta partida: la del texto importado, o la de hoy. */
  const fechaPartida = fechaImportada ?? fechaDeHoy();

  /**
   * El nivel automático de la mesa (el mínimo), o null si los niveles de los
   * jugadores no han llegado todavía. Es la semilla del desplegable del modal
   * cuando ninguna ronda anterior trae nivel. Ver ./datosRonda.ts.
   */
  const nivelAutomatico = useMemo(
    () => nivelAutomaticoMesa(playerChoice, playerLevels),
    [playerChoice, playerLevels]
  );

  /** "Puede que hoy suba de nivel": lo pinta el modal, bajo el desplegable. */
  const avisoNivel = useMemo(
    () => calcularAvisoNivel(playerChoice, playerLevels),
    [playerChoice, playerLevels]
  );

  /** Los torneos por mesa, ordenados una vez al llegar (ver ./torneosDeMesa.ts). */
  const torneosPorMesa = useMemo(
    () => indiceTorneosPorMesa(tournamentsData),
    [tournamentsData]
  );

  // Función para verificar si los jugadores actuales ya han jugado un torneo juntos
  const checkTournamentHistory = useCallback((currentPlayers: string[]) => {
    if (currentPlayers.length < 5) {
      setTournamentCheckMessage("");
      setActiveTournament(null);
      return;
    }

    const matchingTournament = torneosPorMesa.get(claveDeMesa(currentPlayers));

    if (matchingTournament) {
      setActiveTournament(matchingTournament);
      if (matchingTournament.isCompleted) {
        setTournamentCheckMessage(`⚠️ Estos jugadores ya han jugado juntos en el torneo ${matchingTournament.torneoId} (finalizado)`);
      } else {
        setTournamentCheckMessage(`🔴 Estos jugadores tienen un torneo activo juntos: ${matchingTournament.torneoId} (partida ${matchingTournament.maxNumPartida}/${matchingTournament.numJugadores})`);
      }
    } else {
      setTournamentCheckMessage("✅ Estos jugadores no han jugado juntos en ningún torneo anterior");
      setActiveTournament(null);
    }
  }, [torneosPorMesa]);

  /**
   * Trae las partidas ya jugadas de un torneo, para pintarlas y continuarlo.
   *
   * `rondas` es null si no se pudo leer, y entonces `error` dice por qué. La
   * pantalla no cambia y el fallo sale junto al botón (`errorTorneo`), no en
   * el aviso rojo general: ése habla de jugadores, niveles y torneos, y su
   * Reintentar no repite esta lectura.
   */
  const fetchTournamentData = useCallback(async (torneoId: string) => {
    try {
      return { rondas: await datos.fetchTournamentRounds(torneoId), error: null };
    } catch (error) {
      console.error("No se han podido leer las partidas del torneo:", error);
      return { rondas: null, error: describeError(error) };
    }
  }, []);

  /*
   * Continue Tournament lee las rondas del torneo (hasta 10 s con mala red).
   * Cada lectura se numera, y cambiar la mesa (jugadores, importar, barajar,
   * restaurar el orden) sube el número: una respuesta que llega tarde se
   * descarta en vez de escribir las columnas de la mesa vieja sobre la nueva.
   * Mientras lee, el botón está deshabilitado.
   */
  const peticionTorneo = useRef(0);
  const [cargandoTorneo, setCargandoTorneo] = useState<boolean>(false);
  /**
   * La última lectura de Continue Tournament falló: lo pinta una línea roja
   * bajo el botón (decisión del cliente: sin botón propio, se vuelve a pulsar
   * el mismo). Se borra al volver a pulsarlo y al cambiar la mesa.
   */
  const [errorTorneo, setErrorTorneo] = useState<{ torneoId: string; detalle: string } | null>(
    null
  );
  const cancelarContinuarTorneo = useCallback(() => {
    peticionTorneo.current += 1;
    setCargandoTorneo(false);
    setErrorTorneo(null);
  }, []);

  function handleTournamentOrder() {
    if (!activeTournament || playerChoice.length === 0 || cargandoTorneo) return;
    // El torneo y su sistema de puntuación: con él puntúa el modal las rondas
    // nuevas. Uno de un sistema que el modal no sabe puntuar no se continúa
    // (PasoJugadores ya enseña el botón deshabilitado).
    const continuado = torneoContinuadoDe(
      activeTournament.torneoId,
      activeTournament.scoringSystem
    );
    if (!continuado) return;

    // Las rondas del torneo sustituyen a las de la pantalla. Las ya guardadas o
    // importadas (`imported`) no se pierden, pero las apuntadas sin guardar sí:
    // como al cambiar los jugadores, se pregunta antes. Si se cancela no se lee
    // nada ni cambia nada.
    const sinGuardar = playerScores.filter((r) => r?.some((p) => p?.role && !p.imported)).length;
    if (
      sinGuardar > 0 &&
      !window.confirm(
        `Continuar el torneo ${activeTournament.torneoId} sustituye ${
          sinGuardar === 1
            ? "la ronda apuntada sin guardar"
            : `las ${sinGuardar} rondas apuntadas sin guardar`
        } por las del torneo. Si no la${sinGuardar === 1 ? "" : "s"} has guardado, copia antes el Raw Data (paso Guardar). ¿Seguir?`
      )
    ) {
      return;
    }

    // El orden del torneo con la grafía de la mesa: la mesa casa con el torneo
    // sin mayúsculas (claveDeMesa), y un `includes` exacto dejaría fuera a quien
    // esté escrito de otra forma.
    const torneoId = activeTournament.torneoId.toString();
    const tournamentOrder = ordenDelTorneo(activeTournament.jugadoresOrdenOriginal, playerChoice);
    const mia = ++peticionTorneo.current;
    setCargandoTorneo(true);
    setErrorTorneo(null);

    // Nada cambia hasta que llegan las rondas (ver ./continuarTorneo.ts): si la
    // lectura falla, sale la línea roja bajo el botón y la pantalla sigue como
    // estaba, sin el torneo apuntado; basta con volver a pulsar.
    void fetchTournamentData(torneoId).then(({ rondas: tournamentData, error }) => {
      if (mia !== peticionTorneo.current) return;
      setCargandoTorneo(false);
      if (tournamentData === null) {
        setErrorTorneo({ torneoId, detalle: error ?? "" });
        return;
      }

      const importadas =
        tournamentData.size > 0 ? rondasDeTorneo(tournamentData, tournamentOrder) : null;
      const ok =
        importadas !== null && importadas.playerScores.length > 0
          ? guardarPartidaEnCurso({
              jugadores: tournamentOrder,
              puntuaciones: importadas.playerScores,
              rondas: importadas.gameScores,
            })
          : guardarPartidaEnCurso({
              jugadores: tournamentOrder,
              puntuaciones: reordenarPorNombre(
                puntuacionesActuales.current,
                jugadoresActuales.current,
                tournamentOrder
              ),
            });
      if (ok) setTorneoContinuado(continuado);
    });
  }

  // Verificar historial de torneos cuando cambian los jugadores. Depende de la
  // mesa como cadena, no del array: reordenar (Randomize, Continue Tournament)
  // no cambia la mesa y no tiene por qué volver a comprobarla.
  const claveMesaActual = claveDeMesa(playerChoice);
  useEffect(() => {
    checkTournamentHistory(claveMesaActual ? claveMesaActual.split("\u0000") : []);
  }, [claveMesaActual, checkTournamentHistory]);

  /** El torneo de destino al guardar: null crea uno nuevo. */
  const torneoIdParaBD = torneoContinuado?.torneoId ?? null;

  /**
   * Las filas que se enviarán a la base de datos. Memoizadas para que
   * GuardarPartida pueda detectar por contenido si los datos han cambiado.
   */
  const filasParaBD = useMemo(
    () => buildFilas(playerScores, playerChoice, personajes),
    [playerScores, playerChoice, personajes]
  );

  /** Personajes apuntados que no se pueden traducir a carta: impiden guardar. */
  const sinResolver = useMemo(
    () => personajesSinResolver(playerScores, playerChoice, personajes),
    [playerScores, playerChoice, personajes]
  );

  /**
   * Nivel y ranked de cada ronda que se va a enviar, sacados de las filas (ver
   * `datosDePartidas`). De aquí salen el payload, el Raw Data y el resumen.
   */
  const datosPartidas = useMemo(
    () => datosDePartidas(filasParaBD, (n) => gameScores[n - 1]),
    [filasParaBD, gameScores]
  );

  /**
   * Quién murió en cada ronda, para el aviso de Telegram. Sale de las mismas
   * filas que todo lo demás (emparejarFilas trae `vive`), así que las filas
   * importadas quedan fuera igual que en el envío. La muerte no se guarda; es
   * sólo contexto en el mensaje.
   */
  const muertos = useMemo(
    () => muertosDeFilas(emparejarFilas(playerScores, playerChoice)),
    [playerScores, playerChoice]
  );

  /**
   * La partida en el formato que se comparte. Ver ./formatoRawData.ts.
   *
   * Las filas salen de `emparejarFilas`, de donde salen también las de
   * `filasParaBD`: el texto describe exactamente lo que se insertaría, y por eso
   * un organizador puede pegarlo y guardar sin volver a apuntar nada.
   */
  const rawData = useMemo<RawDataPartida>(
    () => ({
      fecha: fechaPartida,
      scoringSystem: sistemaPartida,
      torneoId: torneoIdParaBD,
      descripcion: gameDescription,
      jugadores: playerChoice,
      rondas: datosPartidas.partidas.map((p) => ({
        numPartida: p.num_partida,
        nivel: p.nivel,
        isRanked: p.is_ranked,
      })),
      filas: filasRawData(emparejarFilas(playerScores, playerChoice)),
    }),
    [
      datosPartidas,
      fechaPartida,
      gameDescription,
      playerChoice,
      playerScores,
      sistemaPartida,
      torneoIdParaBD,
    ]
  );

  /**
   * El texto del bloque de Raw data.
   *
   * Es un `useMemo` y no un estado: antes era `useState` más un efecto más una
   * llamada a `setRawText` en cada sitio que tocaba las puntuaciones, y esas
   * llamadas tenían que pasarle a mano los valores nuevos porque el estado
   * todavía no se había actualizado. Cualquier camino nuevo que se olvidara de
   * llamarla dejaba el texto desfasado sin que se notara. Derivarlo hace que eso
   * no se pueda dar.
   */
  const rawText = useMemo(() => formatRawData(rawData), [rawData]);

  /**
   * Carga en la pantalla una partida que llega en un Raw Data.
   *
   * Sustituye la mesa entera, no la fusiona: el texto trae el orden de asiento y
   * las rondas completas, y mezclarlo con lo que hubiera en pantalla daría una
   * partida que no es ninguna de las dos.
   *
   * La matriz de puntuaciones (con el personaje de cada fila) la monta
   * `puntuacionesDesdeRawData`; ver ./rawDataPantalla.ts.
   */
  const importarRawData = useCallback(
    (partida: RawDataPartida, avisos: readonly string[]): boolean => {
      const jugadores = partida.jugadores;
      const { playerScores: scores, gameScores: games } =
        puntuacionesDesdeRawData(partida, personajes);

      // O se carga entero o no se carga: si el navegador no deja guardar, la
      // pantalla se queda como estaba y ImportarRawData no dice "Cargado".
      if (!guardarPartidaEnCurso({ jugadores, puntuaciones: scores, rondas: games })) {
        return false;
      }
      cancelarContinuarTorneo();
      setIntroductionOrder(jugadores);
      setOriginalPlayerOrder([]);
      setHasBeenRandomized(false);
      setGameDescription(partida.descripcion);
      // El torneo y el sistema del texto (parseRawData sólo acepta un sistema
      // con reglas, y uno que no es el actual sólo con torneo).
      setTorneoContinuado(torneoContinuadoDe(partida.torneoId, partida.scoringSystem));
      setFechaImportada(partida.fecha);
      // Las mesas compartidas eran de la partida que hubiera antes.
      setMesasRonda({});
      setEleccionGuardada(null);
      // Un Raw Data trae las rondas ya jugadas: lo normal es revisar y guardar.
      // Si quedan rondas por jugar, se sigue desde la mesa de la siguiente.
      // Con avisos, el asistente se queda aquí: el paso «Empezar» se desmonta
      // al plegarse y nadie vería que, p. ej., los personajes no han entrado.
      // ImportarRawData ofrece entonces "Seguir →" (`seguirTrasImportar`).
      if (avisos.length === 0) setPaso(pasoTrasImportar(scores));
      return true;
    },
    [
      cancelarContinuarTorneo,
      guardarPartidaEnCurso,
      personajes,
      setFechaImportada,
      setGameDescription,
      setTorneoContinuado,
      setMesasRonda,
      setEleccionGuardada,
    ]
  );

  const handleGuardado = useCallback(
    (
      resultado: CrearTorneoResultado,
      { sinCambios, mismoDestino }: { sinCambios: boolean; mismoDestino: boolean }
    ) => {
      // Si mientras se guardaba se cambió la mesa o el torneo de destino (otros
      // jugadores, otro Raw Data), ese torneo es de la mesa de antes: apuntarlo
      // mandaría las rondas de ésta como su continuación. GuardarPartida lo
      // avisa en amarillo.
      if (!mismoDestino) return;
      // Apuntar el torneo recién creado (con su sistema) para que las rondas
      // siguientes se añadan a él en lugar de abrir otro.
      setTorneoContinuado(torneoContinuadoDe(resultado.torneo_id, resultado.scoring_system));
      // Y marcar sus rondas como guardadas, para que el siguiente guardado (y
      // el Raw Data) lleve sólo las nuevas. Sólo si la pantalla es lo que se
      // guardó: si se cambió algo mientras se enviaba, marcarlo daría por
      // guardado lo que no lo está (GuardarPartida lo avisa en amarillo).
      if (sinCambios) {
        guardarPartidaEnCurso({
          puntuaciones: marcarGuardadas(puntuacionesActuales.current, resultado.partidas),
        });
      }
    },
    [guardarPartidaEnCurso, setTorneoContinuado]
  );

  /*
   * Tras una recarga (el móvil descartó la pestaña en standby), reabrir el
   * modal que estaba abierto, con su borrador. Sólo al montar, y sólo si el
   * borrador sigue siendo de esta mesa y de esta ronda (ver ../RankingModal/
   * borrador.ts). Sin dependencias a propósito: más tarde, abrir y cerrar el
   * modal es cosa del usuario.
   */
  useEffect(() => {
    if (playerChoice.length < 5 || playerChoice.length > 10) return;
    const ronda = rondaAReabrir(
      leerBorradores(),
      firmaMesa(playerChoice),
      (r) => baseDeRonda(playerChoice, playerScores[r - 1], gameScores[r - 1]),
      new Date()
    );
    if (
      ronda !== null &&
      ronda >= 1 &&
      ronda <= playerChoice.length &&
      !rondaGuardada(playerScores[ronda - 1])
    ) {
      setCurrentRound(ronda);
      setIsOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sólo al montar (ver arriba): con dependencias, cada cambio de la mesa reabriría el modal
  }, []);

  /**
   * Una ronda ya guardada en la base de datos no se abre: reapuntarla la
   * volvería a enviar (Submit le quita la marca) y la base de datos rechazaría
   * el guardado entero. La tabla ya deshabilita su «+»; esto cubre cualquier
   * otro camino.
   */
  function openModal(round: number) {
    if (rondaGuardada(playerScores[round - 1])) return;
    // Un segundo toque mientras se abre no abre otra (ni otra ronda).
    if (aperturaPendiente.current) return;
    // Montar el modal tarda segundos en el móvil: primero se pinta
    // "⏳ Abriendo la ronda N…" y luego se monta (ver despuesDePintar). Los
    // tres cambios de abajo llegan juntos: el aviso se va cuando sale el modal.
    setAbriendoRonda(round);
    aperturaPendiente.current = despuesDePintar(() => {
      aperturaPendiente.current = null;
      setCurrentRound(round);
      setIsOpen(true);
      setAbriendoRonda(null);
    });
  }

  function closeModal() {
    // Save & Close, clic fuera, Escape y, tras apuntar la ronda, Submit. El
    // borrador de la ronda se conserva (reabrirla lo recupera; Submit lo borra
    // después por su cuenta), pero ya no se reabre solo al recargar.
    escribirBorradores(cerrado(leerBorradores()));
    setCurrentRound(0);
    setIsOpen(false);
  }

  /**
   * `destino`: "mesa" es "Siguiente ronda" (a la mesa de la siguiente, o a
   * guardar si no quedan); "guardar" es "Guardar sesión", que va al paso
   * Guardar aunque queden rondas.
   *
   * Devuelve si la ronda ha quedado guardada en el navegador. Si no (lleno o
   * bloqueado), el modal sigue abierto con lo escrito y lo dice: cerrarlo
   * perdería la ronda, porque el modal borra su borrador al enviarla.
   */
  function submitRoundData(
    player: PlayerScore[],
    game: GameScore,
    destino: DestinoTrasRonda = "mesa"
  ): boolean {
    // Si currentRound está fuera de rango, extender los arrays
    let newPlayerScores = [...playerScores];
    let newGameScores = [...gameScores];
    
    if (currentRound > newPlayerScores.length) {
      // Extender arrays hasta incluir currentRound
      while (newPlayerScores.length < currentRound) {
        newPlayerScores.push(player.map(() => playerScoreVacio()));
      }
    }
    // gameScores se alarga por su cuenta y no según la longitud de
    // playerScores: si alguna vez no midieran lo mismo, el ganador, el nivel y
    // el ranked de esta ronda no se perderían.
    while (newGameScores.length < currentRound) {
      newGameScores.push(gameScoreVacio());
    }

    // Actualizar la ronda actual
    newPlayerScores = newPlayerScores.map((playerScore, index) =>
      index === currentRound - 1 ? player : playerScore
    );
    newGameScores = newGameScores.map((gameScore, index) =>
      index === currentRound - 1 ? game : gameScore
    );
    
    if (!guardarPartidaEnCurso({ puntuaciones: newPlayerScores, rondas: newGameScores })) {
      return false;
    }
    closeModal();

    // El asistente pasa a la mesa de la siguiente ronda, o a guardar.
    const siguiente = siguienteRondaSinEnviar(newPlayerScores, playerChoice.length);
    setPaso(destino === "guardar" ? PASO_GUARDAR : pasoTrasEnviar(siguiente));
    return true;
  }

  function getShuffledIndices(length: number) {
    const indices = Array.from({ length }, (_, i) => i);
    for (let i = length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    return indices;
  }

  /**
   * Guarda la mesa en otro orden de asiento (Randomize, Restore). Otro orden ya
   * no es la continuación del torneo: las rondas de Continue Tournament se
   * vacían (ver `limpiarImportadas`) y, si había alguna, también su nivel y
   * ranked y el torneo continuado (con él, su sistema de puntuación: la
   * partida pasa a ser un torneo nuevo, del sistema actual). Devuelve si se ha
   * podido guardar.
   *
   * `ordenar` recibe las puntuaciones ya limpias, en el orden actual.
   */
  function guardarOtroOrden(
    nuevoOrden: string[],
    ordenar: (limpias: PlayerScore[][]) => PlayerScore[][]
  ): boolean {
    const limpio = limpiarImportadas(playerScores, gameScores);
    const ok = guardarPartidaEnCurso({
      jugadores: nuevoOrden,
      puntuaciones: ordenar(limpio.playerScores),
      ...(limpio.habiaImportadas ? { rondas: limpio.gameScores } : {}),
    });
    if (!ok) return false;
    // Una lectura de Continue Tournament en vuelo era para el orden de antes.
    cancelarContinuarTorneo();
    if (limpio.habiaImportadas) setTorneoContinuado(null);
    return true;
  }
  function handleRandomize() {
    if (playerChoice.length === 0) return;
    
    const shuffledIndices = getShuffledIndices(playerChoice.length);
    const newPlayerChoice = shuffledIndices.map(i => playerChoice[i]);
    if (
      !guardarOtroOrden(newPlayerChoice, (limpias) =>
        limpias.map((round) => shuffledIndices.map((i) => round[i]))
      )
    ) {
      return;
    }

    // Guardar el orden original solo la primera vez que se randomiza
    if (!hasBeenRandomized) {
      setOriginalPlayerOrder([...playerChoice]);
      setHasBeenRandomized(true);
    }
  }

  function handleRestoreOriginalOrder() {
    // Usar el orden de introducción del componente en lugar del orden guardado
    // Filtrar introductionOrder para incluir solo los jugadores actuales
    const filteredIntroductionOrder = introductionOrder.filter(player => playerChoice.includes(player));
    const orderToRestore = filteredIntroductionOrder.length > 0 ? filteredIntroductionOrder : originalPlayerOrder;
    if (orderToRestore.length === 0) return;
    
    // Restaurar los scores al orden original
    guardarOtroOrden(orderToRestore, (limpias) =>
      reordenarPorNombre(limpias, playerChoice, orderToRestore)
    );
  }

  /** Las rondas con algo apuntado (guardadas o no). */
  const rondasApuntadas = () => playerScores.filter((r) => r?.some((p) => p?.role)).length;

  /**
   * El selector de jugadores ha cambiado (paso «Jugadores y orden»): es otra mesa, así que se
   * vacían las rondas y se olvida todo lo que era de la anterior.
   */
  function cambiarJugadores(selectedValues: string[]) {
    // Un toque en la "x" de un jugador a mitad de sesión borraba todas las
    // rondas sin preguntar (con el asistente se vuelve a menudo a este paso).
    // Si se cancela no cambia nada: el selector es controlado y vuelve solo a
    // la mesa de antes.
    const apuntadas = rondasApuntadas();
    if (
      apuntadas > 0 &&
      !window.confirm(
        `Cambiar los jugadores borra ${
          apuntadas === 1 ? "la ronda apuntada" : `las ${apuntadas} rondas apuntadas`
        } de esta mesa. Si no la${apuntadas === 1 ? "" : "s"} has guardado, copia antes el Raw Data (paso Guardar). ¿Seguir?`
      )
    ) {
      return;
    }
    ponerJugadores(selectedValues);
  }

  /**
   * «🆕 Nueva partida»: empezar de cero, también sin jugadores (decisión del
   * cliente). Antes sólo pasaba al paso siguiente, y con los mismos jugadores
   * de la semana anterior lo nuevo se guardaba como continuación del torneo
   * viejo, con su descripción.
   *
   * Pregunta si hay algo que perder. Vacía también los borradores del modal:
   * con la misma mesa, el borrador a medias de una ronda reaparecería en la
   * misma ronda de la partida nueva.
   */
  function empezarNuevaPartida() {
    const apuntadas = rondasApuntadas();
    const sinGuardar = playerScores.filter((r) => r?.some((p) => p?.role && !p.imported)).length;
    const hayAlgo =
      playerChoice.length > 0 ||
      apuntadas > 0 ||
      torneoContinuado !== null ||
      String(gameDescription ?? "").trim() !== "";
    if (
      hayAlgo &&
      !window.confirm(
        `¿Empezar una partida nueva? Se vacían los jugadores, la tabla${
          apuntadas === 0
            ? ""
            : apuntadas === 1
              ? " (1 ronda apuntada)"
              : ` (${apuntadas} rondas apuntadas)`
        }, el torneo que se continúa, la descripción y las mesas de las rondas.${
          sinGuardar === 0
            ? ""
            : sinGuardar === 1
              ? " Hay 1 ronda sin guardar: si la quieres, copia antes el Raw Data (paso Guardar)."
              : ` Hay ${sinGuardar} rondas sin guardar: si las quieres, copia antes el Raw Data (paso Guardar).`
        }`
      )
    ) {
      return;
    }
    if (!ponerJugadores([])) return;
    setGameDescription("");
    escribirBorradores(null);
    setPaso(1);
  }

  /**
   * Pone otra mesa de jugadores, con las rondas vacías, y olvida lo que era de
   * la anterior. Sin preguntar: eso lo hace quien la llama. Devuelve si se ha
   * podido guardar; si no, no cambia nada.
   */
  function ponerJugadores(selectedValues: string[]): boolean {
    if (
      !guardarPartidaEnCurso({
        jugadores: selectedValues,
        puntuaciones: Array.from({ length: selectedValues.length }, () =>
          Array.from({ length: selectedValues.length }, playerScoreVacio)
        ),
        rondas: Array.from({ length: selectedValues.length }, gameScoreVacio),
      })
    ) {
      return false;
    }
    // Una lectura de Continue Tournament en vuelo era para la mesa de antes.
    cancelarContinuarTorneo();

    // Capturar el orden de introducción (manejar borrados y reintroducciones)
    const currentIntroductionOrder = [...introductionOrder];

    // Mantener los jugadores que siguen seleccionados en su posición actual
    const remainingPlayers = currentIntroductionOrder.filter(player => selectedValues.includes(player));

    // Añadir los jugadores nuevos o reintroducidos al final
    const newOrReintroducedPlayers = selectedValues.filter(player => !remainingPlayers.includes(player));
    const updatedIntroductionOrder = [...remainingPlayers, ...newOrReintroducedPlayers];

    setIntroductionOrder(updatedIntroductionOrder);

    // Cambiar la mesa descarta la fecha que trajera un Raw Data
    // importado: era de otra partida. El nivel y el ranked se van con
    // las rondas, que se han vaciado arriba.
    setFechaImportada(null);

    // Resetear estados de randomización cuando cambian los jugadores. El orden
    // de introducción NO se vacía: es el que se acaba de calcular arriba, y es
    // el que recupera "Restore Original Order".
    setOriginalPlayerOrder([]);
    setHasBeenRandomized(false);
    // Otra mesa no continúa el torneo de la anterior (ni usa su sistema).
    setTorneoContinuado(null);
    // Las mesas compartidas eran de otra mesa de jugadores.
    setMesasRonda({});
    setEleccionGuardada(null);
    return true;
  }

  const hayJugadores = playerChoice.length >= 5 && playerChoice.length <= 10;

  /** La mesa compartida de una ronda, sólo si sigue valiendo para esta mesa. */
  const mesaDeRonda = (ronda: number) => {
    const m = mesasRonda[String(ronda)];
    return mesaVigente(m, playerChoice) ? m : null;
  };

  /**
   * Rey, nivel y ranked del paso «Mesa de la ronda» para una ronda: lo elegido
   * para esa ronda y este orden de asiento o, si no, los de por defecto (el
   * jugador de la ronda; el nivel y el ranked de la anterior o el automático).
   * El paso enseña la de la ronda en curso y el modal, sin mesa, guarda ésta:
   * las dos salen de aquí.
   */
  const eleccionDe = (ronda: number): EleccionMesa => {
    const defectos = valoresInicialesRonda(gameScores, ronda, nivelAutomatico);
    return eleccionDelPaso(
      eleccionGuardada,
      claveEleccion(ronda, playerChoice),
      {
        rey: reyPorDefecto(ronda, playerChoice.length),
        nivel: defectos.nivel,
        isRanked: defectos.isRanked,
      },
      playerChoice.length
    );
  };
  /** Cambia un campo de la elección de la ronda en curso (los demás siguen como estaban). */
  const cambiarEleccion = (cambio: Partial<EleccionMesa>) => {
    const clave = claveEleccion(rondaEnCurso, playerChoice);
    setEleccionGuardada((previa) => {
      const leida = leerEleccionGuardada(previa);
      const base: EleccionMesaGuardada =
        leida && leida.clave === clave
          ? leida
          : { clave, rey: null, nivel: null, isRanked: null };
      return { ...base, ...cambio };
    });
  };

  /**
   * Con qué abre el modal la ronda `currentRound` (ver `valoresParaModal`):
   * al corregir una ronda apuntada, sus valores y a la vista; si no, los de
   * la mesa o, sin mesa, los del paso, ocultos, y entonces también el Rey del
   * paso. Se recalcula en cada render: sin mesa, un nivel sin tocar sigue al
   * automático aunque el modal ya esté abierto.
   */
  const valoresModal = (() => {
    const ronda = Math.max(currentRound, 1);
    const apuntada = playerScores[ronda - 1]?.some((p) => p?.role) ?? false;
    const mesa = mesaDeRonda(ronda);
    const paso = eleccionDe(ronda);
    return {
      valores: valoresParaModal({
        apuntada,
        gameScores,
        ronda,
        nivelAutomatico,
        mesa,
        paso,
      }),
      rey: !apuntada && !mesa ? playerChoice[paso.rey] ?? null : null,
    };
  })();

  /** El paso de la mesa cuando ya no queda ninguna ronda por jugar. */
  const todasApuntadas = hayJugadores && rondaPendiente === null && (
    <div className="text-sm text-gray-700">
      {/* Que están todas apuntadas ya lo dice el título del paso. */}
      <p className="mb-2">
        Para corregir una ronda que aún no esté guardada, usa el «+» de su
        fila en la tabla.
      </p>
      <button
        type="button"
        className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800"
        onClick={() => setPaso(PASO_GUARDAR)}
      >
        Ir a guardar →
      </button>
    </div>
  );

  const bloqueGuardar = hayJugadores ? (
    <>
      <label htmlFor="gameDescription" className="block text-sm font-medium">
        Descripción de la sesión
      </label>
      <input
        id="gameDescription"
        type="text"
        value={gameDescription}
        onChange={(e) => setGameDescription(e.target.value)}
        className="mt-1 mb-3 w-full max-w-md rounded border border-gray-300 px-2 py-1"
      />
      {/*
        Con la vista "comprobando" no hay línea: el «Comprobando sesión…» o
        «Comprobando permisos…» ya sale en la cabecera (SesionOrganizador).
      */}
      {vista === "texto" && (
        <p className="text-sm text-gray-700">
          Para guardar en la base de datos hace falta ser organizador (entra
          arriba con Google). Si no lo eres, pásale este texto a uno.
        </p>
      )}
      {/*
        Sin permisos o sin poder comprobarlos, el porqué (y el Reintentar) ya
        lo dice SesionOrganizador en la cabecera: aquí sólo qué hacer.
      */}
      {vista === "sinPermisos" && (
        <p className="text-sm text-gray-700">
          Para guardarla, pásale este texto a un organizador.
        </p>
      )}
      {vista === "errorPermisos" && (
        <p className="text-sm text-gray-700">
          Mientras no se compruebe, puedes pasarle este texto a un organizador.
        </p>
      )}
      {vista === "sinConfigurar" && (
        <p className="text-sm text-gray-700">
          Guardar en la base de datos está desactivado en esta web (faltan
          <code className="mx-1">VITE_SUPABASE_URL</code>y
          <code className="mx-1">VITE_SUPABASE_PUBLISHABLE_KEY</code>). Copia
          el texto y pásaselo a un organizador.
        </p>
      )}
      {/*
        GuardarPartida va siempre montado y sólo se oculta con `hidden`: salir
        de la sesión no recarga la página, y si se desmontara con un guardado
        en vuelo perdería su estado (y el resultado). Es la misma razón por la
        que el StepContent de este paso no se desmonta al plegarse.
      */}
      <div hidden={vista !== "bd"}>
        <GuardarPartida
          auth={auth}
          filas={filasParaBD}
          muertos={muertos}
          jugadores={playerChoice}
          torneoId={torneoIdParaBD}
          descripcion={gameDescription}
          /* La del Raw Data importado si hay uno; si no, la de hoy. */
          fecha={fechaPartida}
          scoringSystem={sistemaPartida}
          partidas={datosPartidas.partidas}
          rondasIncompletas={datosPartidas.incompletas}
          personajesSinResolver={sinResolver}
          catalogo={personajes}
          onGuardado={handleGuardado}
        />
      </div>
      {/*
        El texto (Raw Data): a la vista para quien no puede guardar; plegado
        para el organizador, por si se lo quiere pasar a otro.
      */}
      {vista === "bd" || vista === "comprobando" ? (
        <details className="mt-4 text-start">
          <summary className="cursor-pointer text-sm font-medium text-gray-700">
            ¿Quieres pasárselo a otro organizador? Copiar el texto
          </summary>
          <RawData texto={rawText} vacio={filasParaBD.length === 0} conTitulo={false} />
        </details>
      ) : (
        <RawData texto={rawText} vacio={filasParaBD.length === 0} />
      )}
    </>
  ) : (
    <p className="text-sm text-gray-700">Primero elige entre 5 y 10 jugadores.</p>
  );

  return (
    <div className="Ranking-component">
      <Navbar />
      <h1 className="text-3xl font-bold underline m-6">Generador de puntuaciones</h1>
      <SesionOrganizador auth={auth} />
      {/* La base de datos no responde: qué deja de funcionar (ver el componente). */}
      {errorDatos !== null && (
        <ErrorDatosRanking
          detalle={errorDatos}
          fechaCache={cacheJugadores?.fecha ?? null}
          onReintentar={refrescarDatos}
          reintentando={actualizando}
        />
      )}
      <div className="mx-auto max-w-3xl px-2 text-left">
      {errorAlmacenamiento && (
        <p
          role="alert"
          className="mb-3 rounded-lg border-l-4 border-red-500 bg-red-50 p-3 text-sm text-red-800"
        >
          {errorAlmacenamiento}
        </p>
      )}
      <Stepper nonLinear activeStep={paso} orientation="vertical">
        <Step key="empezar" completed={hayJugadores}>
          <StepButton onClick={() => setPaso(0)}>Empezar: nueva partida o importar</StepButton>
          <StepContent>
            {/*
              Los dos botones en una fila (en el móvil, si no caben, uno debajo
              del otro). Sin texto: lo que se borra lo dice el confirm de
              empezarNuevaPartida. Importar un Raw Data va aquí, antes del
              selector, porque cargar reconstruye la mesa desde cero; abierto,
              su panel ocupa la fila entera.
            */}
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800"
                onClick={empezarNuevaPartida}
              >
                🆕 Nueva partida
              </button>
              <ImportarRawData
                sistemasValidos={SISTEMAS_CON_REGLAS}
                nivelesValidos={NIVELES_PARTIDA}
                personajes={personajes}
                catalogoFallido={catalogoFallido}
                onReintentarCatalogo={cargarCatalogo}
                hayDatos={filasParaBD.length > 0}
                onImportar={importarRawData}
                onSeguir={() => setPaso(pasoTrasImportar(playerScores))}
              />
            </div>
          </StepContent>
        </Step>
        <Step key="jugadores" completed={hayJugadores}>
          <StepButton onClick={() => setPaso(1)}>Jugadores y orden de asiento</StepButton>
          <StepContent>
            <PasoJugadores
              mostrarTodos={mostrarTodos}
              onCambiarMostrarTodos={setMostrarTodos}
              filtrable={cacheJugadores !== null}
              opciones={playerOptions}
              jugadores={playerChoice}
              onCambiarJugadores={cambiarJugadores}
              mensajeTorneo={tournamentCheckMessage}
              torneoContinuado={torneoContinuado}
              aleatorizado={hasBeenRandomized}
              onAleatorizar={handleRandomize}
              onRestaurarOrden={handleRestoreOriginalOrder}
              torneoActivo={activeTournament}
              onContinuarTorneo={handleTournamentOrder}
              cargandoTorneo={cargandoTorneo}
              errorTorneo={errorTorneo}
              hayJugadores={hayJugadores}
              onSiguiente={() => setPaso(2)}
            />
          </StepContent>
        </Step>
        <Step key="mesa" disabled={!hayJugadores}>
          <StepButton onClick={() => setPaso(2)}>
            {rondaPendiente === null
              ? "Mesa de la ronda: todas apuntadas"
              : `Mesa de la ronda ${rondaPendiente}: cada jugador elige su personaje`}
          </StepButton>
          <StepContent>
            {todasApuntadas}
            {hayJugadores && rondaPendiente !== null && (
              <>
                <MesaDeRonda
                  /*
                    Con el ORDEN de asiento y no `firmaMesa` (que no depende del
                    orden): el rey propuesto es un índice, y tras barajar tiene
                    que volver a ser el jugador del puesto de la ronda.
                  */
                  key={`${rondaPendiente}-${playerChoice.join("\u0000")}`}
                  auth={auth}
                  ronda={rondaPendiente}
                  jugadores={playerChoice}
                  eleccion={eleccionDe(rondaPendiente)}
                  onCambiarEleccion={cambiarEleccion}
                  avisoNivel={avisoNivel}
                  torneoId={torneoIdParaBD}
                  mesaGuardada={mesasRonda[String(rondaPendiente)] ?? null}
                  /*
                    Actualización funcional: onCreada llega tras el `await` de
                    crear_mesa, y el `mesasRonda` de este render puede estar
                    viejo (p. ej. vaciado al cambiar los jugadores).
                  */
                  onCreada={(m) => {
                    setMesasRonda((prev) => ({ ...prev, [String(rondaPendiente)]: m }));
                  }}
                  onDescartar={() => {
                    setMesasRonda((prev) => {
                      const { [String(rondaPendiente)]: _descartada, ...resto } = prev;
                      void _descartada;
                      return resto;
                    });
                  }}
                  onCerrarRonda={() => openModal(rondaPendiente)}
                  abriendo={abriendoRonda !== null}
                  personajes={personajes}
                  mazo={mazoDesplegable}
                  onCambiarMazo={setMazoGuardado}
                  reglas={reglasPartida}
                />
              </>
            )}
          </StepContent>
        </Step>
        <Step key="guardar" disabled={!hayJugadores}>
          <StepButton onClick={() => setPaso(PASO_GUARDAR)}>Guardar la sesión o copiar el Raw Data</StepButton>
          {/*
            Montado aunque esté plegado (StepContent desmonta por defecto): si se
            cambia de paso con un guardado en vuelo, GuardarPartida perdería su
            estado y al volver el botón saldría habilitado y sin resultado.
          */}
          <StepContent slotProps={{ transition: { unmountOnExit: false } }}>
            {bloqueGuardar}
          </StepContent>
        </Step>
      </Stepper>
      </div>
      <p className="mt-4 text-sm">
        {/* Las tablas del sistema de la partida: el PDF de 2024, o las de 2021. */}
        <a
          href={reglasPartida.reglamento.href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-600 underline"
        >
          {reglasPartida.reglamento.texto}
        </a>
      </p>
      {/*
        La tabla se desplaza dentro de su caja (overflow-x-auto). Con una
        columna por jugador no cabe en el móvil, y antes ("table w-full",
        display: table, que crece con su contenido) ensanchaba la página
        entera: a 360 px el navegador la ponía a 790 con 10 jugadores (412 con
        5), todo salía cortado a la derecha y el modal de la ronda, que es
        `position: fixed` a todo el ancho, medía esos 790 px, con su pie
        cortado y la lista de Personaje igual de ancha.
      */}
      <div className="overflow-x-auto p-2">
        <TablaPuntuaciones
          jugadores={playerChoice}
          playerScores={playerScores}
          onAbrirRonda={openModal}
          rondaAbriendo={abriendoRonda}
        />
        <Modal
          isOpen={isOpen}
          onRequestClose={closeModal}
          contentLabel="Game Modal"
          // Con clases propias react-modal no pone sus estilos en línea (un
          // recuadro con inset de 40px que no cabía en el móvil). El diseño
          // está en ../RankingModal/RankingModal.css.
          className="rm-content"
          overlayClassName="rm-overlay"
        >
          {/*
            Sólo con una ronda abierta. Al cerrar, `closeModal` pone la ronda a
            0 y react-modal aún pinta sus hijos un render más (cierra en su
            componentDidUpdate): sin esta guarda, con key={0} se montaba un
            modal entero de la "ronda 0" para tirarlo en el acto, y cerrar
            costaba lo mismo que abrir (medido con Edge el 2026-12-09). Además
            dejaba en borradorRonda-v4 un borrador de la ronda 0.
          */}
          {currentRound > 0 && (
            <RankingModal
              // Un montaje por ronda: el modal lee su borrador al montarse.
              key={currentRound}
              reglas={reglasPartida}
              mesaRonda={mesaDeRonda(currentRound)}
              personajes={personajes}
              catalogoFallido={catalogoFallido}
              // Con mesa compartida, el mazo de la mesa (las mismas cartas que
              // ven los jugadores); sin ella, el del desplegable del paso.
              mazo={
                mesaDeRonda(currentRound)
                  ? mazoEfectivo(personajes, mesaDeRonda(currentRound)?.impreso ?? null)
                  : mazoDesplegable
              }
              valoresIniciales={valoresModal.valores}
              nivelVisible={valoresModal.valores.visibles}
              reyInicial={valoresModal.rey}
              nivelAutomatico={nivelAutomatico}
              avisoNivel={avisoNivel}
              players={playerChoice}
              currentRound={currentRound}
              previousPoints={playerScores[currentRound - 1]}
              previousScore={gameScores[currentRound - 1]}
              handleClose={closeModal}
              submitRoundData={submitRoundData}
              esUltimaRonda={esUltimaRonda(playerScores, currentRound, playerChoice.length)}
            />
          )}
        </Modal>
      </div>
    </div>
  );
};

export default Ranking;
