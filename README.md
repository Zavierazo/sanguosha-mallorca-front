# Sanguosha Mallorca: web

La web del grupo de Sanguosha de Mallorca, publicada en
<https://mallorca.sanguosha.es>:

- **Ranking** (`/ranking`): apuntar las rondas de una sesión, guardarlas en la
  base de datos (organizadores) o compartirlas como Raw Data.
- **Mesa** (`/mesa?m=…`): la mesa compartida de cada ronda, donde cada jugador
  elige su personaje desde el móvil, y las fichas de personaje.
- **Estadísticas** (`/estadisticas`, `/torneos` y las páginas de
  `/estadisticas/…`).

React 19, Vite, MUI 7, Tailwind 4 y TypeScript. Los datos están en Supabase;
el catálogo de personajes es el Excel `public/characters.xlsm` (ver abajo).

## El catálogo de personajes

El catálogo se edita en `public/characters.xlsm` (hoja "Personajes"). El
navegador no lee el Excel: al compilar, `plugins/catalogoPersonajes.ts` lo
convierte en una lista JSON (`build/assets/personajes-<hash>.json`, con el
formato de las fichas) y la web descarga esa lista. No hay que hacer nada a
mano:

- **Al publicar**, la conversión va dentro de la compilación. Si el Excel
  tiene un error (un `excelID` vacío o repetido, un nivel que no existe, una
  columna obligatoria renombrada), la compilación falla con el error y la fila,
  y sigue publicada la versión anterior.
- **Con `npm start`**, la lista se rehace al guardar el Excel y la página se
  recarga. Si el Excel no se puede leer (roto, o abierto en Excel), se sigue
  con la última lista buena y lo dice la consola.

Añadir cartas o columnas que la web no usa, o cambiar textos, no rompe nada:
los tests comprueban reglas, no el contenido.

El Excel se sigue publicando en `/characters.xlsm` a propósito, aunque la web
ya no lo lea: hay quien lo descarga, y los scripts del repositorio `BD` lo
leen de `public/`. No lo muevas ni lo quites.

## Arrancar en local

Hace falta Node 24 (el mismo que el CI).

```sh
npm ci
npm start
```

Se abre en <http://localhost:5174>. El `.env` del repo ya trae la URL de
Supabase y la clave publicable; las dos son públicas por diseño (van en el
código que descarga el navegador). Para otro proyecto, copia `.env.example` a
`.env` y rellénalo. **No pongas ningún secreto en ninguna variable `VITE_`:**
acaba en el navegador.

## Scripts

| Script | Qué hace |
|---|---|
| `npm start` | servidor de desarrollo de Vite (puerto 5174) |
| `npm run build` | compila a `build/` |
| `npm run preview` | sirve `build/` para probarlo |
| `npm test` | los tests (Vitest), una pasada |
| `npm run test:watch` | los tests en modo vigilancia |
| `npm run lint` | ESLint |
| `npm run typecheck` | comprueba los tipos (`vite build` no lo hace) |
| `npm run build:cloudflare` | tipos, tests y compilación: lo que corre Cloudflare antes de publicar |
| `npm run wrangler:dev` | sirve `build/` con Wrangler, con las cabeceras de `_headers` |
| `npm run wrangler:deploy` | `build:cloudflare` y publica desde este PC |

El CI de GitHub (`.github/workflows/build.yml`) pasa lint, tipos, tests y
compilación en cada push y pull request a `main`. No publica.

## Publicar

La web es un Worker de Cloudflare con recursos estáticos
(`wrangler.jsonc`: sirve `build/`, y cualquier ruta desconocida devuelve
`index.html`). Se publica con **Workers Builds** al hacer push a `main`:

- Comando de compilación: `npm run build:cloudflare`. Si fallan los tipos o un
  test, no se publica.
- Comando de despliegue: `npx wrangler deploy`.

Workers Builds no lee el `build.command` de `wrangler.jsonc`: los dos comandos
se configuran en el panel de Cloudflare (Workers & Pages >
sanguosha-mallorca-front > Settings > Build).

`public/_headers` fija la caché: los ficheros de `/assets/` (también la lista
de personajes) llevan un hash en el nombre y se guardan un año; el resto
(`index.html`, `characters.xlsm`, los PDF) se revalida en cada visita, para que
una publicación se vea al recargar. No pongas una caché larga a ficheros sin
hash.

## Base de datos

El esquema, las funciones y las migraciones viven en otro repositorio (`BD`).
Tras un cambio de esquema hay que regenerar `src/supabase/database.types.ts`.
