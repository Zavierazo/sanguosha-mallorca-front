/**
 * Qué está esperando el modal de la ronda para tener los datos de su mesa.
 *
 * De aquí salen a la vez el aviso de la cabecera ("⏳ Leyendo la mesa…") y el
 * bloqueo de "Siguiente ronda" / "Guardar sesión": lo que llega de la mesa
 * sobrescribe Alive, el rey, los roles y el ganador, así que apuntar la ronda
 * antes la guardaría con datos que no son los de la mesa.
 *
 * - "mesa": leyendo leer_mesa_host / leer_final_mesa, o aún sin empezar (el
 *   primer pintado, antes de que el efecto lance la lectura).
 * - "personajes": la mesa trae cartas y falta la lista de personajes para
 *   poner sus nombres en el formulario.
 * - null: nada que esperar. También cuando la espera no va a acabar: la mesa
 *   ha fallado o ya no existe, o la lista de personajes ha fallado. Si no, los
 *   botones se quedarían bloqueados para siempre.
 */
export type FaseCargaMesa = "mesa" | "personajes" | null;

export function faseCargaMesa(e: {
  hayMesa: boolean;
  /** Hay una lectura de la mesa en marcha. */
  cargando: boolean;
  /** La última lectura de la mesa falló (o la mesa ya no existe). */
  error: string | null;
  /** Las cartas de la última lectura, por jugador; null si aún no se ha leído. */
  excelIdsMesa: Readonly<Record<string, number>> | null;
  hayCatalogo: boolean;
  catalogoFallido: boolean;
}): FaseCargaMesa {
  if (!e.hayMesa) return null;
  if (e.cargando) return "mesa";
  if (e.error !== null) return null;
  if (e.excelIdsMesa === null) return "mesa";
  if (Object.keys(e.excelIdsMesa).length === 0) return null;
  if (!e.hayCatalogo && !e.catalogoFallido) return "personajes";
  return null;
}
