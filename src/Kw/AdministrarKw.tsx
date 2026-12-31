import React, { useState } from "react";
import { liberarAsientoKw } from "../supabase/mesaKw";
import { mensajeErrorKw, type MesaKw } from "./estadoMesaKw";
import type { TextosKw } from "./textosKw";

/**
 * Administrar: los asientos y "Liberar" en los ocupados (cualquiera puede,
 * confianza total). Liberar conserva contraseña, mano y elección: quien
 * vuelva a ese asiento entra con la misma contraseña y sigue donde estaba.
 */
export default function AdministrarKw({
  mesa,
  t,
  miPosicion,
  onVolver,
}: {
  mesa: MesaKw;
  t: TextosKw;
  miPosicion: number | null;
  onVolver: () => void;
}) {
  const [liberando, setLiberando] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const liberar = async (posicion: number) => {
    if (liberando !== null || !window.confirm(t.seguroLiberar(posicion + 1))) return;
    setLiberando(posicion);
    setError(null);
    try {
      // La mesa se relee sola con el aviso de Realtime.
      await liberarAsientoKw(mesa.id, posicion);
    } catch (e: unknown) {
      setError(mensajeErrorKw(e, t, "liberar"));
    } finally {
      setLiberando(null);
    }
  };

  return (
    <div className="kw-panel">
      <h1 className="kw-titulo">{t.tituloAdministrar}</h1>
      <ul className="kw-admin-lista">
        {mesa.asientos.map((a) => (
          <li key={a.posicion} className="kw-admin-fila">
            <strong>#{a.posicion + 1}</strong>
            <span className="kw-admin-estado">
              {a.ocupado ? t.dentro : t.libre}
              {a.confirmado ? ` · ${t.haElegido}` : ""}
              {a.posicion === miPosicion ? " · 👤" : ""}
            </span>
            {a.ocupado && (
              <button
                type="button"
                className="kw-boton kw-boton--secundario"
                disabled={liberando !== null}
                aria-busy={liberando === a.posicion}
                onClick={() => void liberar(a.posicion)}
              >
                {liberando === a.posicion ? "⏳" : t.liberar}
              </button>
            )}
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="kw-error">{error}</p>}
      <button type="button" className="kw-boton" onClick={onVolver}>
        {t.volver}
      </button>
    </div>
  );
}
