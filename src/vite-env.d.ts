/// <reference types="vite/client" />
/**
 * La URL de la lista de personajes, ya convertida del Excel al compilar
 * (plugins/catalogoPersonajes.ts). La descarga src/data/catalogo.ts.
 */
declare module "virtual:catalogo-personajes" {
  const url: string;
  export default url;
}

/**
 * El catálogo de Kingdom Wars, convertido de public/KW_characters.xlsx al
 * compilar (plugins/catalogoKw.ts).
 */
declare module "virtual:catalogo-kw" {
  const personajes: import("./Kw/catalogoKw").PersonajeKw[];
  export default personajes;
}
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
