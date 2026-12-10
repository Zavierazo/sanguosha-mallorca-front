/**
 * Ejecuta `accion` cuando el navegador ya ha pintado lo que React acaba de
 * escribir. Devuelve una función que la cancela si aún no ha corrido.
 *
 * Para qué: hay botones cuyo trabajo bloquea la página varios segundos (abrir
 * el modal de la ronda monta dos formularios de JsonForms; apuntarla o
 * cerrarla los desmonta y repinta Ranking entera). Si el clic pone "⏳ …" y en
 * el mismo clic hace el trabajo, el navegador no pinta nada hasta el final y
 * el aviso no se llega a ver: parece que el botón no funciona. Así, el clic
 * sólo pone el aviso; React lo escribe al acabar el evento, el navegador lo
 * pinta, y el trabajo va después.
 *
 * `requestAnimationFrame` corre justo ANTES de pintar el siguiente fotograma,
 * así que no basta: el `setTimeout` de dentro deja pasar ese pintado. No
 * acelera nada; sólo cambia el orden.
 */
export function despuesDePintar(accion: () => void): () => void {
  let temporizador: ReturnType<typeof setTimeout> | null = null;
  const fotograma = requestAnimationFrame(() => {
    temporizador = setTimeout(() => {
      temporizador = null;
      accion();
    }, 0);
  });
  return () => {
    cancelAnimationFrame(fotograma);
    if (temporizador !== null) clearTimeout(temporizador);
  };
}
