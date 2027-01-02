import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { leerFinalMesa, leerMesaHost } from "../supabase/mesaCompartida";
import type { FinalMesa } from "../Mesa/estadoMesa";
import {
  datosDesdeMesa,
  datosFinalesDesdeMesa,
  type DestinoTrasRonda,
  type MesaRondaGuardada,
} from "../Ranking/mesaRonda";
import "./RankingModal.css";
import {
  baseDeRonda,
  borradorDeRonda,
  conBorrador,
  escribirBorradores,
  firmaMesa,
  leerBorradores,
  sinBorrador,
  type DatosRondaBorrador,
} from "./borrador";
import { esNivelPartida, NIVELES_PARTIDA } from "../Ranking/niveles";
import {
  listarNombres,
  type AvisoNivel,
  type ValoresInicialesRonda,
} from "../Ranking/datosRonda";
import { formatearNivel } from "../Ranking/formatoRawData";
import {
  materialRenderers,
  materialCells,
} from "@jsonforms/material-renderers";
import { JsonForms } from "@jsonforms/react";
import { SIN_FASE } from "./config";
import {
  camposDatosAdicionales,
  datosAcotados,
  fasesEspiaDeRonda,
  maximosRonda,
  ultimosCuatroImplicitoDeRonda,
  type MaximosRonda,
  nombresEspias,
  nombresRebeldes,
  puntuarRonda,
  SIN_ASESINO,
  validarRonda,
  type DatosAdicionales,
  type JugadorRonda,
} from "./puntos";
import { SISTEMA_ACTUAL, type ReglasSistema } from "./sistemas";
import {
  claveKills,
  CONFIG_DATOS_ADICIONALES,
  conRey,
  datosConAsesino,
  datosConBorrador,
  datosConEspias,
  datosConUltimosCuatro,
  datosInicialesJugadores,
  esquemaDatosAdicionales,
  esquemaJugadores,
  filasEnviadas,
  igualesPorValor,
  jugadoresParaBorrador,
  killsAcotadas,
  killsDelFormulario,
  killsMaximasDe,
  SIN_REQUERIDOS,
  uiEsquemaDatosAdicionales,
  uiEsquemaJugadores,
} from "./formularioRonda";
import type { GameScore, PlayerScore } from "../Ranking/tipos";
import {
  excelIdInicialPersonaje,
  reconciliarExcelIdPersonaje,
} from "../Ranking/personajes";
import type { Personaje } from "../data";
import { cartasDelMazo, type MazoEfectivo } from "../data/mazos";
import { despuesDePintar } from "../ui/despuesDePintar";
import { faseCargaMesa } from "./cargaMesa";
import {
  ContextoCartasPersonaje,
  PersonajeControl,
  personajeControlTester,
  type CartasPersonaje,
  type ConfigPersonaje,
} from "./PersonajeControl";

/** Los de material más el campo de personaje. Fuera del componente: estable. */
const renderers = [
  ...materialRenderers,
  { tester: personajeControlTester, renderer: PersonajeControl },
];

interface RankingModalProps {
  /**
   * El sistema de puntuación de la partida (el del torneo que se continúa, o
   * el actual en un torneo nuevo): con sus tablas se valida y se puntúa.
   */
  reglas: ReglasSistema;
  /**
   * La Mesa compartida de esta ronda (paso «Mesa de la ronda» de Ranking), ya
   * comprobada contra la mesa de jugadores, o null. Con ella el modal toma de
   * la mesa el rey, los personajes y los vivos (en sólo lectura) y, con la
   * partida terminada, los roles y el ganador; el nivel y el ranked llegan ya
   * en `valoresIniciales`.
   */
  mesaRonda: MesaRondaGuardada | null;
  /** El catálogo, o null si no ha cargado: el campo sale deshabilitado. */
  personajes: Personaje[] | null;
  /**
   * La descarga del catálogo ha fallado: con `personajes` null, distingue "aún
   * no ha llegado" de "no va a llegar", para no esperarlo para siempre
   * (./cargaMesa.ts).
   */
  catalogoFallido: boolean;
  /**
   * El mazo de esta ronda (el de su mesa, o sin mesa el del desplegable del
   * paso), ya comprobado contra el catálogo: el campo Personaje sólo ofrece
   * sus cartas (../data/mazos.ts).
   */
  mazo: MazoEfectivo;
  /**
   * Con qué nivel y ranked nace la ronda (ver `valoresParaModal`). Con
   * `nivelVisible` se leen una vez, al montar, y luego manda el desplegable;
   * sin él se usan tal cual en cada render (los de la mesa o los del paso).
   */
  valoresIniciales: ValoresInicialesRonda;
  /**
   * Si se enseñan el nivel, el ranked y el aviso de subida de nivel: sólo al
   * corregir una ronda ya apuntada (decisión del cliente). Si no, se eligen en
   * el paso «Mesa de la ronda» y aquí no se tocan.
   */
  nivelVisible: boolean;
  /**
   * Sin mesa compartida, el Rey elegido en el paso «Mesa de la ronda»: nace
   * de King si la ronda no se había apuntado ni tiene borrador. null: el de
   * siempre (el jugador de la ronda, o el de la mesa).
   */
  reyInicial: string | null;
  /**
   * El nivel automático de la mesa, o null si no ha llegado. Si la ronda nace
   * con el automático y nadie toca el desplegable, lo sigue cuando cambia.
   */
  nivelAutomatico: number | null;
  /** "Puede que hoy suba de nivel", o null. */
  avisoNivel: AvisoNivel | null;
  players: string[];
  currentRound: number;
  previousPoints?: PlayerScore[];
  previousScore?: GameScore;
  handleClose: () => void;
  /**
   * Apunta la ronda. false si el navegador no la ha podido guardar: entonces el
   * modal no se cierra y el borrador se conserva.
   */
  submitRoundData: (
    points: PlayerScore[],
    score: GameScore,
    destino: DestinoTrasRonda
  ) => boolean;
  /**
   * Si al apuntar esta ronda ya no queda ninguna (`esUltimaRonda`): entonces
   * sólo se ofrece "Guardar sesión", porque "Siguiente ronda" también
   * llevaría a guardar.
   */
  esUltimaRonda: boolean;
}

const RankingModal = ({
  reglas,
  mesaRonda,
  personajes,
  catalogoFallido,
  mazo,
  valoresIniciales,
  nivelVisible,
  reyInicial,
  nivelAutomatico,
  avisoNivel,
  players,
  currentRound,
  previousPoints,
  previousScore,
  handleClose,
  submitRoundData,
  esUltimaRonda,
}: RankingModalProps) => {
  // 2011: cada jugador suma sus kills (campo "Kills" y "Who killed the King?").
  const conKills = reglas.killsPorJugador === true;
  const initialData = datosInicialesJugadores(
    players,
    previousPoints,
    previousScore,
    currentRound,
    conKills
  );
  /*
   * Borrador (ver ./borrador.ts). Se calcula UNA vez al montar: react-modal
   * desmonta el contenido al cerrarse y Ranking pasa key={currentRound}, así
   * que cada apertura de una ronda es un montaje nuevo. La base y la mesa se
   * congelan aquí a propósito: describen la ronda tal como estaba al abrirla.
   */
  const [{ mesa, base, borrador }] = useState(() => {
    const mesa = firmaMesa(players);
    const base = baseDeRonda(players, previousPoints, previousScore);
    const borrador = borradorDeRonda(leerBorradores(), mesa, currentRound, base, new Date());
    return { mesa, base, borrador };
  });

  /*
   * Nivel y ranked de ESTA ronda (van a `partidas.nivel` / `is_ranked`).
   *
   * Del borrador sólo se recupera lo que alguien tocó. Lo no tocado se vuelve
   * a heredar: entre que se escribió el borrador y ahora puede haberse enviado
   * la ronda anterior con otro nivel, y ése es el que vale.
   */
  const [datosRonda, setDatosRonda] = useState<DatosRondaBorrador>(() => {
    const b = borrador?.ronda;
    return {
      nivel: b?.nivelTocado ? b.nivel : valoresIniciales.nivel,
      nivelTocado: b?.nivelTocado ?? false,
      isRanked: b?.rankedTocado ? b.isRanked : valoresIniciales.isRanked,
      rankedTocado: b?.rankedTocado ?? false,
    };
  });
  const [origenNivel] = useState(valoresIniciales.origenNivel);
  /*
   * Los que valen. Ocultos, los que manda Ranking en cada render (el paso
   * puede seguir al nivel automático, que llega de la BD después de abrir) y
   * nada del borrador: lo que se guarda tiene que ser lo que se vio en el paso.
   * Memorizado por valor: es dependencia del efecto que escribe el borrador.
   */
  const nivelOculto = valoresIniciales.nivel;
  const rankedOculto = valoresIniciales.isRanked;
  const valoresRonda = useMemo<DatosRondaBorrador>(
    () =>
      nivelVisible
        ? datosRonda
        : { nivel: nivelOculto, isRanked: rankedOculto, nivelTocado: false, rankedTocado: false },
    [nivelVisible, datosRonda, nivelOculto, rankedOculto]
  );
  const nivel = valoresRonda.nivel;

  // Los niveles de los jugadores llegan de la base de datos después de montar
  // la página (y al recargar con el modal abierto, después de abrirlo). Si la
  // ronda nació con el automático y nadie ha tocado el desplegable, lo sigue.
  useEffect(() => {
    if (!nivelVisible) return;
    if (datosRonda.nivelTocado || origenNivel !== "automatico") return;
    if (nivelAutomatico === null || !esNivelPartida(nivelAutomatico)) return;
    if (datosRonda.nivel === Number(nivelAutomatico)) return;
    setDatosRonda((d) => ({ ...d, nivel: Number(nivelAutomatico) }));
  }, [datosRonda.nivel, datosRonda.nivelTocado, nivelAutomatico, origenNivel, nivelVisible]);

  // Ver datosConBorrador: un personaje vaciado no vuelve desde la ronda enviada.
  const datosIniciales = datosConBorrador(initialData, borrador?.jugadores);
  const rondaEnviada = previousPoints?.some((p) => p?.role) ?? false;
  // Sin mesa, el Rey del paso, con la misma condición que el de la mesa
  // (`aplicarMesa`): la primera vez de la ronda. Con borrador manda lo marcado.
  const [playersData, setPlayersData] = useState(() =>
    reyInicial && !mesaRonda && !rondaEnviada && !borrador
      ? conRey(datosIniciales as typeof initialData, players, reyInicial)
      : (datosIniciales as typeof initialData)
  );
  const [excelIdsPersonaje, setExcelIdsPersonaje] = useState<Record<string, number | null>>(
    () => {
      const filas: Record<string, number | null> = {};
      for (let indice = 0; indice < players.length; indice += 1) {
        const player = players[indice];
        const nombre = datosIniciales[`${player}_personaje` as keyof typeof datosIniciales];
        // El borrador manda; si no, la fila con la que se envió la ronda.
        const excelIdGuardado =
          borrador?.excelIdsPersonaje[player] ??
          previousPoints?.[indice]?.excelIdPersonaje ??
          undefined;
        filas[player] = excelIdInicialPersonaje(
          personajes,
          typeof nombre === "string" ? nombre : null,
          excelIdGuardado,
          nivel
        );
      }
      return filas;
    }
  );
  const excelIdsPersonajeElegidas = useRef<Record<string, number | null>>({});
  const cambiarExcelIdPersonaje = useCallback((player: string, fila: number | null) => {
    excelIdsPersonajeElegidas.current[player] = fila;
    setExcelIdsPersonaje((actuales) => ({ ...actuales, [player]: fila }));
  }, []);
  /*
   * La Mesa compartida de la ronda: de ahí salen los personajes (cada jugador
   * eligió el suyo) y el rey. Se lee la vista del host (leer_mesa_host), que
   * incluye los stealth sin revelar: al guardar va la carta real.
   *
   * Se lee sola una vez al montar, y luego con "Actualizar desde la mesa". No
   * espera al catálogo: vivos, rey, roles y ganador no lo necesitan, y los
   * nombres de las cartas se ponen cuando llega (`excelIdsMesa`). Los
   * personajes que vienen de la mesa salen en sólo lectura; los que faltan
   * siguen editables.
   * El rey sólo se toma si la ronda no se había enviado ni tenía borrador: si
   * no, manda lo que el host ya marcó.
   */
  const [jugadoresDesdeMesa, setJugadoresDesdeMesa] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  /*
   * Desde el script 33 la mesa sabe además quién ha muerto y, al terminar la
   * partida (leer_final_mesa), los roles. Alive se aplica siempre, como el
   * personaje, y sale en sólo lectura (se corrige en la Mesa). Los roles y el
   * ganador deducido se aplican solos UNA vez por ronda (`finalAplicado`, que
   * se guarda en el borrador) y después sólo con "Actualizar desde la mesa":
   * reabrir el modal no deshace lo que el host haya corregido a mano.
   */
  const [aliveDesdeMesa, setAliveDesdeMesa] = useState<ReadonlySet<string>>(() => new Set());
  const [finalAplicado, setFinalAplicado] = useState(() => borrador?.finalAplicado === true);
  const [estadoMesaRonda, setEstadoMesaRonda] = useState<{
    cargando: boolean;
    error: string | null;
    sinPersonaje: string[];
    sinDinastia: string[];
    /** Null: sin respuesta de leer_final_mesa (aún, o falló). */
    terminada: boolean | null;
    /** Se acaban de aplicar los roles y el ganador de la mesa. */
    rolesAplicados: boolean;
    sinRol: string[];
    avisoGanador: string | null;
    errorFinal: string | null;
  }>({
    // Con mesa, ya "cargando" desde el primer pintado: el efecto que la lee
    // corre después, y entretanto el recuadro decía "0 de N".
    cargando: mesaRonda !== null,
    error: null,
    sinPersonaje: [],
    sinDinastia: [],
    terminada: null,
    rolesAplicados: false,
    sinRol: [],
    avisoGanador: null,
    errorFinal: null,
  });
  /**
   * Las cartas de la última lectura de la mesa, por jugador (null: aún sin
   * leer). Van aparte del resto porque sus nombres necesitan el catálogo, que
   * puede llegar después (o no llegar): vivos, rey, roles y ganador no lo
   * necesitan y se aplican en cuanto se lee la mesa. Ver el efecto de abajo.
   */
  const [excelIdsMesa, setExcelIdsMesa] = useState<Record<string, number> | null>(null);
  const mesaAplicada = useRef(false);
  const aplicarMesa = useCallback(
    async (tomarRey: boolean, tomarFinal: boolean) => {
      if (!mesaRonda) return;
      setEstadoMesaRonda((e) => ({ ...e, cargando: true, error: null }));
      try {
        const leida = await leerMesaHost(mesaRonda.id, mesaRonda.claveHost);
        if (!leida) {
          setEstadoMesaRonda((e) => ({
            ...e,
            cargando: false,
            error: "La mesa de esta ronda ya no existe (caducó o se perdió la clave).",
          }));
          return;
        }
        // Los roles van aparte: si fallan, se aplica lo demás y se avisa.
        let final: FinalMesa | null = null;
        let errorFinal: string | null = null;
        try {
          final = await leerFinalMesa(mesaRonda.id, mesaRonda.claveHost);
        } catch (e: unknown) {
          errorFinal = e instanceof Error ? e.message : String(e);
        }
        const df = datosFinalesDesdeMesa(leida, final, players);
        const aplicarFinal = tomarFinal && final?.terminada === true;
        const d = datosDesdeMesa(leida, players);
        // Los nombres de las cartas, cuando haya catálogo (efecto de abajo).
        setExcelIdsMesa(d.excelIds);
        setPlayersData((actual) => {
          let siguiente = { ...actual } as Record<string, unknown>;
          for (const [jugador, vivo] of Object.entries(d.vivos)) {
            siguiente[`${jugador}_alive`] = vivo;
          }
          if (tomarRey && d.rey) siguiente = conRey(siguiente, players, d.rey);
          if (aplicarFinal) {
            for (const [jugador, rol] of Object.entries(df.roles)) {
              siguiente[`${jugador}_role`] = rol;
            }
            // Un Rey que quedó en el formulario (el de por defecto) y del que
            // la mesa no sabe el rol: sobra, el de la mesa es el bueno.
            if (Object.values(df.roles).includes("King")) {
              for (const jugador of players) {
                const clave = `${jugador}_role`;
                if (!(jugador in df.roles) && siguiente[clave] === "King") siguiente[clave] = "Rebel";
              }
            }
            if (df.ganador) siguiente.winner = df.ganador;
          }
          return siguiente as typeof actual;
        });
        setAliveDesdeMesa(new Set(Object.keys(d.vivos)));
        if (aplicarFinal) setFinalAplicado(true);
        setEstadoMesaRonda({
          cargando: false,
          error: null,
          sinPersonaje: d.sinPersonaje,
          sinDinastia: d.sinDinastia,
          terminada: final?.terminada ?? null,
          rolesAplicados: aplicarFinal,
          sinRol: final?.terminada
            ? Object.keys(d.vivos).filter((j) => !(j in df.roles))
            : [],
          avisoGanador: aplicarFinal ? df.avisoGanador : null,
          errorFinal,
        });
      } catch (e: unknown) {
        setEstadoMesaRonda((s) => ({
          ...s,
          cargando: false,
          error: `No se ha podido leer la mesa: ${e instanceof Error ? e.message : String(e)}`,
        }));
      }
    },
    [mesaRonda, players]
  );
  useEffect(() => {
    if (mesaAplicada.current || !mesaRonda) return;
    mesaAplicada.current = true;
    // Sólo la primera vez de la ronda (ni enviada ni ya aplicada antes).
    void aplicarMesa(!rondaEnviada && !borrador, !rondaEnviada && borrador?.finalAplicado !== true);
  }, [aplicarMesa, mesaRonda, rondaEnviada, borrador]);

  /*
   * Los personajes de la mesa en el formulario, en cuanto están a la vez la
   * lectura de la mesa y el catálogo (con mala red, el catálogo puede llegar
   * después de abrir el modal, o no llegar). Cada lectura nueva de la mesa
   * ("Actualizar desde la mesa") los vuelve a poner.
   *
   * Va ANTES del efecto que reconcilia el excelId con el nombre (más abajo),
   * y la elección se apunta en `excelIdsPersonajeElegidas` antes de cambiar el
   * estado: esa reconciliación corre en el mismo commit con el nombre viejo,
   * y sin la marca cambiaría la carta de la mesa por otra versión del mismo
   * nombre.
   */
  useEffect(() => {
    if (!excelIdsMesa || !personajes) return;
    const porId = new Map(personajes.map((p) => [p.excelId, p]));
    const nombres: Record<string, string> = {};
    for (const [jugador, excelId] of Object.entries(excelIdsMesa)) {
      const carta = porId.get(excelId);
      if (carta) {
        nombres[jugador] = carta.nombre;
        excelIdsPersonajeElegidas.current[jugador] = excelId;
      }
    }
    setExcelIdsPersonaje((actuales) => {
      const siguientes = { ...actuales };
      for (const jugador of Object.keys(nombres)) siguientes[jugador] = excelIdsMesa[jugador];
      return siguientes;
    });
    setPlayersData((actual) => {
      const siguiente = { ...actual } as Record<string, unknown>;
      for (const [jugador, nombre] of Object.entries(nombres)) {
        siguiente[`${jugador}_personaje`] = nombre;
      }
      return siguiente as typeof actual;
    });
    setJugadoresDesdeMesa(new Set(Object.keys(nombres)));
  }, [excelIdsMesa, personajes]);

  // Qué falta de la mesa: el aviso de la cabecera y el bloqueo de los botones
  // que apuntan la ronda (lo que llega sobrescribe vivos, rey, roles y ganador).
  const faseCarga = faseCargaMesa({
    hayMesa: mesaRonda !== null,
    cargando: estadoMesaRonda.cargando,
    error: estadoMesaRonda.error,
    excelIdsMesa,
    hayCatalogo: personajes !== null,
    catalogoFallido,
  });

  // Las cartas del campo Personaje van por contexto, NO por el config: los
  // controles de material copian el config entero en cada render (ver
  // `CartasPersonaje` en ./PersonajeControl.tsx). No meter nada grande en el
  // config de JsonForms.
  //
  // El catálogo va tal cual, sin copiarlo: las sugerencias del selector se
  // guardan en caché por la identidad del array (sugerenciasPersonajeCompartidas),
  // y una copia por apertura del modal las volvía a ordenar cada vez.
  //
  // Se ofrecen las cartas del mazo de la ronda (las mismas que la mesa); el
  // catálogo entero va aparte para que una carta ya apuntada fuera del mazo
  // no salga en rojo. `cartasDelMazo` devuelve siempre el mismo array.
  const cartasPersonaje = useMemo<CartasPersonaje>(
    () => ({
      personajes: personajes ? cartasDelMazo(personajes, mazo.mazo) : null,
      catalogo: personajes,
    }),
    [personajes, mazo.mazo]
  );
  // Memorizado: un objeto nuevo en cada render haría que JsonForms volviera a
  // repartir el config a todos los controles en cada pulsación.
  const configJugadores = useMemo(
    () => ({
      generateId: true,
      nivel,
      excelIdsSeleccionados: excelIdsPersonaje,
      onCambiarExcelIdSeleccionado: cambiarExcelIdPersonaje,
      jugadoresDesdeMesa,
    } satisfies ConfigPersonaje & { generateId: boolean }),
    [nivel, excelIdsPersonaje, cambiarExcelIdPersonaje, jugadoresDesdeMesa]
  );
  const [playersDataValid, setPlayersDataValid] = useState(true);
  const [dynamicData, setDynamicData] = useState<DatosAdicionales>(() => {
    const inicial: DatosAdicionales = {
      loyalDeathOnLastRebelDeath: previousScore?.loyalDeathOnLastRebelDeath ?? 0,
      spyRebelKilled: previousScore?.spyRebelKilled ?? 0,
      spyFinalDuel: previousScore?.spyFinalDuel ?? false,
      spyFinalTrio: previousScore?.spyFinalTrio ?? false,
      spyDeadFinalTrio: previousScore?.spyDeadFinalTrio ?? false,
      // Los de cada espía, si la ronda se envió con dos (si no, los completa
      // `datosConEspias` cuando haya dos espías marcados).
      ...(previousScore?.espiaDueloFinal != null
        ? { espiaDueloFinal: previousScore.espiaDueloFinal }
        : {}),
      ...(previousScore?.trioFinalPorEspia
        ? { trioFinalPorEspia: previousScore.trioFinalPorEspia }
        : {}),
      ...(previousScore?.rebeldesMatadosPorEspia
        ? { rebeldesMatadosPorEspia: previousScore.rebeldesMatadosPorEspia }
        : {}),
      // 2011: quién mató al Rey (lo normaliza `datosConAsesino`).
      ...(conKills ? { quienMatoAlRey: previousScore?.quienMatoAlRey ?? SIN_ASESINO } : {}),
      // 2026 (config2026.ts). Siempre con valor: el schema los exige cuando se
      // preguntan, y un borrador de antes no los trae.
      firstRoundWin: previousScore?.firstRoundWin ?? false,
      spyFinalStage: previousScore?.spyFinalStage ?? SIN_FASE,
      loyalDeathOnSpyDeath: previousScore?.loyalDeathOnSpyDeath ?? 0,
      rebelDeathOnSpyDeath: previousScore?.rebelDeathOnSpyDeath ?? 0,
      spyLastFourLoyalDead: previousScore?.spyLastFourLoyalDead ?? false,
      ...(previousScore?.faseFinalPorEspia ? { faseFinalPorEspia: previousScore.faseFinalPorEspia } : {}),
      ...(previousScore?.lealesMuertosPorEspia
        ? { lealesMuertosPorEspia: previousScore.lealesMuertosPorEspia }
        : {}),
      ...(previousScore?.rebeldesMuertosPorEspia
        ? { rebeldesMuertosPorEspia: previousScore.rebeldesMuertosPorEspia }
        : {}),
      ...(previousScore?.ultimosCuatroPorEspia
        ? { ultimosCuatroPorEspia: previousScore.ultimosCuatroPorEspia }
        : {}),
    };
    return borrador ? ({ ...inicial, ...borrador.dinamicos } as DatosAdicionales) : inicial;
  });

  /*
   * El modal mide lo que de verdad se ve (ver .rm-content en RankingModal.css).
   * Firefox para Android pinta su barra encima del fondo del viewport de
   * `position: fixed`, y con `bottom: 0` el pie con los botones quedaba
   * debajo, imposible de pulsar. visualViewport descuenta esa barra (y el
   * teclado); `offsetTop` cubre el caso en que el navegador desplaza la vista
   * al abrirse el teclado. En escritorio la media query ignora las variables.
   *
   * Con el teclado, el grueso del trabajo lo hace `interactive-widget=
   * resizes-content` (index.html): la página entera se encoge y el borde de
   * abajo pasa a ser el teclado. Esto queda para Safari, que ignora esa
   * etiqueta, y para la barra de Firefox.
   *
   * Se lee en el siguiente fotograma y no en el evento: al encogerse el modal
   * el contenido se recoloca y el navegador puede volver a desplazar la vista;
   * leyendo dentro del evento se aplicaba un `offsetTop` ya viejo, y el modal
   * se quedaba por encima del teclado dejando ver la pantalla de detrás.
   */
  useEffect(() => {
    const vista = window.visualViewport;
    if (!vista) return;
    const raiz = document.documentElement;
    let fotograma: number | null = null;
    const aplicar = () => {
      fotograma = null;
      raiz.style.setProperty("--rm-alto-visible", `${vista.height}px`);
      raiz.style.setProperty("--rm-arriba-visible", `${vista.offsetTop}px`);
    };
    const programar = () => {
      if (fotograma !== null) cancelAnimationFrame(fotograma);
      fotograma = requestAnimationFrame(aplicar);
    };
    aplicar();
    vista.addEventListener("resize", programar);
    vista.addEventListener("scroll", programar);
    window.addEventListener("resize", programar);
    return () => {
      if (fotograma !== null) cancelAnimationFrame(fotograma);
      vista.removeEventListener("resize", programar);
      vista.removeEventListener("scroll", programar);
      window.removeEventListener("resize", programar);
      raiz.style.removeProperty("--rm-alto-visible");
      raiz.style.removeProperty("--rm-arriba-visible");
    };
  }, []);

  useEffect(() => {
    if (!personajes) return;
    setExcelIdsPersonaje((actuales) => {
      let cambio = false;
      const siguientes = { ...actuales };
      for (const player of players) {
        const nombre = playersData[`${player}_personaje` as keyof typeof playersData];
        const excelIdSiguiente = reconciliarExcelIdPersonaje(
          personajes,
          typeof nombre === "string" ? nombre : null,
          siguientes[player],
          excelIdsPersonajeElegidas.current[player],
          nivel
        );
        if (excelIdSiguiente !== siguientes[player]) {
          siguientes[player] = excelIdSiguiente;
          cambio = true;
        }
      }
      return cambio ? siguientes : actuales;
    });
  }, [personajes, playersData, players, nivel]);

  /*
   * Cada cambio se guarda. El primer disparo (al montar, sin que nadie haya
   * tocado nada) también escribe: es lo que marca la ronda como "abierta" para
   * reabrirla si la página se recarga ahora mismo.
   *
   * `enviado` evita que, tras apuntar la ronda, un último disparo vuelva a escribir el
   * borrador que submitModal acaba de borrar.
   */
  const enviado = useRef(false);
  useEffect(() => {
    if (enviado.current) return;
    const excelIdsGuardados: Record<string, number> = {};
    for (const player of players) {
      const fila = excelIdsPersonaje[player];
      if (fila !== null && fila !== undefined) excelIdsGuardados[player] = fila;
    }
    escribirBorradores(
      conBorrador(
        leerBorradores(),
        mesa,
        currentRound,
        {
          base,
          jugadores: jugadoresParaBorrador(players, playersData, conKills),
          excelIdsPersonaje: excelIdsGuardados,
          dinamicos: { ...dynamicData },
          ronda: valoresRonda,
          finalAplicado,
        },
        new Date()
      )
    );
  }, [playersData, excelIdsPersonaje, dynamicData, valoresRonda, finalAplicado, mesa, base, currentRound, players, conKills]);
  const [dynamicDataValid, setDynamicDataValid] = useState(true);
  /** Los errores de validación del pie: la de JsonForms resumida, y los de `validarRonda`. */
  const [additionalErrors, setAdditionalErrors] = useState<string[]>([]);

  /** Lo que `puntos.ts` necesita de cada jugador, en orden de asiento. */
  const jugadoresRonda = (): JugadorRonda[] =>
    players.map((player) => {
      const kills = (playersData as Record<string, unknown>)[claveKills(player)];
      return {
        rol: playersData[`${player}_role` as keyof typeof playersData] as string | undefined,
        vivo: Boolean(playersData[`${player}_alive` as keyof typeof playersData]),
        nombre: player,
        ...(conKills ? { kills: typeof kills === "number" ? kills : 0 } : {}),
      };
    });

  /*
   * Hasta cuánto puede valer cada recuento (leales, rebeldes y espías
   * muertos) y las kills de cada jugador (2011): las opciones de los
   * desplegables. Como cadena para los memos: los schemas sólo cambian al
   * tocar un rol o Alive?, no al escribir (el campo Personaje no pierde el foco).
   */
  const maximosActuales = maximosRonda(jugadoresRonda());
  const claveMaximos = `${maximosActuales.leales}|${maximosActuales.rebeldes}|${maximosActuales.espias}`;
  const killsMaximasActuales = conKills ? killsMaximasDe(players, jugadoresRonda(), maximosActuales) : null;
  const claveKillsMaximas = killsMaximasActuales ? players.map((p) => killsMaximasActuales[p]).join("|") : "";
  const maximos = useMemo<MaximosRonda>(() => {
    const [leales, rebeldes, espias] = claveMaximos.split("|").map(Number);
    return { leales, rebeldes, espias };
  }, [claveMaximos]);
  const killsMaximas = useMemo<Record<string, number> | undefined>(() => {
    if (!claveKillsMaximas) return undefined;
    const valores = claveKillsMaximas.split("|").map(Number);
    return Object.fromEntries(players.map((p, i) => [p, valores[i]]));
  }, [claveKillsMaximas, players]);

  // Los schemas, en ./formularioRonda.ts. Memorizados: ver allí por qué.
  const playerRoleSchema = useMemo(
    () => esquemaJugadores(players, conKills, killsMaximas),
    [players, conKills, killsMaximas]
  );
  const playerRoleUISchema = useMemo(
    () => uiEsquemaJugadores(players, aliveDesdeMesa, conKills, killsMaximas),
    [players, aliveDesdeMesa, conKills, killsMaximas]
  );
  // Un valor elegido que deja de ser posible (se revive a alguien, cambia un
  // rol) baja a su máximo (decisión del cliente). Sin cambios, los mismos datos.
  useEffect(() => {
    setDynamicData((actual) => datosAcotados(actual, maximos));
  }, [dynamicData, maximos]);
  useEffect(() => {
    if (!killsMaximas) return;
    setPlayersData((actual) => killsAcotadas(players, actual, killsMaximas));
  }, [playersData, killsMaximas, players]);

  // Ranking sólo abre el modal con 5 a 10 jugadores, que es donde hay tabla.
  // camposDatosAdicionales devuelve siempre el mismo array para el mismo
  // sistema, mesa, bando y número de espías (los de la tabla, o su versión con
  // las preguntas de dos espías), así que sirve de dependencia de los memos.
  const requeridos = camposDatosAdicionales(
    reglas,
    jugadoresRonda(),
    playersData.winner,
    SIN_REQUERIDOS
  );
  /*
   * Los espías marcados ahora, como cadena: con dos, el formulario pregunta
   * los bonus de cada uno, y si el host cambia los roles las preguntas
   * cambian con ellos.
   */
  const claveEspias = nombresEspias(jugadoresRonda()).join("\u0000");
  useEffect(() => {
    const espias = claveEspias ? claveEspias.split("\u0000") : [];
    setDynamicData((actual) => {
      const completos = datosConEspias(actual, espias);
      return igualesPorValor(actual, completos) ? actual : completos;
    });
  }, [claveEspias]);

  /*
   * 2011: los rebeldes marcados ahora, como cadena. Son las opciones de "Who
   * killed the King?", y si el elegido deja de ser rebelde vuelve a "None".
   */
  const claveRebeldes = conKills ? nombresRebeldes(jugadoresRonda()).join("\u0000") : "";
  useEffect(() => {
    if (!conKills) return;
    const rebeldes = claveRebeldes ? claveRebeldes.split("\u0000") : [];
    setDynamicData((actual) => datosConAsesino(actual, rebeldes));
  }, [claveRebeldes, conKills]);

  // 2026: las opciones de "How far did the spy get?" (mismo array por tabla).
  const fasesEspia = fasesEspiaDeRonda(reglas, players.length, playersData.winner);
  // 2026: los espías vivos, como cadena (no se les pregunta "Rebels dead when
  // X died": cuentan los del final).
  const claveEspiasVivos = jugadoresRonda()
    .filter((j) => j.rol === "Spy" && j.vivo)
    .map((j) => j.nombre ?? "")
    .join("\u0000");
  const dynamicDataSchema = useMemo(
    () =>
      esquemaDatosAdicionales(
        requeridos,
        claveEspias ? claveEspias.split("\u0000") : [],
        claveRebeldes ? claveRebeldes.split("\u0000") : [],
        fasesEspia,
        claveEspiasVivos ? claveEspiasVivos.split("\u0000") : [],
        maximos
      ),
    [requeridos, claveEspias, claveRebeldes, fasesEspia, claveEspiasVivos, maximos]
  );
  // 2026: cuándo "last four with a loyalist dead" va marcada y bloqueada
  // (mismo objeto por tabla).
  const ultimosCuatro = ultimosCuatroImplicitoDeRonda(reglas, players.length, playersData.winner);
  const dynamicDataUISchema = useMemo(
    () =>
      uiEsquemaDatosAdicionales(
        requeridos,
        claveEspias ? claveEspias.split("\u0000") : [],
        ultimosCuatro,
        claveEspiasVivos ? claveEspiasVivos.split("\u0000") : [],
        maximos
      ),
    [requeridos, claveEspias, ultimosCuatro, claveEspiasVivos, maximos]
  );
  // La marca en cuanto la fase o el trío la implican (y los datos no cambian
  // si ya estaba). La regla del uischema la deja bloqueada mientras tanto.
  useEffect(() => {
    const espias = claveEspias ? claveEspias.split("\u0000") : [];
    setDynamicData((actual) => datosConUltimosCuatro(ultimosCuatro, actual, espias));
  }, [dynamicData, ultimosCuatro, claveEspias]);

  /**
   * "Siguiente ronda" y "Guardar sesión" hacen lo mismo (validar, puntuar,
   * apuntar la ronda); sólo cambia a qué paso del asistente se va después.
   */
  function submitModal(destino: DestinoTrasRonda): void {
    setAdditionalErrors([]);
    if (!playersDataValid || !dynamicDataValid) {
      // JsonForms marca el campo en rojo, pero puede quedar fuera de la
      // pantalla del móvil: sin esto, pulsar parecía no hacer nada.
      fillAdditionalError([
        "Hay campos vacíos o no válidos: revisa los marcados en rojo.",
      ]);
      return;
    }

    const jugadores = jugadoresRonda();
    const errors = validarRonda(reglas, jugadores, playersData.winner, dynamicData);
    if (errors.length > 0) {
      fillAdditionalError(errors);
      return;
    }
    const puntuaciones = puntuarRonda(reglas, jugadores, playersData.winner, dynamicData);

    const apuntada = submitRoundData(
      filasEnviadas(
        players,
        playersData as Record<string, unknown>,
        jugadores,
        puntuaciones,
        excelIdsPersonaje
      ),
      {
        winner: playersData.winner,
        ...dynamicData,
        // 2011: para reabrir la ronda con sus kills (no viajan en el Raw Data).
        ...(conKills
          ? { killsPorJugador: killsDelFormulario(players, playersData as Record<string, unknown>) }
          : {}),
        nivel: valoresRonda.nivel,
        isRanked: valoresRonda.isRanked,
      },
      destino
    );
    if (!apuntada) {
      // El navegador no ha dejado guardarla: el modal sigue abierto (Ranking no
      // lo cierra) y el borrador se queda, que es lo único que la conserva.
      fillAdditionalError([
        "No se ha podido guardar la ronda en este navegador (almacenamiento lleno o bloqueado). Lo escrito sigue aquí: no cierres la pestaña.",
      ]);
      return;
    }

    // La ronda ya está en playerScores: su borrador sobra. Sólo tras validar y
    // guardarla, para que un envío rechazado o fallido no pierda lo escrito.
    // (submitRoundData acaba de cerrar el modal con `cerrado`; da igual el
    // orden: una quita la ronda y la otra marca que no hay ninguna abierta.)
    enviado.current = true;
    escribirBorradores(sinBorrador(leerBorradores(), currentRound));
  }

  const fillAdditionalError = (mensajes: string[]) => {
    setAdditionalErrors((errores) => [...errores, ...mensajes]);
  };

  /*
   * Los botones del pie. Apuntar o cerrar desmonta los dos formularios y
   * repinta Ranking, y en el móvil eso tarda segundos: el botón pulsado dice
   * "⏳ …" y los tres se desactivan ANTES del trabajo (ver despuesDePintar).
   * Si la ronda no se apunta (validación, almacenamiento lleno), el aviso se
   * quita y salen los errores del pie con los botones activos.
   *
   * La acción pendiente llama a la última versión de los manejadores (la ref)
   * y se cancela si el modal se desmonta antes: Escape o un clic fuera a
   * mitad de un "Apuntando…" no deben apuntar la ronda después de cerrarla.
   */
  const [accionPendiente, setAccionPendiente] = useState<
    DestinoTrasRonda | "cerrar" | null
  >(null);
  const acciones = useRef({ submitModal, handleClose, faseCarga });
  acciones.current = { submitModal, handleClose, faseCarga };
  const cancelarPendiente = useRef<(() => void) | null>(null);
  useEffect(() => () => cancelarPendiente.current?.(), []);
  function pulsarPie(accion: DestinoTrasRonda | "cerrar"): void {
    if (cancelarPendiente.current) return;
    // Apuntar espera a la mesa (ver faseCargaMesa); "Save & Close", no.
    if (accion !== "cerrar" && faseCarga !== null) return;
    setAccionPendiente(accion);
    cancelarPendiente.current = despuesDePintar(() => {
      cancelarPendiente.current = null;
      try {
        if (accion === "cerrar") acciones.current.handleClose();
        // Una lectura de la mesa lanzada entre el toque y ahora: no se apunta.
        else if (acciones.current.faseCarga === null) acciones.current.submitModal(accion);
      } finally {
        // Si se ha cerrado, el modal se desmonta en el mismo render y da igual.
        setAccionPendiente(null);
      }
    });
  }
  const piePendiente = accionPendiente !== null;
  const clasePendiente = piePendiente ? " opacity-60 cursor-wait" : "";
  // "Siguiente ronda" y "Guardar sesión": también mientras llega la mesa.
  const apuntarBloqueado = piePendiente || faseCarga !== null;
  const claseApuntar = (hover: string) =>
    piePendiente ? clasePendiente : faseCarga !== null ? " opacity-50 cursor-not-allowed" : hover;
  const tituloEsperandoMesa = "Esperando los datos de la mesa";

  return (
    <div className="RankingModal-component">
      {/*
        El aviso de carga va en la cabecera fija: se ve aunque se haga scroll,
        y mientras sale no se puede apuntar la ronda (ver faseCargaMesa).
      */}
      <div className="rm-header">
        Ronda {currentRound}
        {/* Siempre montado (vacío sin carga) para que se anuncie al cambiar. */}
        <span className="rm-cargando" role="status" aria-live="polite">
          {faseCarga === "mesa"
            ? "⏳ Leyendo la mesa…"
            : faseCarga === "personajes"
              ? "⏳ Esperando la lista de personajes…"
              : ""}
        </span>
      </div>
      <div className="rm-body">
        {/* Un torneo de otro sistema: que se sepa con qué tablas se puntúa. */}
        {reglas.id !== SISTEMA_ACTUAL && (
          <p className="mb-2 rounded border border-orange-200 bg-orange-50 p-2 text-sm text-orange-900">
            Puntuación: sistema {reglas.nombre}, el del torneo que se continúa.
          </p>
        )}
        {/*
          Nivel y ranked de esta partida. Antes eran uno para toda la sesión,
          en la pantalla de Ranking; en la base de datos siempre fueron de cada
          partida. Sólo al corregir una ronda ya apuntada (`nivelVisible`): si
          no, se eligen en el paso «Mesa de la ronda» y ahí sale el aviso de
          subida de nivel.
        */}
        {nivelVisible && (
          <>
            <div className="rm-partida flex flex-wrap items-center gap-x-6 gap-y-2">
              <label className="flex items-center gap-2 text-sm font-medium">
                Nivel de la partida
                <select
                  value={nivel}
                  onChange={(e) =>
                    setDatosRonda((d) => ({
                      ...d,
                      nivel: Number(e.target.value),
                      nivelTocado: true,
                    }))
                  }
                  className="rounded border border-gray-300 px-2 py-1"
                >
                  {NIVELES_PARTIDA.map((n) => (
                    <option key={n} value={n}>
                      {formatearNivel(n)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={datosRonda.isRanked}
                  onChange={(e) =>
                    setDatosRonda((d) => ({
                      ...d,
                      isRanked: e.target.checked,
                      rankedTocado: true,
                    }))
                  }
                  className="h-4 w-4"
                />
                Ranked
              </label>
            </div>
            {/*
              Aviso de "puede que hoy suba de nivel". Sólo informa: quien decide es
              la persona. Desaparece en cuanto el desplegable llega al nivel
              siguiente, que es la forma de contestar "sí, hoy sube".

              role="status" y no "alert": no es un error, y el texto lleva el aviso
              escrito, no sólo el color de fondo.
            */}
            {avisoNivel !== null && nivel < avisoNivel.siguiente && (
              <p
                role="status"
                className="mt-2 rounded border border-yellow-300 bg-yellow-100 p-2 text-sm text-yellow-800"
              >
                {(() => {
                  const uno = avisoNivel.jugadores.length === 1;
                  return (
                    `⚠️ ${listarNombres(avisoNivel.jugadores)} ${uno ? "marca" : "marcan"} ` +
                    `el nivel de la mesa (${formatearNivel(avisoNivel.nivelMesa)}) y ` +
                    `${uno ? "está" : "están"} al 100 % de experiencia: ` +
                    `${uno ? "tiene" : "tienen"} desbloqueado al menos el nivel ` +
                    `${formatearNivel(avisoNivel.desbloqueado)} sin haberlo jugado. ` +
                    `Comprueba si esta partida es de nivel ${formatearNivel(avisoNivel.nivelMesa)} ` +
                    `o si en ella ${uno ? "sube" : "suben"} a ` +
                    `${formatearNivel(avisoNivel.siguiente)}, y ajusta el desplegable.`
                  );
                })()}
              </p>
            )}
          </>
        )}
        {mesaRonda && (
          <div className="mt-2 rounded border border-sky-200 bg-sky-50 p-2 text-sm" aria-live="polite">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {/*
                  Mientras la cabecera dice «⏳ Leyendo la mesa…» o «⏳
                  Esperando la lista de personajes…» (faseCarga), aquí no se
                  repite.
                */}
                {estadoMesaRonda.cargando || faseCarga !== null
                  ? "🀄️ Personajes de la mesa…"
                  : estadoMesaRonda.error
                    ? estadoMesaRonda.error
                    : excelIdsMesa !== null && !personajes
                      ? `🀄️ De la mesa: ${
                          aliveDesdeMesa.size > 0 ? "vivos y muertos; " : ""
                        }los personajes, esperando la lista de personajes.`
                      : `🀄️ De la mesa: ${jugadoresDesdeMesa.size} de ${players.length} personajes` +
                        (aliveDesdeMesa.size > 0 ? ", vivos y muertos." : ".")}
              </span>
              <button
                type="button"
                className="rounded border border-sky-300 bg-white px-2 py-1 text-xs"
                disabled={estadoMesaRonda.cargando}
                onClick={() => void aplicarMesa(false, true)}
              >
                🔄 Actualizar desde la mesa
              </button>
            </div>
            {!estadoMesaRonda.cargando && !estadoMesaRonda.error &&
              estadoMesaRonda.sinPersonaje.length > 0 && (
                <p className="mt-1 text-yellow-800">
                  Sin personaje en la mesa: {listarNombres(estadoMesaRonda.sinPersonaje)}. Puedes
                  ponerlo aquí o dejarlo en blanco.
                </p>
              )}
            {!estadoMesaRonda.cargando && !estadoMesaRonda.error && (
              <>
                {estadoMesaRonda.errorFinal ? (
                  <p className="mt-1 text-yellow-800">
                    No se han podido leer los roles de la mesa: {estadoMesaRonda.errorFinal}
                  </p>
                ) : estadoMesaRonda.terminada === false ? (
                  <p className="mt-1">
                    La partida aún no ha terminado en la mesa: los roles y el ganador
                    llegan al terminar (🔄 Actualizar desde la mesa).
                  </p>
                ) : estadoMesaRonda.rolesAplicados ? (
                  <p className="mt-1">
                    Roles y ganador tomados de la mesa (se pueden cambiar).
                  </p>
                ) : estadoMesaRonda.terminada ? (
                  <p className="mt-1">
                    La partida ha terminado en la mesa. Para volver a tomar sus roles y el
                    ganador, pulsa 🔄 Actualizar desde la mesa.
                  </p>
                ) : null}
                {estadoMesaRonda.sinRol.length > 0 && (
                  <p className="mt-1 text-yellow-800">
                    Sin rol en la mesa: {listarNombres(estadoMesaRonda.sinRol)}. Márcalo aquí.
                  </p>
                )}
                {estadoMesaRonda.avisoGanador && (
                  <p className="mt-1 text-yellow-800">{estadoMesaRonda.avisoGanador}</p>
                )}
              </>
            )}
            {estadoMesaRonda.sinDinastia.length > 0 && (
              <p className="mt-1 text-yellow-800">
                {listarNombres(estadoMesaRonda.sinDinastia)} no{" "}
                {estadoMesaRonda.sinDinastia.length === 1 ? "eligió" : "eligieron"} dinastía
                (no se guarda; sólo es para la mesa).
              </p>
            )}
          </div>
        )}
        {(mazo.mazo !== null || mazo.desconocido) && (
          <p className="mt-2 text-sm text-gray-700">
            {mazo.mazo !== null
              ? `🃏 Personajes del mazo de ${mazo.mazo}.`
              : "⚠️ El mazo de esta ronda ya no está en la lista de personajes: se ofrecen todos."}
          </p>
        )}
        <ContextoCartasPersonaje.Provider value={cartasPersonaje}>
          <JsonForms
            schema={playerRoleSchema}
            uischema={playerRoleUISchema}
            data={playersData}
            renderers={renderers}
            cells={materialCells}
            onChange={({ errors, data }) => {
              setPlayersDataValid((errors?.length ?? 0) === 0);
              setPlayersData((actual) =>
                igualesPorValor(actual, data) ? actual : data
              );
            }}
            config={configJugadores}
          />
        </ContextoCartasPersonaje.Provider>
        <JsonForms
          schema={dynamicDataSchema}
          uischema={dynamicDataUISchema}
          data={dynamicData}
          renderers={materialRenderers}
          cells={materialCells}
          onChange={({ errors, data }) => {
            setDynamicDataValid((errors?.length ?? 0) === 0);
            setDynamicData((actual) =>
              igualesPorValor(actual, data) ? actual : data
            );
          }}
          config={CONFIG_DATOS_ADICIONALES}
        />
      </div>
      {/*
       * Los errores van en el pie y no al final del cuerpo: con 10 jugadores,
       * al final del cuerpo quedarían fuera de la pantalla en el móvil y
       * pulsar "Siguiente ronda" parecería no hacer nada.
       */}
      <div className="rm-footer">
        {additionalErrors.length > 0 && (
          <div className="rm-errores flex flex-col gap-1 text-center" role="alert">
            {additionalErrors.map((mensaje, index) => (
              <div key={index} className="text-red-600 text-sm">
                {mensaje}
              </div>
            ))}
          </div>
        )}
        {/*
          Botones pequeños a propósito: en el móvil los tres tienen que caber en
          una línea, y cada píxel de alto del pie se le quita al formulario.
        */}
        <div className="flex flex-wrap justify-center gap-1.5 sm:gap-4">
          {/*
            Los dos apuntan la ronda igual (antes era un único "Submit"); sólo
            cambia el paso al que se va después. En la última ronda no sale
            "Siguiente ronda": también llevaría a guardar.
          */}
          {!esUltimaRonda && (
            <button
              type="button"
              className={
                "px-2 sm:px-3 py-1.5 text-sm sm:text-base font-medium text-center text-white bg-blue-700 rounded-lg focus:ring-4 focus:outline-none focus:ring-blue-300" +
                claseApuntar(" hover:bg-blue-800")
              }
              onClick={() => pulsarPie("mesa")}
              disabled={apuntarBloqueado}
              aria-busy={accionPendiente === "mesa"}
              title={
                faseCarga !== null
                  ? tituloEsperandoMesa
                  : "Apunta la ronda y pasa a la mesa de la siguiente"
              }
            >
              {accionPendiente === "mesa" ? "⏳ Apuntando…" : "Siguiente ronda"}
            </button>
          )}
          <button
            type="button"
            className={
              "px-2 sm:px-3 py-1.5 text-sm sm:text-base font-medium text-center text-white bg-green-700 rounded-lg focus:ring-4 focus:outline-none focus:ring-green-300" +
              claseApuntar(" hover:bg-green-800")
            }
            onClick={() => pulsarPie("guardar")}
            disabled={apuntarBloqueado}
            aria-busy={accionPendiente === "guardar"}
            title={
              faseCarga !== null
                ? tituloEsperandoMesa
                : "Apunta la ronda y pasa a guardar la sesión"
            }
          >
            {accionPendiente === "guardar" ? "⏳ Apuntando…" : "Guardar sesión"}
          </button>
          {/*
            Antes "Cancel", y la gente creía que perdía lo escrito. No es así:
            cada cambio ya está en el borrador (./borrador.ts), y cerrar lo
            conserva. Lo mismo el clic fuera y Escape. No valida ni calcula
            puntos: eso lo hacen "Siguiente ronda" y "Guardar sesión".
          */}
          <button
            type="button"
            className={
              "px-2 sm:px-3 py-1.5 text-sm sm:text-base font-medium text-center text-white bg-gray-600 rounded-lg focus:ring-4 focus:outline-none focus:ring-gray-300" +
              (piePendiente ? clasePendiente : " hover:bg-gray-700")
            }
            onClick={() => pulsarPie("cerrar")}
            disabled={piePendiente}
            aria-busy={accionPendiente === "cerrar"}
            title="Guarda lo escrito sin apuntar la ronda; al reabrirla sigue ahí"
          >
            {accionPendiente === "cerrar" ? "⏳ Cerrando…" : <>Save &amp; Close</>}
          </button>
        </div>
      </div>
    </div>
  );
};

export default RankingModal;
