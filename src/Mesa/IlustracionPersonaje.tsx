import React, { useState } from "react";
import { urlIlustracion, urlIlustracionPorDefecto } from "./ilustraciones";

interface Props {
  /** Valor de la columna `image`; null/vacío = silueta. */
  imagen: string | null | undefined;
  /** "" si la imagen es decorativa (el contenedor ya dice quién es). */
  alt: string;
  className?: string;
  /** Carga diferida salvo en la ficha, donde la imagen es lo primero que se ve. */
  loading?: "lazy" | "eager";
}

/**
 * Ilustración del personaje con respaldo: si la imagen propia falla (404, red),
 * cambia una vez a la silueta; si la silueta también falla, no pinta nada para
 * no entrar en bucle. El estado va por URL, así que cambiar de personaje lo
 * reinicia sin efectos.
 */
export default function IlustracionPersonaje({
  imagen,
  alt,
  className,
  loading = "lazy",
}: Props) {
  const principal = urlIlustracion(imagen);
  const respaldo = urlIlustracionPorDefecto();
  const [fallidas, setFallidas] = useState<ReadonlySet<string>>(() => new Set());

  const src =
    principal && !fallidas.has(principal)
      ? principal
      : respaldo && !fallidas.has(respaldo)
        ? respaldo
        : null;
  if (!src) return null;

  return (
    <img
      className={className}
      src={src}
      alt={alt}
      width={350}
      height={464}
      loading={loading}
      decoding="async"
      draggable={false}
      onError={() =>
        setFallidas((previas) => new Set(previas).add(src))
      }
    />
  );
}
