import React, { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import catalogo from "virtual:catalogo-kw";
import { usePantallaCompleta } from "../Mesa/usePantallaCompleta";
import { confirmarKw } from "../supabase/mesaKw";
import AdministrarKw from "./AdministrarKw";
import AsientosKw from "./AsientosKw";
import CarruselKw from "./CarruselKw";
import type { PersonajeKw } from "./catalogoKw";
import {
  guardarIdentidadKw,
  guardarVistaKw,
  idMesaDelEnlace,
  leerIdentidadKw,
  leerIdiomaRecordado,
  leerVistaKw,
  mensajeErrorKw,
  VISTA_INICIAL,
  type IdentidadKw,
  type VistaKw,
} from "./estadoMesaKw";
import type { EleccionKw } from "./reglasKw";
import { IDIOMA_INICIAL_KW, LANG_HTML, TEXTOS_KW } from "./textosKw";
import { useMesaKw, useMiAsientoKw } from "./useMesaKw";
import VistaCartasKw from "./VistaCartasKw";
import "./Kw.css";

const porId = new Map<string, PersonajeKw>(catalogo.map((p) => [p.id, p]));

/**
 * /kw/mesa?m=<uuid>: la mesa de Kingdom Wars de un jugador. Elige asiento
 * (con contraseña), elige y confirma dos cartas, y después las ve a pantalla
 * completa. Aquí vive el estado (identidad, vista, Administrar, pantalla
 * completa); las piezas sólo pintan.
 */
export default function MesaKwPage() {
  const [params] = useSearchParams();
  const id = idMesaDelEnlace(params.get("m"));
  // Otra mesa en la misma pestaña empieza de cero (identidad y vista son por mesa).
  return <MesaKw key={id ?? ""} id={id} />;
}

function MesaKw({ id }: { id: string | null }) {
  const { mesa, cargando, noExiste, error, enVivo, recargar } = useMesaKw(id);

  const [identidad, setIdentidadEstado] = useState<IdentidadKw | null>(() =>
    id ? leerIdentidadKw(id) : null
  );
  const setIdentidad = useCallback(
    (nueva: IdentidadKw | null) => {
      if (id) guardarIdentidadKw(id, nueva);
      setIdentidadEstado(nueva);
    },
    [id]
  );
  const alPerderAsiento = useCallback(() => setIdentidad(null), [setIdentidad]);
  const mio = useMiAsientoKw(id, identidad, mesa?.version ?? null, alPerderAsiento);

  const [vista, setVistaEstado] = useState<VistaKw>(() => (id ? leerVistaKw(id) : VISTA_INICIAL));
  const setVista = (nueva: VistaKw) => {
    if (id) guardarVistaKw(id, nueva);
    setVistaEstado(nueva);
  };

  const [administrando, setAdministrando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [errorConfirmar, setErrorConfirmar] = useState<string | null>(null);
  const pantallaCompleta = usePantallaCompleta();

  const idioma = mesa?.idioma ?? leerIdiomaRecordado() ?? IDIOMA_INICIAL_KW;
  const t = TEXTOS_KW[idioma];

  const mano = useMemo(() => {
    const ids = mio.miAsiento?.mano ?? [];
    const cartas = ids.map((c) => porId.get(c));
    return cartas.every((c): c is PersonajeKw => c !== undefined) ? cartas : null;
  }, [mio.miAsiento]);

  const confirmar = async (eleccion: EleccionKw) => {
    if (!mesa || !identidad || eleccion.dinastia === null || confirmando) return;
    setConfirmando(true);
    setErrorConfirmar(null);
    try {
      const [izquierda, derecha] = eleccion.cartas;
      await confirmarKw(mesa.id, identidad.posicion, identidad.token, izquierda, derecha, eleccion.dinastia);
      // La versión nueva hace releer mi asiento, que ya trae las elegidas.
      await recargar();
    } catch (e: unknown) {
      setErrorConfirmar(mensajeErrorKw(e, t, "confirmar"));
    } finally {
      setConfirmando(false);
    }
  };

  const envoltura = (contenido: React.ReactNode) => (
    <div className="kw-pagina" lang={LANG_HTML[idioma]}>
      {contenido}
    </div>
  );

  const reintentar = (mensaje: string, onReintentar: () => void) =>
    envoltura(
      <div className="kw-panel">
        <p role="alert" className="kw-error">{mensaje}</p>
        <button type="button" className="kw-boton" onClick={onReintentar}>
          {t.reintentar}
        </button>
      </div>
    );

  if (!id) return envoltura(<p className="kw-panel">{t.enlaceNoValido}</p>);
  if (cargando && !mesa) return envoltura(<p className="kw-panel">{t.cargando}</p>);
  if (noExiste) return envoltura(<p className="kw-panel">{t.noExiste}</p>);
  if (!mesa) return reintentar(mensajeErrorKw(error, t, "leer"), () => void recargar());

  // Lectura fallida con la mesa ya cargada: se sigue, avisando.
  const aviso = error !== null || !enVivo ? (
    <button type="button" className="kw-sin-actualizar" onClick={() => void recargar()}>
      {error !== null ? t.sinActualizar : "🔄"}
    </button>
  ) : null;

  if (administrando) {
    return envoltura(
      <AdministrarKw
        mesa={mesa}
        t={t}
        miPosicion={identidad?.posicion ?? null}
        onVolver={() => setAdministrando(false)}
      />
    );
  }

  const botonAdministrar = (
    <button type="button" className="kw-enlace-admin" onClick={() => setAdministrando(true)}>
      ⚙️ {t.administrar}
    </button>
  );

  if (!identidad) {
    return envoltura(
      <>
        {aviso}
        <AsientosKw mesa={mesa} t={t} onDentro={setIdentidad} />
        {botonAdministrar}
      </>
    );
  }

  const miAsiento = mio.miAsiento;
  if (!miAsiento) {
    return mio.error !== null
      ? reintentar(mensajeErrorKw(mio.error, t, "leer"), mio.reintentar)
      : envoltura(<p className="kw-panel">{t.cargando}</p>);
  }
  if (!mano) return envoltura(<p role="alert" className="kw-panel kw-error">{t.manoDesconocida}</p>);

  if (miAsiento.elegidas && miAsiento.dinastia) {
    const [izq, der] = miAsiento.elegidas.map((c) => porId.get(c));
    if (!izq || !der) {
      return envoltura(<p role="alert" className="kw-panel kw-error">{t.manoDesconocida}</p>);
    }
    return envoltura(
      <>
        <VistaCartasKw
          izquierda={izq}
          derecha={der}
          dinastia={miAsiento.dinastia}
          vista={vista}
          onCambiarVista={setVista}
          t={t}
          pantallaCompleta={pantallaCompleta}
          onAdministrar={() => setAdministrando(true)}
        />
        {aviso}
      </>
    );
  }

  return envoltura(
    <>
      {aviso}
      <div className="kw-cabecera">
        <strong>{t.tuAsiento(identidad.posicion + 1)}</strong>
      </div>
      <CarruselKw
        mano={mano}
        baneadas={mesa.baneadas}
        t={t}
        ocupado={confirmando}
        onConfirmar={(e) => void confirmar(e)}
      />
      {errorConfirmar && <p role="alert" className="kw-error kw-panel">{errorConfirmar}</p>}
      {botonAdministrar}
    </>
  );
}
