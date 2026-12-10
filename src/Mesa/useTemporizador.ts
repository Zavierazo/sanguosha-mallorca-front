import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { moverTemporizador } from "../supabase/mesaCompartida";
import type { MesaCompartida } from "./estadoMesa";
import { pitar, prepararSonido } from "./pitido";
import {
  finDelPitido,
  PITIDO_TARDE_MS,
  predecir,
  temporizadorParado,
  TEMPORIZADOR_POR_DEFECTO,
  type AccionTemporizador,
  type EstadoTemporizador,
} from "./temporizador";

export interface Temporizador {
  /** El que se pinta: el de la mesa o, mientras responde la BD, el pulsado aquí. */
  estado: EstadoTemporizador;
  /** La hora del servidor ahora mismo (ms), con la que se calcula lo que queda. */
  ahora: () => number;
  /** El fallo de la última pulsación, o null. */
  error: string | null;
  mover: (accion: AccionTemporizador) => void;
}

const ERROR_VISIBLE_MS = 6000;

/** Un uuid para la marca del reinicio (crypto.randomUUID sólo en https y localhost). */
function nuevaMarca(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * El temporizador del centro de la mesa, común a todos los móviles (script
 * 36). Vive en MesaPage y no en el tablero: con la ficha abierta (que desmonta
 * el tablero) la cuenta sigue y el pitido suena igual.
 *
 * Al pulsar, este móvil enseña al momento lo que hará la BD (`predecir`) y lo
 * mantiene hasta leer una mesa con la versión que devolvió la escritura; si la
 * BD falla, vuelve a lo de la mesa y sale el error. Las demás lecturas de esa
 * espera (más viejas) no lo pisan.
 *
 * Este hook no se repinta con el tiempo: lo hace TemporizadorMesa, que es lo
 * único que cambia cada fotograma. Aquí sólo se programa el pitido.
 */
export function useTemporizador(
  mesa: MesaCompartida | null,
  desfaseMs: number,
  recargar: () => Promise<void>
): Temporizador {
  const mesaId = mesa?.id ?? null;
  const version = mesa?.version ?? null;
  // Por campos sueltos: cada lectura trae un objeto nuevo y el pitido no debe
  // reprogramarse si la cuenta no ha cambiado.
  const duracionS = mesa?.temporizador.duracionS ?? TEMPORIZADOR_POR_DEFECTO;
  const finMs = mesa?.temporizador.finMs ?? null;
  const restanteMs = mesa?.temporizador.restanteMs ?? null;
  const marcaMesa = mesa?.temporizador.marca ?? null;
  const deLaMesa = useMemo<EstadoTemporizador>(
    () => ({ ...temporizadorParado(duracionS), finMs, restanteMs, marca: marcaMesa }),
    [duracionS, finMs, restanteMs, marcaMesa]
  );

  const desfase = useRef(desfaseMs);
  desfase.current = desfaseMs;
  const ahora = useCallback(() => Date.now() + desfase.current, []);

  /*
   * Lo pulsado aquí, hasta que la mesa leída lo incluya. `version` es la que
   * devolvió la escritura (null mientras está en vuelo).
   */
  const [pulsado, setPulsado] = useState<{
    estado: EstadoTemporizador;
    version: number | null;
    turno: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const turno = useRef(0);
  // La marca de mi último reinicio: sólo en memoria (al recargar, ya no pito).
  const miMarca = useRef<string | null>(null);

  // El error es de una pulsación: a los pocos segundos ya no dice nada útil
  // (entretanto otro puede haber movido la cuenta).
  useEffect(() => {
    if (error === null) return;
    const t = window.setTimeout(() => setError(null), ERROR_VISIBLE_MS);
    return () => window.clearTimeout(t);
  }, [error]);

  // Otra mesa (otro enlace): lo pulsado era de la anterior.
  useEffect(() => {
    turno.current += 1;
    setPulsado(null);
    setError(null);
  }, [mesaId]);

  const vigente =
    pulsado !== null && (pulsado.version === null || version === null || version < pulsado.version);
  useEffect(() => {
    if (pulsado !== null && !vigente) setPulsado(null);
  }, [pulsado, vigente]);
  const estado = vigente ? pulsado.estado : deLaMesa;

  const mover = useCallback(
    (accion: AccionTemporizador) => {
      if (mesaId === null) return;
      // Dentro del toque: es lo que deja sonar al navegador.
      if (accion === "reiniciar") prepararSonido();
      const marca = accion === "reiniciar" ? nuevaMarca() : null;
      if (marca) miMarca.current = marca;
      const mio = ++turno.current;
      setError(null);
      setPulsado((previo) => {
        const base =
          previo !== null && (previo.version === null || version === null || version < previo.version)
            ? previo.estado
            : deLaMesa;
        // La marca sólo cuenta al reiniciar (y entonces siempre la hay).
        return { estado: predecir(base, accion, ahora(), marca ?? ""), version: null, turno: mio };
      });
      moverTemporizador(mesaId, accion, marca ?? undefined)
        .then((v) => {
          if (mio !== turno.current) return;
          setPulsado((p) => (p && p.turno === mio ? { ...p, version: v } : p));
        })
        .catch((e: unknown) => {
          if (mio !== turno.current) return;
          setPulsado(null);
          setError(e instanceof Error ? e.message : String(e));
        })
        .finally(() => {
          void recargar();
        });
    },
    [ahora, deLaMesa, mesaId, recargar, version]
  );

  // El pitido: sólo si soy quien reinició y la cuenta corre (finDelPitido).
  // Si se pausa, otro reinicia o cambia el fin (la BD lo fija unas décimas
  // después que la predicción), se reprograma.
  const finPitido = finDelPitido(estado, miMarca.current);
  useEffect(() => {
    if (finPitido === null) return;
    const falta = finPitido - ahora();
    if (falta < -PITIDO_TARDE_MS) return;
    const t = window.setTimeout(pitar, Math.max(0, falta));
    return () => window.clearTimeout(t);
  }, [ahora, finPitido]);

  return { estado, ahora, error, mover };
}
