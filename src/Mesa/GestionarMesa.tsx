import React, { useMemo, useState } from "react";
import type { Personaje } from "../data";
import { SelectorPersonaje } from "../Ranking/SelectorPersonaje";
import type { PersonajeCatalogo } from "../Ranking/personajes";
import {
  elegirDinastia,
  elegirPersonaje,
  liberarAsiento,
  revelarPersonaje,
} from "../supabase/mesaCompartida";
import type { MesaCompartida } from "./estadoMesa";
import { nombreEnMesa } from "./ilustraciones";
import { cartaDe } from "./cartaMesa";
import SelectorDinastia from "./SelectorDinastia";

/**
 * Asignar, cambiar o liberar el asiento de cualquiera: para quien no tiene
 * móvil o se ha equivocado. No enseña qué ha elegido cada uno antes de la
 * revelación (sólo si está listo), para no romper el secreto.
 */
export default function GestionarMesa({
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
  /**
   * El `ejecutar` del panel, el mismo para todas las acciones: además de
   * ocupado y errores, lleva la guarda de escrituras (la acción devuelve la
   * versión en que dejó la mesa), para que el panel no compare mi identidad
   * con una mesa de antes de la escritura.
   */
  ejecutar: (accion: () => Promise<number | null>) => Promise<void>;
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
        // Lo que enseña la mesa manda: el jugador puede haber cambiado de carta
        // desde su móvil después. Lo asignado desde aquí sólo cubre lo que la
        // mesa aún no enseña (antes de la revelación).
        const asignado = a.excelId ?? asignados[a.posicion] ?? null;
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
                      const version = await elegirPersonaje(
                        mesa.id,
                        a.posicion,
                        carta && excelId !== null
                          ? { excelId, esStealth: carta.esStealth, esLe: carta.esLe }
                          : null
                      );
                      setAsignados((prev) => ({ ...prev, [a.posicion]: carta ? excelId : null }));
                      return version;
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
                      title={
                        mesa.modo === "automatico"
                          ? "Quien vuelva a entrar como este jugador ya no verá su rol ni su mano"
                          : undefined
                      }
                    >
                      {mesa.modo === "automatico" ? "Liberar jugador (oculta su rol)" : "Liberar jugador"}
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
