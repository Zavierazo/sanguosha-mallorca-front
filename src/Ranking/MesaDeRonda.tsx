import React, { useEffect, useRef, useState } from "react";
import type { AuthState } from "../supabase/useAuth";
import type { Personaje } from "../data/types";
import { avisarMesa } from "../supabase/crearTorneo";
import { crearMesa, reiniciarMesa } from "../supabase/mesaCompartida";
import { isSupabaseConfigured } from "../supabase/client";
import { crearRutaMesaCompartida, type ModoMesa } from "../Mesa/estadoMesa";
import { mazosParaMesa } from "../Mesa/reparto";
import { mazoEfectivo, nombresDeMazos, type MazoEfectivo } from "../data/mazos";
import { useMesaCompartida } from "../Mesa/useMesaCompartida";
import { NIVELES_PARTIDA } from "./niveles";
import { formatearNivel } from "./formatoRawData";
import { listarNombres, type AvisoNivel } from "./datosRonda";
import {
  mesaVigente,
  opcionesEspias,
  reyPorDefecto,
  type MesaRondaGuardada,
} from "./mesaRonda";

interface Props {
  auth: AuthState;
  ronda: number;
  jugadores: string[];
  /** Nivel y ranked con que se propone la mesa (los de la ronda anterior o el automático). */
  nivelInicial: number;
  isRankedInicial: boolean;
  avisoNivel: AvisoNivel | null;
  torneoId: number | null;
  /** La mesa ya creada para esta ronda, si la hay (vigente o no). */
  mesaGuardada: MesaRondaGuardada | null;
  onCreada: (mesa: MesaRondaGuardada) => void;
  /** Olvida la mesa de esta ronda (caducada o perdida) para crear otra. */
  onDescartar: () => void;
  /** Al paso de cerrar la ronda (también "Jugar sin mesa compartida"). */
  onCerrarRonda: () => void;
  /** El catálogo, o null si no ha cargado: sin él no hay reparto automático. */
  personajes: Personaje[] | null;
  /**
   * El mazo del desplegable (columna IMPRESO), ya comprobado contra el
   * catálogo. Lo recuerda Ranking (`mazoMesa-v1`).
   */
  mazo: MazoEfectivo;
  /** null: "Todos". */
  onCambiarMazo: (mazo: string | null) => void;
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
  modo: ModoMesa = "compartida",
  impreso: string | null = null
): string {
  const lista = jugadores
    .map((j, i) => (i === rey ? `<b>${escapar(j)}</b> 👑` : escapar(j)))
    .join(", ");
  return (
    `🀄️ <b>Ronda ${ronda}</b> · Nivel ${formatearNivel(nivel)}` +
    `${isRanked ? "" : " · no ranked"}${modo === "automatico" ? " · reparto automático" : ""}` +
    `${impreso ? ` · mazo de ${escapar(impreso)}` : ""}` +
    ` (${jugadores.length} jugadores)\n` +
    `${lista}\n` +
    // La identidad no viaja entre navegadores (ver ../Mesa/estadoMesa.ts):
    // quien pase del navegador de Telegram a otro tiene que hacerlo antes.
    `ℹ️ Si vas a abrir la mesa en otro navegador, hazlo antes de elegir tu nombre.\n` +
    `<a href="${escapar(enlace)}">Abrir la mesa y elegir personaje</a>`
  );
}

/**
 * Paso «Mesa de la ronda» del asistente: la Mesa compartida de la ronda.
 *
 * El host elige rey, nivel, ranked, (con 6 y 8 jugadores) espías y el mazo
 * de personajes (columna IMPRESO: ../data/mazos.ts), y crea la
 * mesa (un enlace fijo para toda la ronda). Cada jugador pone allí su rol y su
 * personaje; aquí se ve cuántos van listos. El modal de la ronda (paso «Cerrar
 * la ronda») toma de la mesa el rey, el nivel, el ranked, los personajes,
 * quién murió y, al terminar, los roles y el ganador. Crear la mesa no pide
 * sesión; publicarla en el grupo, sí (sólo organizadores).
 */
export default function MesaDeRonda({
  auth,
  ronda,
  jugadores,
  nivelInicial,
  isRankedInicial,
  avisoNivel,
  torneoId,
  mesaGuardada,
  onCreada,
  onDescartar,
  onCerrarRonda,
  personajes,
  mazo,
  onCambiarMazo,
}: Props) {
  const vigente = mesaVigente(mesaGuardada, jugadores) ? mesaGuardada : null;
  const [rey, setRey] = useState(() => reyPorDefecto(ronda, jugadores.length));
  const [nivel, setNivel] = useState(nivelInicial);
  const [nivelTocado, setNivelTocado] = useState(false);
  const [isRanked, setIsRanked] = useState(isRankedInicial);
  // Con 6 y 8 jugadores hay dos repartos: el host dice cuántos espías hay, y
  // la mesa lo usa para validar el rol que pone cada jugador. Con el resto, el
  // reparto único: no se manda nada.
  const opcionesDeEspias = opcionesEspias(jugadores.length);
  const mazos = personajes ? nombresDeMazos(personajes) : null;
  const [espias, setEspias] = useState<number | null>(() => opcionesDeEspias?.[0] ?? null);
  const [estado, setEstado] = useState<
    "idle" | "creando" | "creandoAuto" | "enviando" | "reiniciando"
  >("idle");
  const [aviso, setAviso] = useState<{ texto: string; error: boolean } | null>(null);
  const temporizador = useRef<number | null>(null);

  // El nivel propuesto puede llegar después (los niveles vienen de la BD):
  // mientras nadie toque el desplegable, se sigue.
  useEffect(() => {
    if (!nivelTocado) setNivel(nivelInicial);
  }, [nivelInicial, nivelTocado]);
  // El rey no necesita efecto: Ranking monta un MesaDeRonda nuevo (`key`) al
  // cambiar la ronda, los jugadores o su orden, y el useState de arriba vuelve
  // a proponer el jugador del puesto de la ronda.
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
        mensajeMesaTelegram(
          enlace,
          jugadores,
          mesa.rey,
          ronda,
          mesa.nivel,
          mesa.isRanked,
          mesa.modo,
          mesa.impreso
        )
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

  if (!isSupabaseConfigured) {
    return (
      <p className="text-sm text-gray-700">
        La mesa compartida necesita la base de datos, y este despliegue no la tiene
        configurada. Puedes cerrar la ronda directamente y apuntar los personajes en
        el formulario.{" "}
        <button type="button" className="text-blue-700 underline" onClick={onCerrarRonda}>
          Cerrar la ronda →
        </button>
      </p>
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
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <label className="flex items-center gap-2 text-sm font-medium">
              Rey
              <select
                value={rey}
                onChange={(e) => setRey(Number(e.target.value))}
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
                onChange={(e) => {
                  setNivel(Number(e.target.value));
                  setNivelTocado(true);
                }}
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
                onChange={(e) => setIsRanked(e.target.checked)}
                className="h-4 w-4"
              />
              Ranked
            </label>
            {opcionesDeEspias && (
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
              IMPRESO). Vale para la mesa y, sin mesa, para el modal. Sin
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
          {/*
            Tres formas de jugar la ronda, según cuántos usan la web. Las tres
            explicaciones son del cliente: la diferencia es quién apunta los
            personajes y quién reparte.
          */}
          <ul className="space-y-2">
            <li className="rounded border border-gray-200 p-2">
              <button
                type="button"
                className="px-3 py-2 text-sm font-medium text-gray-800 bg-gray-100 border border-gray-300 rounded-lg hover:bg-gray-200 disabled:opacity-50"
                disabled={ocupado}
                onClick={onCerrarRonda}
              >
                Jugar sin mesa compartida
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
                {estado === "creando" ? "Creando…" : "🀄️ Mesa compartida"}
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
                {estado === "creandoAuto" ? "Creando…" : "🎴 Mesa con reparto automático"}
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
          <p className="text-sm">
            Mesa {mesa?.modo === "automatico" ? "con reparto automático " : ""}de la ronda {ronda}
            {mesa ? (
              <>
                {" "}· nivel {formatearNivel(mesa.nivel)}
                {mesa.isRanked ? "" : " · no ranked"}
                {opcionesDeEspias && mesa.espias !== null
                  ? ` · ${mesa.espias} ${mesa.espias === 1 ? "espía" : "espías"}`
                  : ""}
                {mesa.impreso ? ` · mazo de ${mesa.impreso}` : ""}{" "}
                · rey{" "}
                <strong>{mesa.asientos.find((a) => a.posicion === mesa.rey)?.jugador}</strong>
              </>
            ) : null}
          </p>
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
            <button
              type="button"
              className="px-3 py-2 text-sm font-medium text-white bg-purple-600 rounded-lg hover:bg-purple-700"
              onClick={onCerrarRonda}
            >
              Siguiente: cerrar la ronda →
            </button>
            <button
              type="button"
              className="px-3 py-2 text-sm font-medium text-gray-800 bg-gray-100 border border-gray-300 rounded-lg hover:bg-gray-200 disabled:opacity-50"
              disabled={
                estado !== "idle" || !mesa || (mesa.modo === "automatico" && !personajes)
              }
              onClick={() => void reiniciar()}
              title="Todos vuelven a identificarse y a poner rol y personaje, con el mismo enlace"
            >
              {estado === "reiniciando" ? "Reiniciando…" : "🔄 Reiniciar la mesa"}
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
