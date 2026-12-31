import React, { useState } from "react";
import { entrarAsientoKw } from "../supabase/mesaKw";
import { mensajeErrorKw, type IdentidadKw, type MesaKw } from "./estadoMesaKw";
import type { TextosKw } from "./textosKw";

/**
 * "Escoge tu número de asiento": #1..#N en huecos fijos (un ocupado queda gris
 * en su sitio, como en la Mesa compartida: si se filtraran, los botones se
 * correrían). Al tocar uno, la contraseña: crearla si nadie ha entrado nunca,
 * escribirla si ya la tiene.
 */
export default function AsientosKw({
  mesa,
  t,
  onDentro,
}: {
  mesa: MesaKw;
  t: TextosKw;
  onDentro: (identidad: IdentidadKw) => void;
}) {
  const [elegido, setElegido] = useState<number | null>(null);
  const [clave, setClave] = useState("");
  const [entrando, setEntrando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const asiento = elegido === null ? null : mesa.asientos[elegido];

  const abrir = (posicion: number) => {
    setElegido(posicion);
    setClave("");
    setError(null);
  };

  const entrar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (elegido === null || entrando || clave.length === 0) return;
    setEntrando(true);
    setError(null);
    try {
      const { token } = await entrarAsientoKw(mesa.id, elegido, clave);
      onDentro({ posicion: elegido, token });
    } catch (err: unknown) {
      setError(mensajeErrorKw(err, t, "entrar"));
      setEntrando(false);
    }
  };

  return (
    <div className="kw-panel">
      <h1 className="kw-titulo">{t.escogeAsiento}</h1>
      <div className="kw-asientos">
        {mesa.asientos.map((a) => (
          <button
            key={a.posicion}
            type="button"
            className={`kw-asiento${a.ocupado ? " kw-asiento--ocupado" : ""}`}
            disabled={a.ocupado}
            onClick={() => abrir(a.posicion)}
          >
            #{a.posicion + 1}
            {a.ocupado && <small>{t.ocupado}</small>}
          </button>
        ))}
      </div>

      {asiento && elegido !== null && (
        <div className="kw-menu-fondo" onClick={() => !entrando && setElegido(null)}>
          <form className="kw-menu kw-clave" onSubmit={(e) => void entrar(e)} onClick={(e) => e.stopPropagation()}>
            <p>{asiento.conClave ? t.escribeClave(elegido + 1) : t.creaClave(elegido + 1)}</p>
            <label>
              {t.clave}
              <input
                type="password"
                autoComplete={asiento.conClave ? "current-password" : "new-password"}
                maxLength={40}
                value={clave}
                onChange={(e) => setClave(e.target.value)}
                autoFocus
              />
            </label>
            {error && <p role="alert" className="kw-error">{error}</p>}
            <div className="kw-clave-botones">
              <button
                type="button"
                className="kw-boton kw-boton--secundario"
                disabled={entrando}
                onClick={() => setElegido(null)}
              >
                {t.cancelar}
              </button>
              <button type="submit" className="kw-boton" disabled={entrando || clave.length === 0} aria-busy={entrando}>
                {entrando ? t.entrando : t.entrar}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
