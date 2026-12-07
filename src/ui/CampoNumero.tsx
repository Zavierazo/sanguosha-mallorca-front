import React, { useEffect, useRef, useState } from "react";

type AtributosInput = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "defaultValue" | "onChange" | "min" | "max"
>;

interface CampoNumeroProps extends AtributosInput {
  /** El valor vigente (el que se está usando para filtrar). */
  valor: number;
  min: number;
  max: number;
  /** Sólo se llama con un entero dentro de [min, max]. */
  onCambiar: (valor: number) => void;
}

/**
 * Cuánto se espera a que se deje de escribir antes de aplicar el número. Casi
 * todos estos campos relanzan una consulta a la BD: sin la espera, escribir
 * "12" pedía la del 1 y luego la del 12, y la tabla parpadeaba con "Cargando…".
 */
const ESPERA_MS = 400;

/**
 * Un campo de número entero que deja borrar para escribir otro.
 *
 * Antes cada campo hacía `parseInt(texto) || defecto` en el onChange: al borrar
 * el 3 para escribir 12, el campo volvía a 3 en el acto y acababa en "312".
 * Aquí, mientras se escribe, el campo enseña lo escrito; un entero dentro del
 * rango se aplica en cuanto se deja de escribir (o al salir del campo), y lo
 * demás (vacío, 0, fuera de rango) no cambia nada. Al salir del campo vuelve a
 * enseñar el valor vigente.
 */
export default function CampoNumero({
  valor,
  min,
  max,
  onCambiar,
  onBlur,
  ...resto
}: CampoNumeroProps) {
  // Lo escrito mientras se edita; null: se enseña `valor` (que puede cambiar
  // desde fuera, p. ej. al volver atrás con el filtro en la URL).
  const [escrito, setEscrito] = useState<string | null>(null);
  /** El número escrito que aún no se ha aplicado, con su temporizador. */
  const pendiente = useRef<{ valor: number; temporizador: number } | null>(null);
  const cancelarPendiente = () => {
    if (pendiente.current !== null) window.clearTimeout(pendiente.current.temporizador);
    pendiente.current = null;
  };
  // Salir de la página no aplica nada a medias.
  useEffect(
    () => () => {
      if (pendiente.current !== null) window.clearTimeout(pendiente.current.temporizador);
    },
    []
  );

  return (
    <input
      {...resto}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      value={escrito ?? String(valor)}
      onChange={(e) => {
        const texto = e.target.value;
        setEscrito(texto);
        cancelarPendiente();
        if (!/^\d+$/.test(texto)) return;
        const n = parseInt(texto, 10);
        if (n < min || n > max || n === valor) return;
        pendiente.current = {
          valor: n,
          temporizador: window.setTimeout(() => {
            pendiente.current = null;
            onCambiar(n);
          }, ESPERA_MS),
        };
      }}
      onBlur={(e) => {
        // Lo que estaba esperando se aplica ya: el campo va a enseñar el
        // valor vigente, y tiene que ser el que se acaba de escribir.
        const n = pendiente.current?.valor;
        cancelarPendiente();
        if (n !== undefined) onCambiar(n);
        setEscrito(null);
        onBlur?.(e);
      }}
    />
  );
}
