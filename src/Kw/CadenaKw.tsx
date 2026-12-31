import React from "react";

/**
 * Chain (连环状态): una cadena de metal de lado a lado por el centro de las dos
 * cartas. Eslabones alternos (un óvalo de frente y una barra de canto) en un
 * patrón SVG que se repite a lo ancho, con un degradado de metal; sin ficheros
 * aparte. La tira mide siempre lo mismo (48 px) y el patrón no se estira.
 */
const CadenaKw = () => (
  <div className="kw-cadena" aria-hidden="true">
    <svg width="100%" height="100%">
      <defs>
        <linearGradient id="kw-metal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f4f6f8" />
          <stop offset="0.35" stopColor="#a9b1ba" />
          <stop offset="0.6" stopColor="#5b636c" />
          <stop offset="1" stopColor="#d3d8dd" />
        </linearGradient>
        <pattern id="kw-eslabones" width="60" height="48" patternUnits="userSpaceOnUse">
          {/* De frente: un óvalo hueco, con su sombra. */}
          <rect x="3" y="7" width="38" height="34" rx="17" fill="none" stroke="#16191c" strokeWidth="10" />
          <rect x="3" y="7" width="38" height="34" rx="17" fill="none" stroke="url(#kw-metal)" strokeWidth="6.5" />
          {/* De canto: la barra que lo une con el siguiente. */}
          <rect x="31" y="18" width="32" height="12" rx="6" fill="#16191c" />
          <rect x="32" y="19.5" width="30" height="9" rx="4.5" fill="url(#kw-metal)" />
          <rect x="34" y="20.5" width="24" height="2" rx="1" fill="#ffffff" opacity="0.7" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#kw-eslabones)" />
    </svg>
  </div>
);

export default CadenaKw;
