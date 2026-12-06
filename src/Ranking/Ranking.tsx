import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Navbar from "../Navbar";
import Modal from "react-modal";
import RankingModal from "../RankingModal";
import { useLocalStorage } from "./useLocalStorage";
import { claveDeMesa, indiceTorneosPorMesa } from "./torneosDeMesa";
import GuardarPartida from "./GuardarPartida";
import SesionOrganizador from "./SesionOrganizador";
import RawData from "./RawData";
import ImportarRawData from "./ImportarRawData";
import { useAuth } from "../supabase/useAuth";
import { formatRawData, type RawDataPartida } from "./formatoRawData";
import {
  filasRawData,
  gameScoreVacio,
  limpiarImportadas,
  playerScoreVacio,
  puntuacionesDesdeRawData,
} from "./rawDataPantalla";
import { NIVELES_PARTIDA } from "./niveles";
import {
  calcularAvisoNivel,
  nivelAutomaticoMesa,
  valoresInicialesRonda,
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
import {
  esUltimaRonda,
  mesaVigente,
  pasoInicial,
  pasoTrasEnviar,
  siguienteRondaSinEnviar,
  type DestinoTrasRonda,
  type MesasPorRonda,
  type Paso,
} from "./mesaRonda";
import {
  datos,
  describeError,
  type Personaje,
  type PlayerLevel,
} from "../data";
import type { GameScore, PlayerScore, TournamentData } from "./tipos";
import {
  escribirCacheJugadores,
  leerCacheJugadores,
  opcionesJugadores,
  type CacheJugadores,
} from "./cacheJugadores";
import { reordenarPorNombre, rondasDeTorneo } from "./continuarTorneo";
import PasoJugadores from "./PasoJugadores";
import TablaPuntuaciones from "./TablaPuntuaciones";
import ErrorDatosRanking from "./ErrorDatosRanking";

/**
 * Sistema de puntuación con el que se calculan estos puntos.
 *
 * En la base de datos identifica el reglamento vigente de cada torneo, y la
 * validación exige que coincida con el del torneo al continuarlo. Esta pantalla
 * es el "Generador de puntuaciones 2024", así que siempre emite 2024-01-01.
 * Valores históricos: 2011-01-01, 2020-01-01, 2021-04-01, 2024-01-01.
 */
const SCORING_SYSTEM = "2024-01-01";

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

Modal.setAppElement("#root");

const Ranking = () => {
  /*
   * Una única instancia de useAuth() para toda la pantalla. La comparten la
   * cabecera (SesionOrganizador), el bloque de guardar (GuardarPartida) y el
   * modal de ronda (su botón de Telegram). Elevarla aquí evita dos
   * suscripciones a la sesión y dos llamadas a soy_organizador(); no se usa un
   * contexto porque los consumidores son hijos directos.
   */
  const auth = useAuth();

  /*
   * Las dos vías del paso Guardar: insertar en la BD y el Raw Data. Se abren y
   * cierran por separado. La primera vez, en cuanto se sabe quién es el
   * usuario, se abre sola la que le sirve: la BD si es organizador y el Raw
   * Data si no (sin sesión, sin permisos o sin Supabase configurado). Se decide
   * una sola vez: si el usuario ya ha pulsado un botón, no se le abre nada por
   * su cuenta. Entrar con Google recarga la página, así que no hace falta
   * volver a decidir al cambiar la sesión.
   */
  const [viaBdAbierta, setViaBdAbierta] = useState<boolean>(false);
  const [viaRawAbierta, setViaRawAbierta] = useState<boolean>(false);
  const viaElegida = useRef<boolean>(false);
  useEffect(() => {
    if (viaElegida.current) return;
    let via: "bd" | "raw" | null = null;
    if (!auth.configured) via = "raw";
    else if (auth.ready && !auth.session) via = "raw";
    else if (auth.isOrganiser === true) via = "bd";
    else if (auth.isOrganiser === false) via = "raw";
    if (via === null) return; // aún comprobando sesión o permisos
    viaElegida.current = true;
    if (via === "bd") setViaBdAbierta(true);
    else setViaRawAbierta(true);
  }, [auth.configured, auth.ready, auth.session, auth.isOrganiser]);

  const [monthsFilter, setMonthsFilter] = useState<number>(3);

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
    () => opcionesJugadores(cacheJugadores, monthsFilter),
    [cacheJugadores, monthsFilter]
  );

  /**
   * El fallo de la última lectura, o null. Es lo que dispara el aviso de error.
   */
  const [errorDatos, setErrorDatos] = useState<string | null>(null);
  /**
   * Recarga jugadores, niveles y torneos.
   *
   * Las tres consultas son independientes, así que van en paralelo. Cada una
   * reintenta por su cuenta (ver src/data/index.ts); si alguna acaba fallando,
   * `Promise.all` rechaza y se enseña el aviso con el botón de reintentar. No se
   * aplican resultados parciales a propósito: media pantalla con datos nuevos y
   * media con los viejos es difícil de interpretar cuando lo que se va a hacer
   * con ellos es guardar puntuaciones.
   */
  const refrescarDatos = useCallback(async () => {
    setUpdateStatus("updating");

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

      setPlayerLevels(new Map(niveles.map((nivel) => [nivel.nombre, nivel])));
      setTournamentsData(torneos);

      setErrorDatos(null);
      setUpdateStatus("done");
      setTimeout(() => setUpdateStatus("idle"), 2000);
    } catch (error) {
      console.error("No se han podido cargar los datos:", error);
      setErrorDatos(describeError(error));
      setUpdateStatus("idle");
    }
    // Sin dependencias: `fetchPlayerActivity` no recibe el filtro de meses, que
    // se aplica al derivar `playerOptions`. Antes `monthsFilter` estaba aquí y
    // cada pulsación en la casilla de meses relanzaba las tres consultas.
  }, []);

  useEffect(() => {
    refrescarDatos();
  }, [refrescarDatos]);

  /**
   * El catálogo de characters.xlsm, o null mientras no haya llegado.
   *
   * Va aparte del `Promise.all` de arriba a propósito: es un dato opcional (el
   * personaje se puede dejar en blanco), y si su lectura falla no tiene que
   * tumbar niveles y torneos, que sí son necesarios para guardar. Sin catálogo
   * el campo del modal sale deshabilitado y lo dice.
   *
   * Se lee una vez por carga de página, ya que el archivo es estático durante
   * una sesión de juego.
   */
  const [personajes, setPersonajes] = useState<Personaje[] | null>(null);
  useEffect(() => {
    let cancelado = false;
    import("../data/personajes")
      .then(({ cargarPersonajes }) => cargarPersonajes())
      .then((lista) => {
        if (!cancelado) setPersonajes(lista);
      })
      .catch((error) => {
        console.error("No se ha podido cargar el catálogo de personajes:", error);
      });
    return () => {
      cancelado = true;
    };
  }, []);

  const [playerChoice, setPlayerChoice] = useLocalStorage<string[]>(
    "playerChoice-v1",
    []
  );
  /*
   * `-v2` desde que el nivel y el ranked son de cada ronda (van en GameScore).
   * Lo guardado con `-v1` se abandona sin convertir: el cambio se desplegó con
   * la web en mantenimiento y todo el mundo empezó de cero. Por lo mismo ya no
   * se usan `gameLevel-v1`, `gameLevelElegidoAMano-v1` ni `isRanked-v1`.
   *
   * `-v3` desde que el personaje se guarda por carta (PlayerScore.excelIdPersonaje,
   * BD/migration/pg/24). Una ronda `-v2` con personaje no sabría qué carta
   * mandar, así que también se abandona; las dos claves cambian juntas para
   * que playerScores y gameScores no se desalineen.
   */
  const [playerScores, setPlayerScores] = useLocalStorage<PlayerScore[][]>(
    "playerScore-v4",
    []
  );
  const [gameScores, setGameScores] = useLocalStorage<GameScore[]>(
    "gameScore-v4",
    []
  );
  const [currentRound, setCurrentRound] = useState<number>(0);
  const [isOpen, setIsOpen] = React.useState(false);
  const [gameDescription, setGameDescription] = useLocalStorage<string>(
    "gameDescription-v1",
    ""
  );
  const [lastTorneoId, setLastTorneoId] = useLocalStorage<string>(
    "lastTorneoId-v1",
    ""
  );
  const [tournamentsData, setTournamentsData] = useState<TournamentData[]>([]);
  const [tournamentCheckMessage, setTournamentCheckMessage] = useState<string>("");
  const [activeTournament, setActiveTournament] = useState<TournamentData | null>(null);
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'updating' | 'done'>('idle');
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
   * No se persiste, y se descarta al cambiar la mesa: era la fecha de otra
   * partida.
   */
  const [fechaImportada, setFechaImportada] = useState<string | null>(null);

  /**
   * La Mesa compartida de cada ronda (paso 3), por número de ronda. Guardada
   * en el navegador porque lleva la `claveHost`, lo único que deja leer los
   * stealth sin revelar al cerrar la ronda. Se vacía al cambiar los jugadores;
   * si sólo cambia el orden, `mesaVigente` la deja de dar por buena.
   */
  const [mesasRonda, setMesasRonda] = useLocalStorage<MesasPorRonda>("mesasRonda-v1", {});

  /**
   * La ronda con la que trabaja el asistente (pasos 3 y 4): siempre la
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
   * Devuelve null si no se pudo leer. La pantalla lo trata como "no hay nada
   * que importar" y sigue funcionando en modo manual, que es el comportamiento
   * que ya tenía.
   */
  const fetchTournamentData = useCallback(async (torneoId: string) => {
    try {
      return await datos.fetchTournamentRounds(torneoId);
    } catch (error) {
      console.error("No se han podido leer las partidas del torneo:", error);
      // Antes esto sólo iba a la consola y el botón morado no hacía nada
      // visible. Ahora sale el aviso: importar las rondas ya jugadas y no
      // conseguirlo cambia lo que hay que hacer después.
      setErrorDatos(describeError(error));
      return null;
    }
  }, []);

  function handleTournamentOrder() {
    if (!activeTournament || playerChoice.length === 0) return;
    
    // Redirect to old ranking site for 2021 scoring system
    if (activeTournament.scoringSystem === '2021-04-01') {
      window.location.href = 'https://sanguosha.es/alvaro/ranking';
      return;
    }

    // Auto-fill the continuation torneo ID
    setLastTorneoId(activeTournament.torneoId.toString());
    
    // Filtrar el orden original para incluir solo los jugadores actuales
    const tournamentOrder = activeTournament.jugadoresOrdenOriginal.filter(player => 
      playerChoice.includes(player)
    );
    
    // Reordenar playerChoice y playerScores según el orden del torneo
    const newPlayerScores = reordenarPorNombre(playerScores, playerChoice, tournamentOrder);
    
    setPlayerChoice(tournamentOrder);
    setPlayerScores(newPlayerScores);

    // Importar las rondas ya jugadas del torneo (ver ./continuarTorneo.ts)
    fetchTournamentData(activeTournament.torneoId.toString()).then(tournamentData => {
      if (tournamentData && tournamentData.size > 0) {
        const importadas = rondasDeTorneo(tournamentData, tournamentOrder);
        
        // Actualizar los scores con los datos importados
        if (importadas.playerScores.length > 0) {
          setPlayerScores(importadas.playerScores);
          setGameScores(importadas.gameScores);
        }
      }
    });
  }

  // Verificar historial de torneos cuando cambian los jugadores. Depende de la
  // mesa como cadena, no del array: reordenar (Randomize, Continue Tournament)
  // no cambia la mesa y no tiene por qué volver a comprobarla.
  const claveMesaActual = claveDeMesa(playerChoice);
  useEffect(() => {
    checkTournamentHistory(claveMesaActual ? claveMesaActual.split("\u0000") : []);
  }, [claveMesaActual, checkTournamentHistory]);

  /** El campo es un input de texto: sólo vale como id un entero positivo. */
  const torneoIdParaBD = useMemo(() => {
    const n = parseInt(lastTorneoId, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [lastTorneoId]);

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
      scoringSystem: SCORING_SYSTEM,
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
    (partida: RawDataPartida) => {
      const jugadores = partida.jugadores;
      const { playerScores: scores, gameScores: games } =
        puntuacionesDesdeRawData(partida, personajes);

      setPlayerChoice(jugadores);
      setPlayerScores(scores);
      setGameScores(games);
      setIntroductionOrder(jugadores);
      setOriginalPlayerOrder([]);
      setHasBeenRandomized(false);
      setGameDescription(partida.descripcion);
      setLastTorneoId(partida.torneoId === null ? "" : String(partida.torneoId));
      setFechaImportada(partida.fecha);
      // Las mesas compartidas eran de la partida que hubiera antes.
      setMesasRonda({});
      // Un Raw Data trae las rondas ya jugadas: lo normal es revisar y guardar.
      // Si quedan rondas por jugar, se sigue desde la mesa de la siguiente.
      setPaso(scores.some((r) => r.some((p) => p.role)) ? 4 : 2);
    },
    [
      personajes,
      setGameDescription,
      setGameScores,
      setLastTorneoId,
      setMesasRonda,
      setPlayerChoice,
      setPlayerScores,
    ]
  );

  const handleGuardado = useCallback(
    (resultado: CrearTorneoResultado) => {
      // Apuntar el torneo recién creado para que las rondas siguientes se
      // añadan a él en lugar de abrir otro. Es lo que antes había que copiar a
      // mano en "Continuación de torneo".
      setLastTorneoId(String(resultado.torneo_id));
    },
    [setLastTorneoId]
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
    if (ronda !== null && ronda >= 1 && ronda <= playerChoice.length) {
      setCurrentRound(ronda);
      setIsOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sólo al montar (ver arriba): con dependencias, cada cambio de la mesa reabriría el modal
  }, []);

  function openModal(round: number) {
    setCurrentRound(round);
    setIsOpen(true);
  }

  function closeModal() {
    // Cancel y clic fuera: el borrador de la ronda se conserva (reabrirla lo
    // recupera), pero ya no se reabre solo al recargar.
    escribirBorradores(cerrado(leerBorradores()));
    setCurrentRound(0);
    setIsOpen(false);
  }

  /**
   * `destino`: "mesa" es "Siguiente ronda" (a la mesa de la siguiente, o a
   * guardar si no quedan); "guardar" es "Guardar sesión", que va al paso
   * Guardar aunque queden rondas.
   */
  function submitRoundData(
    player: PlayerScore[],
    game: GameScore,
    destino: DestinoTrasRonda = "mesa"
  ) {
    // Si currentRound está fuera de rango, extender los arrays
    let newPlayerScores = [...playerScores];
    let newGameScores = [...gameScores];
    
    if (currentRound > newPlayerScores.length) {
      // Extender arrays hasta incluir currentRound
      while (newPlayerScores.length < currentRound) {
        newPlayerScores.push(player.map(() => playerScoreVacio()));
      }
    }
    // gameScores puede ser más corto que playerScores (datos de antes, o una
    // importación): se alarga por separado para que el ganador, el nivel y el
    // ranked de esta ronda no se pierdan.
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
    
    setPlayerScores(newPlayerScores);
    setGameScores(newGameScores);
    closeModal();

    // El asistente pasa a la mesa de la siguiente ronda, o a guardar.
    const siguiente = siguienteRondaSinEnviar(newPlayerScores, playerChoice.length);
    setPaso(destino === "guardar" ? 4 : pasoTrasEnviar(siguiente));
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
   * Las puntuaciones sin las rondas de Continue Tournament (ver
   * `limpiarImportadas`). Si había alguna, también vacía su nivel y ranked y
   * "Continuación de torneo".
   */
  function quitarImportadas(): PlayerScore[][] {
    const limpio = limpiarImportadas(playerScores, gameScores);
    if (limpio.habiaImportadas) {
      setGameScores(limpio.gameScores);
      setLastTorneoId("");
    }
    return limpio.playerScores;
  }
  function handleRandomize() {
    if (playerChoice.length === 0) return;
    
    // Guardar el orden original solo la primera vez que se randomiza
    if (!hasBeenRandomized) {
      setOriginalPlayerOrder([...playerChoice]);
      setHasBeenRandomized(true);
    }
    
    // Otro orden de asiento ya no es la continuación del torneo: sus rondas
    // importadas se vacían y la partida pasa a ser un torneo nuevo.
    const cleanedScores = quitarImportadas();
    
    const shuffledIndices = getShuffledIndices(playerChoice.length);
    const newPlayerChoice = shuffledIndices.map(i => playerChoice[i]);
    const newPlayerScores = cleanedScores.map(round => shuffledIndices.map(i => round[i]));
    
    setPlayerChoice(newPlayerChoice);
    setPlayerScores(newPlayerScores);
  }

  function handleRestoreOriginalOrder() {
    // Usar el orden de introducción del componente en lugar del orden guardado
    // Filtrar introductionOrder para incluir solo los jugadores actuales
    const filteredIntroductionOrder = introductionOrder.filter(player => playerChoice.includes(player));
    const orderToRestore = filteredIntroductionOrder.length > 0 ? filteredIntroductionOrder : originalPlayerOrder;
    if (orderToRestore.length === 0) return;
    
    // Otro orden de asiento ya no es la continuación del torneo: sus rondas
    // importadas se vacían y la partida pasa a ser un torneo nuevo.
    const cleanedScores = quitarImportadas();
    
    // Restaurar los scores al orden original
    const newPlayerScores = reordenarPorNombre(cleanedScores, playerChoice, orderToRestore);
    
    setPlayerChoice(orderToRestore);
    setPlayerScores(newPlayerScores);
  }

  /**
   * El selector de jugadores ha cambiado (paso 1): es otra mesa, así que se
   * vacían las rondas y se olvida todo lo que era de la anterior.
   */
  function cambiarJugadores(selectedValues: string[]) {
    setPlayerChoice(selectedValues);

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
    // las rondas, que se vacían aquí abajo.
    setFechaImportada(null);

    setPlayerScores(
      Array.from({ length: selectedValues.length }, () =>
        Array.from({ length: selectedValues.length }, playerScoreVacio)
      )
    );
    setGameScores(
      Array.from({ length: selectedValues.length }, gameScoreVacio)
    );
    // Resetear estados de randomización cuando cambian los jugadores
    setOriginalPlayerOrder([]);
    // Fallo conocido, pendiente de otra sesión: esto pisa el
    // setIntroductionOrder(updatedIntroductionOrder) de arriba, así que el
    // orden de introducción siempre queda vacío y "Restore Original Order"
    // acaba usando `originalPlayerOrder`.
    setIntroductionOrder([]);
    setHasBeenRandomized(false);
    // Limpiar ID de continuación de torneo porque cambió la lista de jugadores
    setLastTorneoId("");
    // Las mesas compartidas eran de otra mesa de jugadores.
    setMesasRonda({});
  }

  const hayJugadores = playerChoice.length >= 5 && playerChoice.length <= 10;

  /** La mesa compartida de una ronda, sólo si sigue valiendo para esta mesa. */
  const mesaDeRonda = (ronda: number) => {
    const m = mesasRonda[String(ronda)];
    return mesaVigente(m, playerChoice) ? m : null;
  };
  const mesaDeLaRonda = mesaDeRonda(rondaEnCurso);

  /** Con qué nivel y ranked se propone la mesa nueva (sin mesa: ronda anterior o automático). */
  const valoresMesaNueva = valoresInicialesRonda(gameScores, rondaEnCurso, nivelAutomatico);

  /** Pasos 3 y 4 cuando ya no queda ninguna ronda por jugar. */
  const todasApuntadas = hayJugadores && rondaPendiente === null && (
    <div className="text-sm text-gray-700">
      <p className="mb-2">
        Todas las rondas están apuntadas. Para corregir una, usa el «+» de su fila
        en la tabla.
      </p>
      <button
        type="button"
        className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800"
        onClick={() => setPaso(4)}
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
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-expanded={viaBdAbierta}
          aria-controls="via-bd"
          className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800"
          onClick={() => {
            viaElegida.current = true;
            setViaBdAbierta((v) => !v);
          }}
        >
          💾 Insertar en la BD
        </button>
        <button
          type="button"
          aria-expanded={viaRawAbierta}
          aria-controls="via-raw"
          className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-200 rounded-lg hover:bg-gray-300 focus:ring-4 focus:outline-none focus:ring-gray-300"
          onClick={() => {
            viaElegida.current = true;
            setViaRawAbierta((v) => !v);
          }}
        >
          📋 Raw Data
        </button>
      </div>
      {/*
        Las dos vías van siempre montadas y sólo se ocultan con `hidden`: si se
        cerrara la de la BD con un guardado en vuelo, GuardarPartida perdería su
        estado (y el resultado) al desmontarse. Es la misma razón por la que el
        StepContent de este paso no se desmonta al plegarse.
      */}
      <div id="via-bd" hidden={!viaBdAbierta}>
        <GuardarPartida
          auth={auth}
          filas={filasParaBD}
          muertos={muertos}
          jugadores={playerChoice}
          torneoId={torneoIdParaBD}
          descripcion={gameDescription}
          /* La del Raw Data importado si hay uno; si no, la de hoy. */
          fecha={fechaPartida}
          scoringSystem={SCORING_SYSTEM}
          partidas={datosPartidas.partidas}
          rondasIncompletas={datosPartidas.incompletas}
          personajesSinResolver={sinResolver}
          catalogoCargado={personajes !== null}
          catalogo={personajes}
          onGuardado={handleGuardado}
        />
      </div>
      <div id="via-raw" hidden={!viaRawAbierta}>
        <RawData texto={rawText} vacio={filasParaBD.length === 0} />
      </div>
    </>
  ) : (
    <p className="text-sm text-gray-700">Primero elige entre 5 y 10 jugadores.</p>
  );

  return (
    <div className="Ranking-component">
      <Navbar />
      <h1 className="text-3xl font-bold underline m-6">Generador de puntuaciones 2024-2026</h1>
      <SesionOrganizador auth={auth} />
      {/* La base de datos no responde: qué deja de funcionar (ver el componente). */}
      {errorDatos !== null && (
        <ErrorDatosRanking
          detalle={errorDatos}
          fechaCache={cacheJugadores?.fecha ?? null}
          onReintentar={refrescarDatos}
          reintentando={updateStatus === 'updating'}
        />
      )}
      <div className="mx-auto max-w-3xl px-2 text-left">
      <Stepper nonLinear activeStep={paso} orientation="vertical">
        <Step key="empezar" completed={hayJugadores}>
          <StepButton onClick={() => setPaso(0)}>Empezar: nueva partida o importar</StepButton>
          <StepContent>
            <p className="mb-2 text-sm text-gray-700">
              Una partida nueva se monta eligiendo los jugadores. Si alguien te ha
              pasado el Raw Data de una partida, impórtalo y revisa la tabla.
            </p>
            <button
              type="button"
              className="mb-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800"
              onClick={() => setPaso(1)}
            >
              🆕 Nueva partida
            </button>
            {/*
              Importar un Raw Data va aquí, antes del selector, porque cargar
              reconstruye la mesa desde cero: el orden de la pantalla es el orden en
              que se hacen las cosas.
            */}
            <ImportarRawData
              sistemaEsperado={SCORING_SYSTEM}
              nivelesValidos={NIVELES_PARTIDA}
              personajes={personajes}
              hayDatos={filasParaBD.length > 0}
              onImportar={importarRawData}
            />
          </StepContent>
        </Step>
        <Step key="jugadores" completed={hayJugadores}>
          <StepButton onClick={() => setPaso(1)}>Jugadores y orden de asiento</StepButton>
          <StepContent>
            <PasoJugadores
              meses={monthsFilter}
              onCambiarMeses={setMonthsFilter}
              estadoActualizacion={updateStatus}
              onActualizar={refrescarDatos}
              opciones={playerOptions}
              jugadores={playerChoice}
              onCambiarJugadores={cambiarJugadores}
              mensajeTorneo={tournamentCheckMessage}
              torneoId={lastTorneoId}
              onCambiarTorneoId={setLastTorneoId}
              aleatorizado={hasBeenRandomized}
              onAleatorizar={handleRandomize}
              onRestaurarOrden={handleRestoreOriginalOrder}
              torneoActivo={activeTournament}
              onContinuarTorneo={handleTournamentOrder}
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
                  key={`${rondaPendiente}-${firmaMesa(playerChoice)}`}
                  auth={auth}
                  ronda={rondaPendiente}
                  jugadores={playerChoice}
                  nivelInicial={valoresMesaNueva.nivel}
                  isRankedInicial={valoresMesaNueva.isRanked}
                  avisoNivel={avisoNivel}
                  torneoId={torneoIdParaBD}
                  mesaGuardada={mesasRonda[String(rondaPendiente)] ?? null}
                  onCreada={(m) => {
                    setMesasRonda({ ...mesasRonda, [String(rondaPendiente)]: m });
                  }}
                  onDescartar={() => {
                    const { [String(rondaPendiente)]: _descartada, ...resto } = mesasRonda;
                    void _descartada;
                    setMesasRonda(resto);
                  }}
                  onCerrarRonda={() => setPaso(3)}
                  personajes={personajes}
                />
              </>
            )}
          </StepContent>
        </Step>
        <Step key="cerrar" disabled={!hayJugadores}>
          <StepButton onClick={() => setPaso(3)}>
            {rondaPendiente === null
              ? "Cerrar la ronda: todas apuntadas"
              : `Cerrar la ronda ${rondaPendiente}: roles, vivos y ganador`}
          </StepButton>
          <StepContent>
            {todasApuntadas}
            {rondaPendiente !== null && (
              <>
                <p className="mb-2 text-sm text-gray-700">
                  Al acabar la partida, marca el rol de cada jugador, quién sigue vivo
                  y el bando ganador.
                  {mesaDeLaRonda
                    ? " Los personajes y el rey vienen de la mesa compartida."
                    : " Esta ronda no tiene mesa compartida: los personajes se apuntan en el formulario."}
                </p>
                <button
                  type="button"
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800"
                  onClick={() => openModal(rondaPendiente)}
                >
                  ✍️ Cerrar la ronda {rondaPendiente}
                </button>
              </>
            )}
          </StepContent>
        </Step>
        <Step key="guardar" disabled={!hayJugadores}>
          <StepButton onClick={() => setPaso(4)}>Guardar la sesión o copiar el Raw Data</StepButton>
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
        <a
          href="/docs/Puntuaciones_2024_v2.pdf"
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-600 underline"
        >
          Puntuaciones 2024 en PDF
        </a>
      </p>
      <div className="table w-full p-2">
        <TablaPuntuaciones jugadores={playerChoice} playerScores={playerScores} onAbrirRonda={openModal} />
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
          <RankingModal
            // Un montaje por ronda: el modal lee su borrador al montarse.
            key={currentRound}
            mesaRonda={mesaDeRonda(currentRound)}
            personajes={personajes}
            valoresIniciales={valoresInicialesRonda(
              gameScores,
              currentRound,
              nivelAutomatico,
              mesaDeRonda(currentRound)
            )}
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
        </Modal>
      </div>
    </div>
  );
};

export default Ranking;
