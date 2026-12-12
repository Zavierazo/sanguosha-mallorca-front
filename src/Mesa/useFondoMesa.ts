import { useState } from "react";
import { crearEleccionFondo, leerFondo, type EstadoFondo } from "./fondos";

/** Descarga la imagen y se resuelve cuando ya está en la caché del navegador. */
function precargarImagen(url: string): Promise<void> {
  return new Promise((resolver, rechazar) => {
    const imagen = new Image();
    imagen.onload = () => resolver();
    imagen.onerror = () => rechazar(new Error(`No se ha podido descargar ${url}`));
    imagen.src = url;
  });
}

/**
 * El fondo de la mesa de este dispositivo. Vive en MesaPage (abrir una ficha
 * desmonta el panel, y una descarga en curso no debe perderse). Al recargar,
 * el fondo guardado se pone directamente (crema mientras llega); al elegir
 * otro, se descarga antes de ponerlo (crearEleccionFondo).
 */
export function useFondoMesa(): EstadoFondo & { elegir: (id: string | null) => void } {
  const [estado, setEstado] = useState<EstadoFondo>(() => ({
    fondoId: leerFondo(),
    cargando: null,
    error: null,
  }));
  // Una sola por montaje, con el fondo con que arrancó.
  const [eleccion] = useState(() =>
    crearEleccionFondo(estado.fondoId, precargarImagen, setEstado)
  );
  return { ...estado, elegir: eleccion.elegir };
}
