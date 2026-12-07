/// <reference types="vite/client" />
/**
 * La URL de la lista de personajes, ya convertida del Excel al compilar
 * (plugins/catalogoPersonajes.ts). La descarga src/data/catalogo.ts.
 */
declare module "virtual:catalogo-personajes" {
  const url: string;
  export default url;
}

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
