import React, { useMemo, useState } from "react";
import type { Personaje } from "../data";
import { liberarAsiento, marcarMuerto } from "../supabase/mesaCompartida";
import type { MesaCompartida } from "./estadoMesa";
import { nombreEnMesa } from "./ilustraciones";

/**
 * Lo que cualquiera puede tocar en cualquier asiento: marcar muertos y liberar
 * un jugador. No asigna ni cambia cartas, dinastías ni revela stealth
 * (decisión del cliente): en la mesa automática permitía saltarse la mano, y
 * revelar a otro destapaba su stealth. Para elegir por alguien que no usa la
 * web, se entra como él en "¿Quién eres?" y luego "No soy X".
 *
 * No enseña qué ha elegido cada uno antes de la revelación (sólo si está
 * listo), para no romper el secreto.
 */
export default function GestionarMesa({
  mesa,
  personajes,
  ocupado,
  ejecutar,
}: {
  mesa: MesaCompartida;
  personajes: Personaje[] | null;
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
  const porExcelId = useMemo(
    () => new Map(personajes?.map((p) => [p.excelId, p]) ?? []),
    [personajes]
  );

  return (
    <ul className="mesa-gestion">
      {mesa.asientos.map((a) => {
        const visible = a.excelId !== null ? porExcelId.get(a.excelId) : undefined;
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
                {a.muerto ? "💀 " : ""}
                {a.posicion === mesa.rey ? "👑 " : ""}
                <strong>{a.jugador}</strong>
                {a.reclamado ? " · conectado" : ""}
              </span>
              <span className="mesa-gestion-estado">
                {estado}
                {a.dinastia ? ` · ${a.dinastia}` : ""}
                {/* Sólo si tiene rol, nunca cuál: así se ve quién no lo ha
                    puesto y, al cerrar la ronda, por qué le falta alguno. */}
                {!a.rolPuesto ? " · sin rol" : ""}
              </span>
              {/* Fuera de "Más": durante la partida es lo que más se toca. */}
              <button
                type="button"
                disabled={ocupado}
                aria-pressed={a.muerto}
                onClick={() => void ejecutar(() => marcarMuerto(mesa.id, a.posicion, !a.muerto))}
              >
                {a.muerto ? "Revivir" : "💀 Muerto"}
              </button>
              <button
                type="button"
                aria-expanded={abierto === a.posicion}
                onClick={() => setAbierto(abierto === a.posicion ? null : a.posicion)}
              >
                {abierto === a.posicion ? "Cerrar" : "Más"}
              </button>
            </div>
            {abierto === a.posicion && (
              <div className="mesa-gestion-detalle">
                <div className="mesa-hoja-acciones">
                  {/* El rol, la mano y la carta se quedan en el asiento: quien
                      vuelva a entrar como este jugador los recupera. */}
                  {a.reclamado ? (
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => void ejecutar(() => liberarAsiento(mesa.id, a.posicion))}
                    >
                      Liberar jugador
                    </button>
                  ) : (
                    <p className="mesa-hoja-estado">Nadie ha entrado como {a.jugador}.</p>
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
