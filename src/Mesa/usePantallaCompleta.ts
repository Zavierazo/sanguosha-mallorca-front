import { useCallback, useEffect, useState } from "react";

export interface PantallaCompleta {
  /** El navegador la permite (false en iPhone y en algunos navegadores internos de apps). */
  soportada: boolean;
  /** La página está ahora en pantalla completa. */
  activa: boolean;
  /** Entra o sale. Tiene que llamarse desde un toque del usuario. */
  alternar: () => void;
}

const enPantallaCompleta = () =>
  typeof document !== "undefined" && document.fullscreenElement !== null;

/**
 * La pantalla completa de la Mesa. Se usa en MesaPage y no en el panel (que
 * tiene el interruptor, en Gestionar): abrir una ficha desmonta el panel, y
 * eso no debe sacar de la pantalla completa. Al salir de la Mesa (desmontar
 * MesaPage) se sale de ella, para no dejar al jugador en Ranking sin la barra
 * del navegador.
 *
 * Los navegadores sólo la conceden justo tras un toque del usuario: por eso
 * no se pide al entrar, sólo con el interruptor "Pantalla completa".
 */
export function usePantallaCompleta(): PantallaCompleta {
  const soportada =
    typeof document !== "undefined" &&
    document.fullscreenEnabled === true &&
    typeof document.documentElement.requestFullscreen === "function";
  const [activa, setActiva] = useState(enPantallaCompleta);

  useEffect(() => {
    if (!soportada) return;
    // También cuando se sale por fuera de la web (gesto de volver, Esc).
    const alCambiar = () => setActiva(enPantallaCompleta());
    document.addEventListener("fullscreenchange", alCambiar);
    return () => {
      document.removeEventListener("fullscreenchange", alCambiar);
      if (enPantallaCompleta()) void document.exitFullscreen().catch(() => {});
    };
  }, [soportada]);

  const alternar = useCallback(() => {
    if (!soportada) return;
    // Un rechazo del navegador no se enseña: la opción sigue ahí para volver a probar.
    if (enPantallaCompleta()) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void document.documentElement
        .requestFullscreen({ navigationUI: "hide" })
        .catch(() => {});
    }
  }, [soportada]);

  return { soportada, activa, alternar };
}
