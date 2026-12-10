/**
 * El pitido del temporizador al llegar a 0: tres tonos cortos y agudos
 * generados con Web Audio (sin fichero de sonido), y una vibración donde el
 * navegador la permite (Android; el iPhone no vibra desde la web).
 *
 * Los navegadores no dejan sonar una página que no se ha tocado: el audio se
 * desbloquea con `prepararSonido()`, que hay que llamar DENTRO del toque de
 * reiniciar (antes de cualquier `await`). Sólo pita el móvil que reinició, así
 * que ese toque siempre existe. Con el iPhone en silencio no suena.
 */

type ConstructorAudio = typeof AudioContext;

let contexto: AudioContext | null = null;

function crearContexto(): AudioContext | null {
  if (contexto) return contexto;
  const Ctor: ConstructorAudio | undefined =
    typeof window === "undefined"
      ? undefined
      : window.AudioContext ??
        (window as unknown as { webkitAudioContext?: ConstructorAudio }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    contexto = new Ctor();
  } catch {
    contexto = null;
  }
  return contexto;
}

/** Desbloquea el audio. Llamar desde un toque del usuario. */
export function prepararSonido(): void {
  const ctx = crearContexto();
  if (ctx && ctx.state !== "running") void ctx.resume().catch(() => {});
}

const TONOS = 3;
const FRECUENCIA_HZ = 880;
const DURACION_S = 0.15;
const SEPARACION_S = 0.12;
const VOLUMEN = 0.35;

/** Tres pitidos y, donde se pueda, una vibración. Un fallo se ignora. */
export function pitar(): void {
  try {
    navigator.vibrate?.([200, 100, 200, 100, 200]);
  } catch {
    // Algunos navegadores internos lanzan en vez de no hacer nada.
  }
  const ctx = crearContexto();
  if (!ctx) return;
  try {
    if (ctx.state !== "running") void ctx.resume().catch(() => {});
    const inicio = ctx.currentTime + 0.02;
    for (let i = 0; i < TONOS; i++) {
      const t = inicio + i * (DURACION_S + SEPARACION_S);
      const oscilador = ctx.createOscillator();
      const ganancia = ctx.createGain();
      oscilador.type = "square";
      oscilador.frequency.value = FRECUENCIA_HZ;
      // Subida y bajada rápidas: sin ellas el tono chasquea al empezar y acabar.
      ganancia.gain.setValueAtTime(0.0001, t);
      ganancia.gain.exponentialRampToValueAtTime(VOLUMEN, t + 0.01);
      ganancia.gain.setValueAtTime(VOLUMEN, t + DURACION_S - 0.03);
      ganancia.gain.exponentialRampToValueAtTime(0.0001, t + DURACION_S);
      oscilador.connect(ganancia).connect(ctx.destination);
      oscilador.start(t);
      oscilador.stop(t + DURACION_S + 0.01);
    }
  } catch {
    // Sin sonido: el aro en rojo y el 0 siguen ahí.
  }
}
