import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { leerMesaHost } from "../supabase/mesaCompartida";
import { datosDesdeMesa, type MesaRondaGuardada } from "../Ranking/mesaRonda";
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
import { JsonSchema } from "@jsonforms/core";
import { pointByNumberPlayers, PointsData, RoleConfig } from "./config";
import { ErrorObject } from "ajv";
import { GameScore, PlayerScore } from "../Ranking//Ranking";
import {
  excelIdPersonajePorNivel,
  reconciliarExcelIdPersonaje,
  type PersonajeCatalogo,
} from "../Ranking/personajes";
import type { Personaje } from "../data";
import {
  PersonajeControl,
  personajeControlTester,
  type ConfigPersonaje,
} from "./PersonajeControl";

/** Los de material más el campo de personaje. Fuera del componente: estable. */
const renderers = [
  ...materialRenderers,
  { tester: personajeControlTester, renderer: PersonajeControl },
];

function igualesPorValor(
  actual: Record<string, unknown>,
  siguiente: Record<string, unknown>
): boolean {
  const claves = Object.keys({ ...actual, ...siguiente });
  return claves.every((clave) =>
    Object.is(actual[clave], siguiente[clave])
  );
}

interface RankingModalProps {
  /**
   * La Mesa compartida de esta ronda (paso 3 de Ranking), ya comprobada contra
   * la mesa de jugadores, o null. Con ella el modal toma de la mesa el rey y
   * los personajes (en sólo lectura); el nivel y el ranked llegan ya en
   * `valoresIniciales`.
   */
  mesaRonda: MesaRondaGuardada | null;
  /** El catálogo, o null si no ha cargado: el campo sale deshabilitado. */
  personajes: Personaje[] | null;
  /**
   * Con qué nivel y ranked nace la ronda: los suyos, los de la anterior o el
   * automático (ver `valoresInicialesRonda`). Se leen una vez, al montar.
   */
  valoresIniciales: ValoresInicialesRonda;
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
  submitRoundData: (points: PlayerScore[], score: GameScore) => void;
}

const RankingModal = ({
  mesaRonda,
  personajes,
  valoresIniciales,
  nivelAutomatico,
  avisoNivel,
  players,
  currentRound,
  previousPoints,
  previousScore,
  handleClose,
  submitRoundData,
}: RankingModalProps) => {
  const initialData = {
    ...players.reduce(
      (acc, player) => {
        const playerIndex = players.indexOf(player);
        const playerScoreRole = previousPoints?.[playerIndex]?.role;
        let playerRole;
        if (playerScoreRole === "R") {
          playerRole = "King";
        } else if (playerScoreRole === "L") {
          playerRole = "Loyalist";
        } else if (playerScoreRole === "V") {
          playerRole = "Rebel";
        } else if (playerScoreRole === "A") {
          playerRole = "Spy";
        } else {
          playerRole = playerIndex + 1 === currentRound ? "King" : "Rebel";
        }
        const playerAlive = previousPoints?.[playerIndex]?.alive;
        const playerPersonaje = previousPoints?.[playerIndex]?.personaje;
        return {
          ...acc,
          [`${player}_role`]: playerRole,
          [`${player}_alive`]: playerAlive ?? true,
          // undefined y no null cuando está vacío: el schema dice "string" y
          // un null haría fallar la validación de JsonForms.
          ...(playerPersonaje ? { [`${player}_personaje`]: playerPersonaje } : {}),
        };
      },
      {
        winner: previousScore?.winner ?? "King",
      }
    ),
  };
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
  const nivel = datosRonda.nivel;

  // Los niveles de los jugadores llegan de la base de datos después de montar
  // la página (y al recargar con el modal abierto, después de abrirlo). Si la
  // ronda nació con el automático y nadie ha tocado el desplegable, lo sigue.
  useEffect(() => {
    if (datosRonda.nivelTocado || origenNivel !== "automatico") return;
    if (nivelAutomatico === null || !esNivelPartida(nivelAutomatico)) return;
    if (datosRonda.nivel === Number(nivelAutomatico)) return;
    setDatosRonda((d) => ({ ...d, nivel: Number(nivelAutomatico) }));
  }, [datosRonda.nivel, datosRonda.nivelTocado, nivelAutomatico, origenNivel]);

  const datosIniciales = borrador
    ? { ...initialData, ...borrador.jugadores }
    : initialData;
  const [playersData, setPlayersData] = useState(
    () => datosIniciales as typeof initialData
  );
  const [excelIdsPersonaje, setExcelIdsPersonaje] = useState<Record<string, number | null>>(
    () => {
      const filas: Record<string, number | null> = {};
      for (let indice = 0; indice < players.length; indice += 1) {
        const player = players[indice];
        const nombre = datosIniciales[`${player}_personaje` as keyof typeof datosIniciales];
        // El borrador manda; si no, la fila con la que se envió la ronda.
        const excelIdGuardado =
          borrador?.excelIdsPersonaje?.[player] ??
          previousPoints?.[indice]?.excelIdPersonaje ??
          undefined;
        const excelIdGuardadoValido =
          typeof nombre === "string" &&
          personajes?.some(
            (personaje) =>
              personaje.excelId === excelIdGuardado &&
              personaje.nombre.toLowerCase() === nombre.trim().toLowerCase()
          );
        filas[player] = excelIdGuardadoValido
          ? excelIdGuardado ?? null
          : excelIdPersonajePorNivel(
              personajes ?? [],
              typeof nombre === "string" ? nombre : null,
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
   * Se aplica sola una vez, cuando hay catálogo (hace falta para el nombre de
   * cada carta), y luego con "Actualizar desde la mesa". Los personajes que
   * vienen de la mesa salen en sólo lectura; los que faltan siguen editables.
   * El rey sólo se toma si la ronda no se había enviado ni tenía borrador: si
   * no, manda lo que el host ya marcó.
   */
  const rondaEnviada = previousPoints?.some((p) => p?.role) ?? false;
  const [jugadoresDesdeMesa, setJugadoresDesdeMesa] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const [estadoMesaRonda, setEstadoMesaRonda] = useState<{
    cargando: boolean;
    error: string | null;
    sinPersonaje: string[];
    sinDinastia: string[];
  }>({ cargando: false, error: null, sinPersonaje: [], sinDinastia: [] });
  const mesaAplicada = useRef(false);
  const aplicarMesa = useCallback(
    async (tomarRey: boolean) => {
      if (!mesaRonda || !personajes) return;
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
        const d = datosDesdeMesa(leida, players);
        const nombres: Record<string, string> = {};
        for (const [jugador, excelId] of Object.entries(d.excelIds)) {
          const carta = personajes.find((p) => p.excelId === excelId);
          if (carta) {
            nombres[jugador] = carta.nombre;
            excelIdsPersonajeElegidas.current[jugador] = excelId;
          }
        }
        setExcelIdsPersonaje((actuales) => {
          const siguientes = { ...actuales };
          for (const jugador of Object.keys(nombres)) siguientes[jugador] = d.excelIds[jugador];
          return siguientes;
        });
        setPlayersData((actual) => {
          const siguiente = { ...actual } as Record<string, unknown>;
          for (const [jugador, nombre] of Object.entries(nombres)) {
            siguiente[`${jugador}_personaje`] = nombre;
          }
          if (tomarRey && d.rey) {
            for (const jugador of players) {
              const clave = `${jugador}_role`;
              if (jugador === d.rey) siguiente[clave] = "King";
              else if (siguiente[clave] === "King") siguiente[clave] = "Rebel";
            }
          }
          return siguiente as typeof actual;
        });
        setJugadoresDesdeMesa(new Set(Object.keys(nombres)));
        setEstadoMesaRonda({
          cargando: false,
          error: null,
          sinPersonaje: d.sinPersonaje,
          sinDinastia: d.sinDinastia,
        });
      } catch (e: unknown) {
        setEstadoMesaRonda((s) => ({
          ...s,
          cargando: false,
          error: `No se ha podido leer la mesa: ${e instanceof Error ? e.message : String(e)}`,
        }));
      }
    },
    [mesaRonda, personajes, players]
  );
  useEffect(() => {
    if (mesaAplicada.current || !mesaRonda || !personajes) return;
    mesaAplicada.current = true;
    void aplicarMesa(!rondaEnviada && !borrador);
  }, [aplicarMesa, mesaRonda, personajes, rondaEnviada, borrador]);

  const personajesSelector = useMemo<PersonajeCatalogo[] | null>(
    () =>
      personajes?.map(({ nombre, nivel, dinastia, excelId }) => ({
        nombre,
        nivel,
        dinastia,
        excelId,
      })) ?? null,
    [personajes]
  );
  // Memorizado: un objeto nuevo en cada render haría que JsonForms volviera a
  // repartir el config a todos los controles en cada pulsación.
  const configJugadores = useMemo(
    () => ({
      generateId: true,
      personajes: personajesSelector,
      nivel,
      excelIdsSeleccionados: excelIdsPersonaje,
      onCambiarExcelIdSeleccionado: cambiarExcelIdPersonaje,
      jugadoresDesdeMesa,
    } satisfies ConfigPersonaje & { generateId: boolean }),
    [personajesSelector, nivel, excelIdsPersonaje, cambiarExcelIdPersonaje, jugadoresDesdeMesa]
  );
  const [playersDataValid, setPlayersDataValid] = useState(true);
  const [dynamicData, setDynamicData] = useState(() => {
    const inicial = {
      loyalDeathOnLastRebelDeath: previousScore?.loyalDeathOnLastRebelDeath ?? 0,
      spyRebelKilled: previousScore?.spyRebelKilled ?? 0,
      spyFinalDuel: previousScore?.spyFinalDuel ?? false,
      spyFinalTrio: previousScore?.spyFinalTrio ?? false,
    };
    return (borrador ? { ...inicial, ...borrador.dinamicos } : inicial) as typeof inicial;
  });

  /*
   * El modal mide lo que de verdad se ve (ver .rm-content en RankingModal.css).
   * Firefox para Android pinta su barra encima del fondo del viewport de
   * `position: fixed`, y con `bottom: 0` el pie con Submit/Cancel quedaba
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
   * `enviado` evita que, tras Submit, un último disparo vuelva a escribir el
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
          jugadores: playersData,
          excelIdsPersonaje: excelIdsGuardados,
          dinamicos: dynamicData,
          ronda: datosRonda,
        },
        new Date()
      )
    );
  }, [playersData, excelIdsPersonaje, dynamicData, datosRonda, mesa, base, currentRound, players]);
  const [dynamicDataValid, setDynamicDataValid] = useState(true);
  const [additionalErrors, setAdditionalErrors] = useState<ErrorObject[]>([]);

  const playerRoleSchema = useMemo(() => ({
    type: "object",
    properties: players.reduce(
      (acc, player) => {
        return {
          ...acc,
          [`${player}_role`]: {
            type: "string",
            enum: ["King", "Loyalist", "Rebel", "Spy"],
          },
          [`${player}_alive`]: {
            type: "boolean",
            default: true,
          },
          // Opcional: no va en `required`.
          [`${player}_personaje`]: {
            type: "string",
          },
        };
      },
      {
        winner: {
          type: "string",
          enum: ["King", "Rebel", "Spy"],
        },
      }
    ),
    required: players.map((player) => `${player}_role`),
  } as JsonSchema), [players]);

  const playerRoleUISchema = useMemo(() => ({
    type: "VerticalLayout",
    elements: [
      {
        type: "Control",
        scope: `#/properties/winner`,
        label: "Winner?",
        options: {
         autocomplete: false,
        },
        style: {
          maxWidth: "120px",
          minWidth: "100px",
        },
      },
      ...players
        .map((player) => [
          {
            type: "Label",
            text: player,
          },
          {
            type: "HorizontalLayout",
            elements: [
              {
                type: "Control",
                scope: `#/properties/${player}_role`,
                label: "Role",
                options: {
                 autocomplete: false,
                },
                style: {
                  maxWidth: "120px",
                  minWidth: "100px",
                },
              },
              {
                type: "Control",
                scope: `#/properties/${player}_alive`,
                label: "Alive?",
              },
              {
                type: "Control",
                scope: `#/properties/${player}_personaje`,
                label: "Personaje",
                // Lo recoge personajeControlTester.
                options: { personaje: true, jugador: player },
              },
            ],
          },
        ])
        .flat(),
    ],
  }), [players]);

  let roleConfig: RoleConfig;
  const roleTable = pointByNumberPlayers[players.length];
  if (playersData.winner === "King") {
    roleConfig = roleTable.king;
  } else if (playersData.winner === "Rebel") {
    roleConfig = roleTable.rebel;
  } else {
    roleConfig = roleTable.spy;
  }

  const dynamicDataSchema = {
    type: "object",
    properties: {
      loyalDeathOnLastRebelDeath: {
        type: "integer",
        title: "How many loyalists were dead when the last rebel died?",
      },
      spyRebelKilled: {
        type: "integer",
        title: "Number of rebels killed by spy",
      },
      spyFinalDuel: {
        type: "boolean",
        title: "Spy reached the final duel?",
      },
      spyFinalTrio: {
        type: "boolean",
        title: "Spy reached the final trio (king + spy + rebel)?",
      },
    },
    required: roleConfig.required,
  };

  const dynamicDataUISchema = {
    type: "VerticalLayout",
    elements: [
      {
        type: "Label",
        text: "Additional data",
      },
      ...roleConfig.required.map((requiredField) => ({
        type: "Control",
        scope: `#/properties/${requiredField}`,
      })),
    ],
  };

  function submitModal(): void {
    setAdditionalErrors([]);
    if (!playersDataValid || !dynamicDataValid) {
      return;
    }

    const pointsData: PointsData = getPointsData();

    const errors = validate(pointsData);
    if (errors.length > 0) {
      fillAdditionalError(errors);
      return;
    }

    // La ronda pasa a playerScores: su borrador sobra. Sólo tras validar, para
    // que un Submit rechazado no pierda lo escrito.
    enviado.current = true;
    escribirBorradores(sinBorrador(leerBorradores(), currentRound));

    submitRoundData(
      players.map((player) => {
        const role = playersData[`${player}_role` as keyof typeof playersData];
        const alive = Boolean(
          playersData[`${player}_alive` as keyof typeof playersData]
        );
        let score = 0;
        if (role === "King") {
          score = roleConfig.king.points(pointsData);
        } else if (role === "Loyalist") {
          score = roleConfig.king.points(pointsData);
        } else if (role === "Rebel") {
          score = roleConfig.rebel.points(pointsData);
        } else if (role === "Spy") {
          score = roleConfig.spy.points(pointsData);
        } else {
          console.log(`Unknown role for player ${player}:${role}`);
        }
        let roleAbbr;
        if (role === "King") {
          roleAbbr = "R";
        } else if (role === "Loyalist") {
          roleAbbr = "L";
        } else if (role === "Rebel") {
          roleAbbr = "V";
        } else if (role === "Spy") {
          roleAbbr = "A";
        } else {
          roleAbbr = "?";
        }
        const personaje = (playersData as Record<string, unknown>)[
          `${player}_personaje`
        ];
        const conPersonaje = typeof personaje === "string" && personaje.trim() !== "";
        return {
          role: roleAbbr,
          score,
          alive,
          personaje: conPersonaje ? personaje.trim() : null,
          // El excelID es lo que identifica la carta al guardar
          // (buildFilas la traduce a la carta: la clave y su excel_id).
          excelIdPersonaje: conPersonaje ? excelIdsPersonaje[player] ?? null : null,
          winner:
            playersData.winner === role ||
            (playersData.winner === "King" && role === "Loyalist"),
          imported: false,
        };
      }),
      {
        winner: playersData.winner,
        ...dynamicData,
        nivel: datosRonda.nivel,
        isRanked: datosRonda.isRanked,
      }
    );
  }

  function getPointsData(): PointsData {
    return {
      king: countByRole(["King"]),
      kingAlive: countByRoleAlive(["King"], true),
      loyalist: countByRole(["King", "Loyalist"]),
      loyalistAlive: countByRoleAlive(["King", "Loyalist"], true),
      loyalistDeath: countByRoleAlive(["King", "Loyalist"], false),
      rebel: countByRole(["Rebel"]),
      rebelAlive: countByRoleAlive(["Rebel"], true),
      rebelDeath: countByRoleAlive(["Rebel"], false),
      spy: countByRole(["Spy"]),
      spyAlive: countByRoleAlive(["Spy"], true),
      spyDeath: countByRoleAlive(["Spy"], false),
      ...dynamicData,
    };
  }

  function countByRole(roles: string[]) {
    return players.filter((player) => {
      const role = playersData[`${player}_role` as keyof typeof playersData];
      return role && roles.includes(role);
    }).length;
  }

  function countByRoleAlive(roles: string[], alive: boolean) {
    return players
      .filter((player) => {
        const role = playersData[`${player}_role` as keyof typeof playersData];
        return role && roles.includes(role);
      })
      .filter(
        (player) =>
          Boolean(
            playersData[`${player}_alive` as keyof typeof playersData]
          ) === alive
      ).length;
  }

  function validate(pointsData: PointsData): string[] {
    if (!roleTable) {
      return [];
    }
    const errors: string[] = [];
    if (pointsData.king === 0) {
      errors.push("King must be selected");
    }
    if (pointsData.spy === 0) {
      errors.push("Spy must be selected");
    }
    if (pointsData.rebel === 0) {
      errors.push("Rebel must be selected");
    }
    if (pointsData.loyalist === 0) {
      errors.push("Loyalist must be selected");
    }
    if (pointsData.king > 1) {
      errors.push("Only one king allowed");
    }
    if (pointsData.spyRebelKilled > pointsData.rebelDeath) {
      errors.push("Spy killed more rebel than rebel alive");
    }
    if (pointsData.loyalDeathOnLastRebelDeath > pointsData.loyalistDeath) {
      errors.push("Loyal dead more than loyalist alive");
    }
    if (
      pointsData.rebel < roleTable.minRebel ||
      pointsData.rebel > roleTable.maxRebel
    ) {
      errors.push(
        `Rebel must be between ${roleTable.minRebel} and ${roleTable.maxRebel}`
      );
    }
    if (
      pointsData.loyalist < roleTable.minLoyal + 1 ||
      pointsData.loyalist > roleTable.maxLoyal + 1
    ) {
      errors.push(
        `Loyalist must be between ${roleTable.minLoyal} and ${roleTable.maxLoyal}`
      );
    }
    if (
      pointsData.spy < roleTable.minSpy ||
      pointsData.spy > roleTable.maxSpy
    ) {
      errors.push(
        `Spy must be between ${roleTable.minSpy} and ${roleTable.maxSpy}`
      );
    }
    if (
      pointsData.loyalistAlive === 0 &&
      pointsData.rebelAlive === 0 &&
      pointsData.spyAlive === 0
    ) {
      errors.push("Atleast one player must be alive");
    }
    if (playersData.winner === "King") {
      if (pointsData.kingAlive === 0) {
        errors.push("If King is the winner, he must be alive");
      }
      if (pointsData.rebelAlive > 0 || pointsData.spyAlive > 0) {
        errors.push("If King is the winner, no rebel or spy must be alive");
      }
    }
    if (playersData.winner === "Rebel") {
      if (pointsData.kingAlive > 0) {
        errors.push("If Rebel is the winner, no king must be alive");
      }
    }
    if (playersData.winner === "Spy") {
      if (pointsData.spyAlive === 0) {
        errors.push("If Spy is the winner, at least one spy must be alive");
      }
      if (
        pointsData.kingAlive > 0 ||
        pointsData.rebelAlive > 0 ||
        pointsData.loyalistAlive > 0
      ) {
        errors.push(
          "If Spy is the winner, no king, rebel or loyalist must be alive"
        );
      }
    }
    return errors;
  }

  const fillAdditionalError = (message: string[]) => {
    message.forEach((message) => {
      const newError: ErrorObject = {
        instancePath: "/winner",
        message: message,
        schemaPath: "",
        keyword: "",
        params: {},
      };
      setAdditionalErrors((errors) => [...errors, newError]);
    });
  };

  return (
    <div className="RankingModal-component">
      <div className="rm-header">Partida {currentRound}</div>
      <div className="rm-body">
        {/*
          Nivel y ranked de esta partida. Antes eran uno para toda la sesión,
          en la pantalla de Ranking; en la base de datos siempre fueron de cada
          partida. El desplegable es la única fuente de `partidas.nivel`.
        */}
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
        {mesaRonda && (
          <div className="mt-2 rounded border border-sky-200 bg-sky-50 p-2 text-sm" aria-live="polite">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {estadoMesaRonda.cargando
                  ? "Leyendo los personajes de la mesa…"
                  : estadoMesaRonda.error
                    ? estadoMesaRonda.error
                    : `🀄️ Personajes de la mesa: ${jugadoresDesdeMesa.size} de ${players.length}.`}
              </span>
              <button
                type="button"
                className="rounded border border-sky-300 bg-white px-2 py-1 text-xs"
                disabled={estadoMesaRonda.cargando || !personajes}
                onClick={() => void aplicarMesa(false)}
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
            {estadoMesaRonda.sinDinastia.length > 0 && (
              <p className="mt-1 text-yellow-800">
                {listarNombres(estadoMesaRonda.sinDinastia)} no{" "}
                {estadoMesaRonda.sinDinastia.length === 1 ? "eligió" : "eligieron"} dinastía
                (no se guarda; sólo es para la mesa).
              </p>
            )}
          </div>
        )}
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
          config={{
            generateId: true,
          }}
        />
      </div>
      {/*
       * Los errores van en el pie y no al final del cuerpo: con 10 jugadores,
       * al final del cuerpo quedarían fuera de la pantalla en el móvil y
       * pulsar Submit parecería no hacer nada.
       */}
      <div className="rm-footer">
        {additionalErrors.length > 0 && (
          <div className="rm-errores flex flex-col gap-1 text-center" role="alert">
            {additionalErrors.map((error, index) => (
              <div key={index} className="text-red-600 text-sm">
                {error.message}
              </div>
            ))}
          </div>
        )}
        {/*
          Botones pequeños a propósito: en el móvil los tres tienen que caber en
          una línea, y cada píxel de alto del pie se le quita al formulario.
        */}
        <div className="flex flex-wrap justify-center gap-2 sm:gap-4">
          <button
            type="button"
            className="px-3 py-1.5 text-sm sm:text-base font-medium text-center text-white bg-blue-700 rounded-lg hover:bg-blue-800 focus:ring-4 focus:outline-none focus:ring-blue-300"
            onClick={() => submitModal()}
          >
            Submit
          </button>
          {/*
            El "Game link" que había aquí se fue al paso 3 de Ranking
            (MesaDeRonda): la mesa se crea antes de jugar, con enlace fijo.
          */}
          {/*
            Antes "Cancel", y la gente creía que perdía lo escrito. No es así:
            cada cambio ya está en el borrador (./borrador.ts), y cerrar lo
            conserva. Lo mismo el clic fuera y Escape. No valida ni calcula
            puntos: eso es Submit.
          */}
          <button
            type="button"
            className="px-3 py-1.5 text-sm sm:text-base font-medium text-center text-white bg-gray-600 rounded-lg hover:bg-gray-700 focus:ring-4 focus:outline-none focus:ring-gray-300"
            onClick={() => handleClose()}
            title="Guarda lo escrito sin apuntar la ronda; al reabrirla sigue ahí"
          >
            Save &amp; Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default RankingModal;
