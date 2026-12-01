import React, { useEffect, useMemo, useRef, useState } from "react";
import type { Personaje } from "../data";
import { SelectorPersonaje } from "../Ranking/SelectorPersonaje";
import type { PersonajeCatalogo } from "../Ranking/personajes";
import {
  elegirDinastia,
  elegirPersonaje,
  liberarAsiento,
  reclamarAsiento,
  revelarPersonaje,
} from "../supabase/mesaCompartida";
import { COLOR_DINASTIA, dinastiasLE, esDinastiaLE, type DinastiaLE } from "./dinastias";
import {
  asientosLibres,
  controlesJugador,
  guardarMiAsiento,
  leerMiAsiento,
  type AsientoCompartido,
  type MesaCompartida,
  type MiAsiento,
} from "./estadoMesa";
import { nombreEnMesa } from "./ilustraciones";
import MazoModal from "./MazoModal";

type Vista = "identificar" | "mio" | "gestionar" | null;

interface Props {
  mesa: MesaCompartida;
  personajes: Personaje[] | null;
  enVivo: boolean;
  recargar: () => Promise<void>;
  /** Abre la ficha de una carta (la propia, aunque los demás no la vean). */
  abrirFicha: (excelId: number) => void;
}

const mensajeError = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** La carta del catálogo con lo que la mesa necesita saber de ella. */
function cartaDe(personajes: Personaje[] | null, excelId: number | null) {
  if (excelId === null) return null;
  const p = personajes?.find((x) => x.excelId === excelId);
  return p ? { personaje: p, esStealth: p.esStealth === true, esLe: esDinastiaLE(p.dinastia) } : null;
}

/** Botones de dinastía para un LE (los de JIN, sólo a nivel 9 o más). */
function SelectorDinastia({
  nivel,
  valor,
  onElegir,
  deshabilitado,
}: {
  nivel: number;
  valor: DinastiaLE | null;
  onElegir: (d: DinastiaLE) => void;
  deshabilitado: boolean;
}) {
  return (
    <fieldset className="mesa-panel-dinastias">
      <legend>Dinastía (personaje LE)</legend>
      <div>
        {dinastiasLE(nivel).map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={valor === d}
            disabled={deshabilitado}
            style={{ borderColor: COLOR_DINASTIA[d] }}
            onClick={() => onElegir(d)}
          >
            <span aria-hidden="true" style={{ background: COLOR_DINASTIA[d] }} />
            {d}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Los controles de la Mesa compartida: quién soy, mi personaje (con dinastía
 * si es LE y "Revelar" si es stealth) y "Gestionar mesa", abierto a cualquiera
 * (confianza total) para asignar o corregir el personaje de otro.
 *
 * La mesa enmascarada no devuelve la carta propia hasta la revelación, así que
 * la que se ve aquí sale de lo que recuerda este dispositivo (estadoMesa.ts,
 * `mesaIdentidad-v1`).
 */
export default function PanelMesaCompartida({
  mesa,
  personajes,
  enVivo,
  recargar,
  abrirFicha,
}: Props) {
  const [mio, setMio] = useState<MiAsiento | null>(() => leerMiAsiento(mesa.id));
  const [vista, setVista] = useState<Vista>(() =>
    leerMiAsiento(mesa.id) ? null : "identificar"
  );
  const [mazoAbierto, setMazoAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const catalogo = useMemo<PersonajeCatalogo[] | null>(
    () =>
      personajes?.map(({ nombre, nivel, dinastia, excelId }) => ({
        nombre,
        nivel,
        dinastia,
        excelId,
      })) ?? null,
    [personajes]
  );

  const miAsiento: AsientoCompartido | undefined =
    mio === null ? undefined : mesa.asientos.find((a) => a.posicion === mio.posicion);

  const guardarMio = (nuevo: MiAsiento | null) => {
    guardarMiAsiento(mesa.id, nuevo);
    setMio(nuevo);
  };

  // Si alguien liberó mi asiento (Gestionar mesa), ya no soy ese jugador. Y si
  // otro cambió mi carta y ya es visible, se adopta la de la mesa.
  //
  // Sólo con una mesa leída DESPUÉS de la última escritura propia: justo tras
  // reclamar o elegir, la mesa que hay en pantalla es la de antes, y comparar
  // con ella desharía lo que se acaba de hacer.
  const versionAlEscribir = useRef(-1);
  useEffect(() => {
    if (mio === null || miAsiento === undefined) return;
    if (mesa.version <= versionAlEscribir.current) return;
    if (!miAsiento.reclamado) {
      guardarMiAsiento(mesa.id, null);
      setMio(null);
      setVista("identificar");
      return;
    }
    if (miAsiento.excelId !== null && miAsiento.excelId !== mio.excelId) {
      const nuevo = { ...mio, excelId: miAsiento.excelId, dinastia: miAsiento.dinastia };
      guardarMiAsiento(mesa.id, nuevo);
      setMio(nuevo);
    }
  }, [mesa.id, mesa.version, mio, miAsiento]);

  const ejecutar = async (accion: () => Promise<void>) => {
    versionAlEscribir.current = mesa.version;
    setOcupado(true);
    setError(null);
    try {
      await accion();
    } catch (e: unknown) {
      setError(mensajeError(e));
    } finally {
      setOcupado(false);
      void recargar();
    }
  };

  const identificarme = (asiento: AsientoCompartido) =>
    ejecutar(async () => {
      await reclamarAsiento(mesa.id, asiento.posicion);
      guardarMio({ posicion: asiento.posicion, excelId: null, dinastia: null });
      setVista("mio");
    });

  const cambiarDeJugador = () =>
    ejecutar(async () => {
      if (mio) await liberarAsiento(mesa.id, mio.posicion);
      guardarMio(null);
      setVista("identificar");
    });

  const elegirMiCarta = (excelId: number | null) =>
    ejecutar(async () => {
      if (!mio) return;
      const carta = cartaDe(personajes, excelId);
      await elegirPersonaje(
        mesa.id,
        mio.posicion,
        carta && excelId !== null ? { excelId, esStealth: carta.esStealth, esLe: carta.esLe } : null
      );
      guardarMio({ ...mio, excelId: carta ? excelId : null, dinastia: null });
    });

  const elegirMiDinastia = (d: DinastiaLE) =>
    ejecutar(async () => {
      if (!mio) return;
      await elegirDinastia(mesa.id, mio.posicion, d);
      guardarMio({ ...mio, dinastia: d });
    });

  const miCarta = cartaDe(personajes, mio?.excelId ?? null);
  const controles = controlesJugador(miCarta, miAsiento);
  const listos = mesa.asientos.filter((a) => a.listo).length;
  const libres = asientosLibres(mesa);

  return (
    <>
      <div className="mesa-barra" role="toolbar" aria-label="Mesa compartida">
        <button
          type="button"
          className="mesa-esquina mesa-esquina--sup-izq"
          onClick={() => setVista(mio ? "mio" : "identificar")}
        >
          {miAsiento ? `👤 ${miAsiento.jugador}` : "👤 ¿Quién eres?"}
        </button>
        <button
          type="button"
          className="mesa-esquina mesa-esquina--sup-der"
          onClick={() => setVista("gestionar")}
        >
          ⚙️ Gestionar
        </button>
        <div className="mesa-esquina mesa-esquina--inf-izq">
          <a
            href="/faq.pdf"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Abrir el FAQ (PDF, en una pestaña nueva)"
          >
            📖 FAQ
          </a>
          <button
            type="button"
            aria-label="Abrir el recuento de cartas del mazo"
            onClick={() => setMazoAbierto(true)}
          >
            🃏 Deck
          </button>
        </div>
        <div className="mesa-esquina mesa-esquina--inf-der">
          {!enVivo && (
            <button type="button" onClick={() => void recargar()} aria-label="Recargar la mesa">
              🔄
            </button>
          )}
          <span
            className={`mesa-barra-estado${enVivo ? " mesa-barra-estado--vivo" : ""}`}
            title={enVivo ? "Los cambios llegan solos" : "Sin conexión en vivo: se recarga cada 20 s"}
          >
            {mesa.fase === "revelada" ? "Revelada" : `${listos}/${mesa.asientos.length} listos`}
            {enVivo ? " · en vivo" : ""}
          </span>
        </div>
      </div>

      {mazoAbierto && <MazoModal onCerrar={() => setMazoAbierto(false)} />}

      {vista !== null && (
        <div className="mesa-hoja-fondo" onClick={() => setVista(null)}>
          <section
            className="mesa-hoja"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mesa-hoja-titulo"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="mesa-hoja-cabecera">
              <h2 id="mesa-hoja-titulo">
                {vista === "identificar"
                  ? "¿Quién eres?"
                  : vista === "mio"
                    ? `Tu personaje${miAsiento ? ` · ${miAsiento.jugador}` : ""}`
                    : "Gestionar mesa"}
              </h2>
              <button type="button" onClick={() => setVista(null)} aria-label="Cerrar">
                ✕
              </button>
            </header>
            <p className="mesa-hoja-nivel">
              Partida de nivel {mesa.nivel}
              {mesa.isRanked ? "" : " · no ranked"}
            </p>

            {error && (
              <p className="mesa-hoja-error" role="alert">
                {error}
              </p>
            )}

            {vista === "identificar" && (
              <>
                {libres.length === 0 ? (
                  <p>Todos los jugadores ya se han identificado.</p>
                ) : (
                  <ul className="mesa-hoja-lista">
                    {libres.map((a) => (
                      <li key={a.posicion}>
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() => void identificarme(a)}
                        >
                          {a.posicion === mesa.rey ? "👑 " : ""}
                          {a.jugador}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <button type="button" className="mesa-hoja-secundario" onClick={() => setVista(null)}>
                  Sólo mirar
                </button>
              </>
            )}

            {vista === "mio" && mio && miAsiento && (
              <>
                <SelectorPersonaje
                  personajes={catalogo}
                  nivel={mesa.nivel}
                  valor={miCarta?.personaje.nombre ?? null}
                  excelId={mio.excelId}
                  onChange={(excelId) => void elegirMiCarta(excelId)}
                  disabled={ocupado}
                  ariaLabel={`Personaje de ${miAsiento.jugador}`}
                />
                {controles.pedirDinastia && (
                  <SelectorDinastia
                    nivel={mesa.nivel}
                    valor={mio.dinastia}
                    deshabilitado={ocupado}
                    onElegir={(d) => void elegirMiDinastia(d)}
                  />
                )}
                {controles.pedirDinastia && mio.dinastia === null && (
                  <p className="mesa-hoja-aviso">
                    Elige la dinastía: hasta entonces no se revela la mesa.
                  </p>
                )}
                {controles.avisoStealth && (
                  <p className="mesa-hoja-aviso">
                    Tu personaje tiene <strong>stealth</strong>: los demás verán
                    «Stealth» hasta que lo reveles.
                  </p>
                )}
                {controles.puedeRevelar && (
                  <button
                    type="button"
                    className="mesa-hoja-principal"
                    disabled={ocupado}
                    onClick={() => void ejecutar(() => revelarPersonaje(mesa.id, mio.posicion))}
                  >
                    Revelar mi personaje
                  </button>
                )}
                <p className="mesa-hoja-estado">
                  {mesa.fase === "revelada"
                    ? "Todos han elegido: la mesa está revelada."
                    : mesa.rey === mio.posicion
                      ? "Eres el rey: tu personaje se ve en cuanto lo eliges."
                      : `Esperando a que elijan todos (${listos}/${mesa.asientos.length}).`}
                </p>
                <div className="mesa-hoja-acciones">
                  {miCarta && (
                    <button type="button" onClick={() => abrirFicha(miCarta.personaje.excelId!)}>
                      Ver ficha
                    </button>
                  )}
                  <button type="button" disabled={ocupado} onClick={() => void cambiarDeJugador()}>
                    No soy {miAsiento.jugador}
                  </button>
                </div>
              </>
            )}

            {vista === "gestionar" && (
              <GestionarMesa
                mesa={mesa}
                personajes={personajes}
                catalogo={catalogo}
                ocupado={ocupado}
                ejecutar={ejecutar}
              />
            )}
          </section>
        </div>
      )}
    </>
  );
}

/**
 * Asignar, cambiar o liberar el asiento de cualquiera: para quien no tiene
 * móvil o se ha equivocado. No enseña qué ha elegido cada uno antes de la
 * revelación (sólo si está listo), para no romper el secreto.
 */
function GestionarMesa({
  mesa,
  personajes,
  catalogo,
  ocupado,
  ejecutar,
}: {
  mesa: MesaCompartida;
  personajes: Personaje[] | null;
  catalogo: PersonajeCatalogo[] | null;
  ocupado: boolean;
  ejecutar: (accion: () => Promise<void>) => Promise<void>;
}) {
  const [abierto, setAbierto] = useState<number | null>(null);
  // Lo que se acaba de asignar desde aquí, para saber si pedir dinastía.
  const [asignados, setAsignados] = useState<Record<number, number | null>>({});
  const porExcelId = useMemo(
    () => new Map(personajes?.map((p) => [p.excelId, p]) ?? []),
    [personajes]
  );

  return (
    <ul className="mesa-gestion">
      {mesa.asientos.map((a) => {
        const visible = a.excelId !== null ? porExcelId.get(a.excelId) : undefined;
        const asignado = asignados[a.posicion] ?? a.excelId;
        const cartaAsignada = cartaDe(personajes, asignado ?? null);
        const estado = a.oculto
          ? "Stealth"
          : visible
            ? nombreEnMesa(visible)
            : a.listo
              ? "elegido"
              : "pendiente";
        return (
          <li key={a.posicion}>
            <div className="mesa-gestion-fila">
              <span>
                {a.posicion === mesa.rey ? "👑 " : ""}
                <strong>{a.jugador}</strong>
                {a.reclamado ? " · conectado" : ""}
              </span>
              <span className="mesa-gestion-estado">
                {estado}
                {a.dinastia ? ` · ${a.dinastia}` : ""}
              </span>
              <button
                type="button"
                aria-expanded={abierto === a.posicion}
                onClick={() => setAbierto(abierto === a.posicion ? null : a.posicion)}
              >
                {abierto === a.posicion ? "Cerrar" : "Cambiar"}
              </button>
            </div>
            {abierto === a.posicion && (
              <div className="mesa-gestion-detalle">
                <SelectorPersonaje
                  personajes={catalogo}
                  nivel={mesa.nivel}
                  valor={cartaAsignada?.personaje.nombre ?? null}
                  excelId={asignado ?? null}
                  disabled={ocupado}
                  ariaLabel={`Personaje de ${a.jugador}`}
                  onChange={(excelId) =>
                    void ejecutar(async () => {
                      const carta = cartaDe(personajes, excelId);
                      await elegirPersonaje(
                        mesa.id,
                        a.posicion,
                        carta && excelId !== null
                          ? { excelId, esStealth: carta.esStealth, esLe: carta.esLe }
                          : null
                      );
                      setAsignados((prev) => ({ ...prev, [a.posicion]: carta ? excelId : null }));
                    })
                  }
                />
                {cartaAsignada?.esLe && (
                  <SelectorDinastia
                    nivel={mesa.nivel}
                    valor={a.dinastia}
                    deshabilitado={ocupado}
                    onElegir={(d) => void ejecutar(() => elegirDinastia(mesa.id, a.posicion, d))}
                  />
                )}
                <div className="mesa-hoja-acciones">
                  {a.oculto && (
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => void ejecutar(() => revelarPersonaje(mesa.id, a.posicion))}
                    >
                      Revelar
                    </button>
                  )}
                  {a.reclamado && (
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => void ejecutar(() => liberarAsiento(mesa.id, a.posicion))}
                    >
                      Liberar jugador
                    </button>
                  )}
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
