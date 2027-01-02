import React, { useEffect, useRef, useState } from "react";
import type { AuthState } from "../supabase/useAuth";
import type { Personaje } from "../data/types";
import { avisarMesa } from "../supabase/crearTorneo";
import { crearMesa, reiniciarMesa } from "../supabase/mesaCompartida";
import { isSupabaseConfigured } from "../supabase/client";
import {
  crearRutaMesaCompartida,
  DETALLE_MODO_MESA,
  ICONO_MODO_MESA,
  NOMBRE_MODO_MESA,
  type ModoMesa,
} from "../Mesa/estadoMesa";
import { mazosParaMesa } from "../Mesa/reparto";
import { mazoEfectivo, nombresDeMazos, type MazoEfectivo } from "../data/mazos";
import { useMesaCompartida } from "../Mesa/useMesaCompartida";
import { NIVELES_PARTIDA } from "./niveles";
import { formatearNivel } from "./formatoRawData";
import { listarNombres, type AvisoNivel } from "./datosRonda";
import {
  mesaVigente,
  opcionesEspias,
  type EleccionMesa,
  type MesaRondaGuardada,
} from "./mesaRonda";
import type { ReglasSistema } from "../RankingModal/sistemas";

interface Props {
  auth: AuthState;
  ronda: number;
  jugadores: string[];
  /**
   * Rey, nivel y ranked de la ronda (`eleccionDelPaso`). Los guarda Ranking
   * (`eleccionMesa-v1`): sin mesa, el modal los usa sin enseñarlos.
   */
  eleccion: EleccionMesa;
  onCambiarEleccion: (cambio: Partial<EleccionMesa>) => void;
  avisoNivel: AvisoNivel | null;
  torneoId: number | null;
  /** La mesa ya creada para esta ronda, si la hay (vigente o no). */
  mesaGuardada: MesaRondaGuardada | null;
  onCreada: (mesa: MesaRondaGuardada) => void;
  /**
   * Olvida la mesa de esta ronda para crear otra: caducada o perdida, o con
   * «Cambiar tipo de mesa».
   */
  onDescartar: () => void;
  /** Abre el modal de la ronda: «Cerrar la ronda» y «Jugar sin mesa». */
  onCerrarRonda: () => void;
  /** El modal se está abriendo ("⏳ Abriendo la ronda N…"). */
  abriendo: boolean;
  /** El catálogo, o null si no ha cargado: sin él no hay reparto automático. */
  personajes: Personaje[] | null;
  /**
   * El mazo del desplegable (columna Impreso_Por), ya comprobado contra el
   * catálogo. Lo recuerda Ranking (`mazoMesa-v1`).
   */
  mazo: MazoEfectivo;
  /** null: "Todos". */
  onCambiarMazo: (mazo: string | null) => void;
  /** El sistema de puntuación de la partida: dice cuántos espías caben. */
  reglas: ReglasSistema;
}

const escapar = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Mensaje HTML para el tema de mesas del grupo de Telegram (avisar-mesa). */
export function mensajeMesaTelegram(
  enlace: string,
  jugadores: readonly string[],
  rey: number,
  ronda: number,
  nivel: number,
  isRanked: boolean,
  modo: ModoMesa = "compartida"
): string {
  const lista = jugadores
    .map((j, i) => (i === rey ? `<b>${escapar(j)}</b> 👑` : escapar(j)))
    .join(", ");
  return (
    `${ICONO_MODO_MESA[modo]} <b>Ronda ${ronda}</b> · Nivel ${formatearNivel(nivel)}` +
    `${isRanked ? "" : " · no ranked"} · ${DETALLE_MODO_MESA[modo]}` +
    ` (${jugadores.length} jugadores)\n` +
    `${lista}\n` +
    // La identidad no viaja entre navegadores (ver ../Mesa/estadoMesa.ts):
    // quien pase del navegador de Telegram a otro tiene que hacerlo antes.
    `ℹ️ Si vas a abrir la mesa en otro navegador, hazlo antes de elegir tu nombre.\n` +
    `<a href="${escapar(enlace)}">Abrir la mesa y elegir personaje</a>`
  );
}

/**
 * Paso «Mesa de la ronda» del asistente: la Mesa compartida de la ronda (en
 * la web, «Mesa: selección manual de personaje» o «Mesa: reparto automático
 * de personaje»; ver NOMBRE_MODO_MESA).
 *
 * El host elige rey, nivel, ranked, (con 6 y 8 jugadores) espías y el mazo
 * de personajes (columna Impreso_Por: ../data/mazos.ts), y crea la
 * mesa (un enlace fijo para toda la ronda). Cada jugador pone allí su rol y su
 * personaje; aquí se ve cuántos van listos. «✍️ Cerrar la ronda» abre el modal
 * de la ronda, que toma de la mesa el rey, el nivel, el ranked, los
 * personajes, quién murió y, al terminar, los roles y el ganador. Crear la
 * mesa no pide sesión; publicarla en el grupo, sí (sólo organizadores).
 *
 * «Jugar sin mesa» abre el modal sin mesa: el modal usa el rey, el
 * nivel, el ranked y el mazo elegidos aquí, y no enseña el nivel ni el ranked
 * (sólo al corregir una ronda ya apuntada; ver `valoresParaModal`). Por eso
 * los controles salen también sin base de datos.
 */
export default function MesaDeRonda({
  auth,
  ronda,
  jugadores,
  eleccion,
  onCambiarEleccion,
  avisoNivel,
  torneoId,
  mesaGuardada,
  onCreada,
  onDescartar,
  onCerrarRonda,
  abriendo,
  personajes,
  mazo,
  onCambiarMazo,
  reglas,
}: Props) {
  const vigente = mesaVigente(mesaGuardada, jugadores) ? mesaGuardada : null;
  const { rey, nivel, isRanked } = eleccion;
  // Con 6 y 8 jugadores hay dos repartos: el host dice cuántos espías hay, y
  // la mesa lo usa para validar el rol que pone cada jugador. Con el resto, o
  // si el sistema de la partida sólo puntúa un espía (2021), no se manda nada
  // y la BD usa el reparto de menos espías.
  const opcionesDeEspias = opcionesEspias(jugadores.length, reglas);
  const mazos = personajes ? nombresDeMazos(personajes) : null;
  const [espias, setEspias] = useState<number | null>(() => opcionesDeEspias?.[0] ?? null);
  const [estado, setEstado] = useState<
    "idle" | "creando" | "creandoAuto" | "enviando" | "reiniciando"
  >("idle");
  const [aviso, setAviso] = useState<{ texto: string; error: boolean } | null>(null);
  const temporizador = useRef<number | null>(null);

  // Rey, nivel y ranked no son estado de aquí: los guarda Ranking por ronda y
  // orden de asiento (`eleccionDelPaso`), y un nivel sin tocar sigue al
  // automático cuando llegan los niveles de la BD.
  useEffect(
    () => () => {
      if (temporizador.current !== null) window.clearTimeout(temporizador.current);
    },
    []
  );

  const avisar = (texto: string, error = false) => {
    setAviso({ texto, error });
    if (temporizador.current !== null) window.clearTimeout(temporizador.current);
    temporizador.current = window.setTimeout(() => setAviso(null), error ? 10000 : 5000);
  };

  const enVivo = useMesaCompartida(vigente?.id ?? null, vigente?.claveHost ?? null);
  const mesa = enVivo.mesa;
  const enlace = vigente
    ? crearRutaMesaCompartida(
        new URL(import.meta.env.BASE_URL, window.location.origin).toString(),
        vigente.id
      )
    : null;
  const puedeEnviar = auth.configured && auth.isOrganiser === true;

  const copiar = async (texto: string): Promise<boolean> => {
    if (!navigator.clipboard?.writeText) return false;
    try {
      await navigator.clipboard.writeText(texto);
      return true;
    } catch {
      return false;
    }
  };

  const crear = async (modo: ModoMesa) => {
    if (modo === "automatico" && !personajes) return;
    setEstado(modo === "automatico" ? "creandoAuto" : "creando");
    setAviso(null);
    try {
      const impreso = mazo.mazo;
      const mazos =
        modo === "automatico" && personajes ? mazosParaMesa(personajes, nivel, impreso) : null;
      const creada = await crearMesa({
        jugadores,
        rey,
        nivel,
        isRanked,
        numPartida: ronda,
        torneoId,
        impreso,
        ...(opcionesDeEspias && espias !== null ? { espias } : {}),
        ...(mazos ? { modo, mazo: mazos.mazo, mazoRey: mazos.mazoRey } : {}),
      });
      onCreada({
        id: creada.id,
        claveHost: creada.claveHost,
        jugadores: [...jugadores],
        nivel,
        isRanked,
        impreso,
      });
    } catch (e: unknown) {
      avisar(`No se ha podido crear la mesa: ${e instanceof Error ? e.message : String(e)}`, true);
    } finally {
      setEstado("idle");
    }
  };

  const compartir = async () => {
    if (!enlace || !mesa) return;
    const copiado = await copiar(enlace);
    if (!puedeEnviar) {
      avisar(
        copiado
          ? "Enlace copiado: pásalo al grupo."
          : "Este navegador no deja copiar: mantén pulsado el enlace para copiarlo.",
        !copiado
      );
      return;
    }
    setEstado("enviando");
    try {
      await avisarMesa(
        mensajeMesaTelegram(enlace, jugadores, mesa.rey, ronda, mesa.nivel, mesa.isRanked, mesa.modo)
      );
      avisar(copiado ? "Enlace copiado y enviado al grupo." : "Enviado al grupo de Telegram.");
    } catch (e: unknown) {
      avisar(
        `${copiado ? "Enlace copiado, pero " : ""}no se ha podido enviar al grupo: ${
          e instanceof Error ? e.message : String(e)
        }`,
        true
      );
    } finally {
      setEstado("idle");
    }
  };

  /*
   * Deja la mesa como recién creada, con el mismo enlace (reiniciar_mesa,
   * script 34): todos vuelven a "¿Quién eres?" y ponen otra vez rol y
   * personaje. Es la salida cuando alguien pone un rol que no era y el de otro
   * ya no cabe. En la automática, con mazos barajados de nuevo para que no
   * salgan las mismas manos.
   */
  const reiniciar = async () => {
    if (!vigente || !mesa) return;
    const automatica = mesa.modo === "automatico";
    if (automatica && !personajes) return;
    if (
      !window.confirm(
        "¿Reiniciar la mesa? Todos tendrán que volver a identificarse y poner rol y personaje. El enlace es el mismo."
      )
    ) {
      return;
    }
    setEstado("reiniciando");
    try {
      await reiniciarMesa(
        vigente.id,
        vigente.claveHost,
        // Con el mismo mazo con que se creó (el de la mesa, no el del
        // desplegable, que puede haber cambiado para la ronda siguiente).
        automatica && personajes
          ? mazosParaMesa(personajes, mesa.nivel, mazoEfectivo(personajes, mesa.impreso).mazo)
          : undefined
      );
      avisar("Mesa reiniciada: todos vuelven a «¿Quién eres?» con el mismo enlace.");
    } catch (e: unknown) {
      avisar(
        `No se ha podido reiniciar la mesa: ${e instanceof Error ? e.message : String(e)}`,
        true
      );
    } finally {
      setEstado("idle");
    }
  };

  /*
   * Rey, nivel, ranked y mazo de la ronda: van a la mesa al crearla y, sin
   * mesa, al modal de la ronda, que no enseña el nivel ni el ranked. Los
   * espías, sólo para la mesa (sin base de datos no hay mesa).
   */
  const controles = (
    <>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <label className="flex items-center gap-2 text-sm font-medium">
          Rey
          <select
            value={rey}
            onChange={(e) => onCambiarEleccion({ rey: Number(e.target.value) })}
            className="rounded border border-gray-300 px-2 py-1"
          >
            {jugadores.map((j, i) => (
              <option key={j} value={i}>
                {j}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm font-medium">
          Nivel de la partida
          <select
            value={nivel}
            onChange={(e) => onCambiarEleccion({ nivel: Number(e.target.value) })}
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
            checked={isRanked}
            onChange={(e) => onCambiarEleccion({ isRanked: e.target.checked })}
            className="h-4 w-4"
          />
          Ranked
        </label>
        {isSupabaseConfigured && opcionesDeEspias && (
          <label className="flex items-center gap-2 text-sm font-medium">
            Espías
            <select
              value={espias ?? opcionesDeEspias[0]}
              onChange={(e) => setEspias(Number(e.target.value))}
              className="rounded border border-gray-300 px-2 py-1"
            >
              {opcionesDeEspias.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
        {/*
          Qué cartas se ofrecen: las impresas por ese jugador (columna
          Impreso_Por). Vale para la mesa y, sin mesa, para el modal. Sin
          catálogo no se sabe qué mazos hay: deshabilitado con el recordado.
        */}
        <label className="flex items-center gap-2 text-sm font-medium">
          Mazo
          <select
            value={mazo.mazo ?? ""}
            onChange={(e) => onCambiarMazo(e.target.value || null)}
            disabled={!mazos}
            className="rounded border border-gray-300 px-2 py-1"
          >
            <option value="">Todos</option>
            {(mazos ?? (mazo.mazo ? [mazo.mazo] : [])).map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
      </div>
      {mazo.desconocido && (
        <p role="status" className="rounded border border-yellow-300 bg-yellow-100 p-2 text-sm text-yellow-800">
          ⚠️ El mazo que se eligió la última vez ya no está en la lista de
          personajes: se usa «Todos».
        </p>
      )}
      {avisoNivel !== null && nivel < avisoNivel.siguiente && (
        <p role="status" className="rounded border border-yellow-300 bg-yellow-100 p-2 text-sm text-yellow-800">
          ⚠️ {listarNombres(avisoNivel.jugadores)}{" "}
          {avisoNivel.jugadores.length === 1 ? "está" : "están"} al 100 % de
          experiencia y {avisoNivel.jugadores.length === 1 ? "tiene" : "tienen"}{" "}
          desbloqueado al menos el nivel {formatearNivel(avisoNivel.desbloqueado)}.
          Comprueba si esta partida es de nivel {formatearNivel(avisoNivel.nivelMesa)} o
          de {formatearNivel(avisoNivel.siguiente)}.
        </p>
      )}
    </>
  );

  const textoCerrar = abriendo ? `⏳ Abriendo la ronda ${ronda}…` : `✍️ Cerrar la ronda ${ronda}`;
  const claseCerrar =
    "px-3 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg " +
    (abriendo ? "opacity-60 cursor-wait" : "hover:bg-blue-800");

  if (!isSupabaseConfigured) {
    return (
      <div className="space-y-3 text-left">
        {controles}
        <p className="text-sm text-gray-700">
          La mesa necesita la base de datos, y este despliegue no la tiene
          configurada. Puedes cerrar la ronda directamente y apuntar los personajes en
          el formulario.
        </p>
        <button
          type="button"
          className={claseCerrar}
          disabled={abriendo}
          aria-busy={abriendo}
          onClick={onCerrarRonda}
        >
          {textoCerrar}
        </button>
      </div>
    );
  }

  const ocupado = estado !== "idle";

  const listos = mesa?.asientos.filter((a) => a.listo).length ?? 0;
  const conectados = mesa?.asientos.filter((a) => a.reclamado).length ?? 0;

  return (
    <div className="space-y-3 text-left">
      {mesaGuardada && !vigente && (
        <p role="status" className="rounded border border-yellow-300 bg-yellow-100 p-2 text-sm text-yellow-800">
          ⚠️ La mesa que se creó para esta ronda era de otros jugadores u otro orden
          de asiento. Crea una nueva.
        </p>
      )}

      {!vigente ? (
        <>
          {controles}
          {/*
            Tres formas de jugar la ronda, según cuántos usan la web. Las tres
            explicaciones son del cliente: la diferencia es quién apunta los
            personajes y quién reparte.
          */}
          <ul className="space-y-2">
            <li className="rounded border border-gray-200 p-2">
              <button
                type="button"
                className={
                  "px-3 py-2 text-sm font-medium text-gray-800 bg-gray-100 border border-gray-300 rounded-lg disabled:opacity-50 " +
                  (abriendo ? "cursor-wait" : "hover:bg-gray-200")
                }
                disabled={ocupado || abriendo}
                aria-busy={abriendo}
                onClick={onCerrarRonda}
              >
                {abriendo ? `⏳ Abriendo la ronda ${ronda}…` : "Jugar sin mesa"}
              </button>
              <p className="mt-1 text-sm text-gray-700">
                Sólo el host usa la web: los roles y los personajes se reparten offline
                y el host los apunta al cerrar la ronda.
              </p>
            </li>
            <li className="rounded border border-gray-200 p-2">
              <button
                type="button"
                className="px-3 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-gray-400"
                disabled={ocupado}
                onClick={() => void crear("compartida")}
              >
                {estado === "creando"
                  ? "Creando…"
                  : `${ICONO_MODO_MESA.compartida} ${NOMBRE_MODO_MESA.compartida}`}
              </button>
              <p className="mt-1 text-sm text-gray-700">
                El host y algunos jugadores usan la web: el reparto es offline, y cada
                uno apunta en la mesa su rol y el personaje que ha elegido, el rey
                primero, así el host no tiene que hacerlo todo.
              </p>
            </li>
            <li className="rounded border border-gray-200 p-2">
              <button
                type="button"
                className="px-3 py-2 text-sm font-medium text-white bg-purple-700 rounded-lg hover:bg-purple-800 disabled:bg-gray-400"
                disabled={ocupado || !personajes}
                onClick={() => void crear("automatico")}
              >
                {estado === "creandoAuto"
                  ? "Creando…"
                  : `${ICONO_MODO_MESA.automatico} ${NOMBRE_MODO_MESA.automatico}`}
              </button>
              <p className="mt-1 text-sm text-gray-700">
                Todos los jugadores usan la web: los roles se reparten offline, cada uno
                pone el suyo en la mesa y recibe sus personajes para elegir. El rey
                elige primero.
              </p>
              {!personajes && (
                <p className="mt-1 text-sm text-gray-500">
                  Esperando a la lista de personajes (hace falta para repartir).
                </p>
              )}
            </li>
          </ul>
        </>
      ) : (
        <>
          {/*
            El tipo de mesa primero: los botones de elegirlo ya no se ven. La
            ronda no, porque ya la dice el título del paso.
          */}
          {mesa && (
            <p className="text-sm">
              {ICONO_MODO_MESA[mesa.modo]} {NOMBRE_MODO_MESA[mesa.modo]}
              {" "}· nivel {formatearNivel(mesa.nivel)}
              {mesa.isRanked ? "" : " · no ranked"}
              {opcionesDeEspias && mesa.espias !== null
                ? ` · ${mesa.espias} ${mesa.espias === 1 ? "espía" : "espías"}`
                : ""}
              {mesa.impreso ? ` · mazo de ${mesa.impreso}` : ""}{" "}
              · rey{" "}
              <strong>{mesa.asientos.find((a) => a.posicion === mesa.rey)?.jugador}</strong>
            </p>
          )}
          {enlace && (
            <p className="break-all text-sm">
              <a href={enlace} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline">
                {enlace}
              </a>
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="px-3 py-2 text-sm font-medium text-white bg-sky-500 rounded-lg hover:bg-sky-600 disabled:bg-gray-400"
              disabled={estado !== "idle" || !mesa}
              onClick={() => void compartir()}
              title={
                puedeEnviar
                  ? "Copia el enlace y lo publica en el grupo de Telegram"
                  : "Copia el enlace al portapapeles"
              }
            >
              {estado === "enviando"
                ? "Enviando…"
                : puedeEnviar
                  ? "📋✈️ Copiar y enviar al grupo"
                  : "📋 Copiar enlace"}
            </button>
          </div>
          {/*
            Tres filas, en el orden en que se usan: mandar el enlace, rehacer la
            mesa si algo sale mal y, al acabar, cerrar la ronda (decisión del
            cliente, 2026-12-12). Entre la segunda y la tercera, el recuento de
            conectados: se ve quién falta antes de cerrar. En el móvil, menos
            relleno y hueco en la segunda para que sus dos botones quepan en
            una línea a 375 px.
          */}
          <div className="flex flex-wrap gap-1.5 sm:gap-2">
            <button
              type="button"
              className="px-2 sm:px-3 py-2 text-sm font-medium text-gray-800 bg-gray-100 border border-gray-300 rounded-lg hover:bg-gray-200 disabled:opacity-50"
              disabled={
                estado !== "idle" || !mesa || (mesa.modo === "automatico" && !personajes)
              }
              onClick={() => void reiniciar()}
              title="Todos vuelven a identificarse y a poner rol y personaje, con el mismo enlace"
            >
              {estado === "reiniciando" ? "Reiniciando…" : "🔄 Reiniciar la mesa"}
            </button>
            {/*
              Para pasar a otro tipo de mesa (p. ej. de reparto automático a
              selección manual porque a alguien no le va el móvil). La BD no
              cambia el modo de una mesa: se olvida ésta y se crea otra, con
              otro enlace (decisión del cliente). La vieja caduca sola.
            */}
            <button
              type="button"
              className="px-2 sm:px-3 py-2 text-sm font-medium text-gray-800 bg-gray-100 border border-gray-300 rounded-lg hover:bg-gray-200 disabled:opacity-50"
              disabled={estado !== "idle"}
              onClick={() => {
                if (
                  window.confirm(
                    "¿Cambiar el tipo de mesa? Se creará otra mesa con otro enlace, que habrá que volver a mandar al grupo. La de ahora deja de usarse."
                  )
                ) {
                  onDescartar();
                }
              }}
            >
              Cambiar tipo de mesa
            </button>
          </div>
          {mesa?.modo === "automatico" && !personajes && (
            <p className="text-sm text-gray-500">
              Para reiniciar esta mesa hace falta la lista de personajes (se barajan
              mazos nuevos), y aún no ha cargado.
            </p>
          )}
          <p className="text-sm text-gray-700" aria-live="polite">
            {enVivo.error
              ? `No se puede leer la mesa: ${enVivo.error}`
              : enVivo.noExiste
                ? "La mesa ha caducado. Crea otra."
                : mesa
                  ? `${conectados} de ${mesa.asientos.length} jugadores conectados · ${listos} con personaje${
                      mesa.fase === "revelada" ? " · mesa revelada" : ""
                    }`
                  : "Cargando la mesa…"}
          </p>
          {(enVivo.noExiste || !mesa) && !enVivo.cargando && (
            <button
              type="button"
              className="px-3 py-1 text-sm text-blue-700 underline"
              onClick={onDescartar}
            >
              Descartar esta mesa
            </button>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={claseCerrar}
              disabled={abriendo}
              aria-busy={abriendo}
              onClick={onCerrarRonda}
            >
              {textoCerrar}
            </button>
          </div>
        </>
      )}
      <div aria-live="polite">
        {aviso && (
          <p className={`text-sm ${aviso.error ? "text-red-600" : "text-green-700"}`}>{aviso.texto}</p>
        )}
      </div>
    </div>
  );
}
