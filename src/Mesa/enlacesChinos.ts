export interface EnlaceChino {
  texto: "Moegirl" | "Moegirl UK" | "Biwiki";
  url: string;
}

/**
 * Valores de la columna `Server` del Excel con wiki en Biwiki. Los demás
 * (`GOH`, `Offline`, `Multiserver`, `小程序`...) sólo tienen Moegirl.
 */
const basesBiwikiPorServidor: Record<string, string> = {
  HL: "https://wiki.biligame.com/sgs/",
  Mobile: "https://wiki.biligame.com/msgs/",
  OL: "https://wiki.biligame.com/sgsol/",
  "欢乐杀": "https://wiki.biligame.com/hsgs/",
};

/**
 * Quita del nombre chino el prefijo de la columna `Prefijo_ZH` (`神姜维` con
 * `★|神` → `姜维`): Moegirl titula la página sin él. La celda trae
 * alternativas separadas por `|`; se quita una sola vez la primera que case al
 * principio. Si ninguna casa, o no quedaría nada, devuelve el nombre entero
 * (el enlace no desaparece nunca).
 */
export function nombreSinPrefijo(
  nombre: string,
  prefijos: string | null | undefined
): string {
  const completo = nombre.trim();
  const alternativas = (prefijos ?? "")
    .split("|")
    .map((prefijo) => prefijo.trim())
    .filter((prefijo) => prefijo !== "");
  const prefijo = alternativas.find((p) => completo.startsWith(p));
  if (!prefijo) return completo;
  return completo.slice(prefijo.length).trim() || completo;
}

export function crearEnlacesChinos(
  nombreDorso: string | null | undefined,
  servidor: string | null | undefined,
  prefijos?: string | null
): EnlaceChino[] {
  const nombre = nombreDorso?.trim();
  if (!nombre) return [];

  // Sólo Moegirl va sin prefijo; Biwiki lleva el nombre entero.
  const nombreMoegirl = encodeURIComponent(nombreSinPrefijo(nombre, prefijos));
  const nombreCodificado = encodeURIComponent(nombre);
  const enlaces: EnlaceChino[] = [
    {
      texto: "Moegirl",
      url: `https://zh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:${nombreMoegirl}`,
    },
    {
      texto: "Moegirl UK",
      url: `https://moegirl.uk/%E4%B8%89%E5%9B%BD%E6%9D%80:${nombreMoegirl}`,
    },
  ];
  const baseBiwiki = servidor ? basesBiwikiPorServidor[servidor.trim()] : undefined;
  if (baseBiwiki) {
    enlaces.push({
      texto: "Biwiki",
      url: `${baseBiwiki}${nombreCodificado}`,
    });
  }
  return enlaces;
}
