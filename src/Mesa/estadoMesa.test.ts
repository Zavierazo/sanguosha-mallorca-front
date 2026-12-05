import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  IMAGEN_DORSO_ROL,
  IMAGEN_ROL,
  asientosLibres,
  asientosParaPintar,
  controlesJugador,
  debeReleer,
  estadoAsiento,
  imagenRol,
  leerIdMesa,
  parsearMesa,
  parsearMiReparto,
  puedeElegirDeMano,
  type AsientoCompartido,
} from "./estadoMesa";
import { siguienteExcelIdFicha } from "./mesa";

const ID = "6f1c2c7e-1b2a-4c3d-9e8f-0123456789ab";
const CANAL = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

/** Una respuesta de leer_mesa como la devuelve la BD (snake_case, jsonb). */
function respuesta(asientos: Record<string, unknown>[], extra: Record<string, unknown> = {}) {
  return {
    id: ID,
    canal: CANAL,
    version: 3,
    nivel: 8,
    is_ranked: true,
    num_partida: 2,
    torneo_id: null,
    rey: 1,
    expira: "2026-12-15T00:00:00Z",
    fase: "eligiendo",
    asientos,
    ...extra,
  };
}

const asiento = (posicion: number, extra: Record<string, unknown> = {}) => ({
  posicion,
  jugador: `J${posicion}`,
  reclamado: false,
  listo: false,
  excel_id: null,
  oculto: false,
  dinastia: null,
  revelado: false,
  ...extra,
});

describe("parsearMesa", () => {
  it("traduce la respuesta y ordena por posición", () => {
    const m = parsearMesa(
      respuesta([4, 0, 2, 1, 3].map((p) => asiento(p, p === 1 ? { excel_id: 100 } : {})))
    );
    expect(m?.asientos.map((a) => a.posicion)).toEqual([0, 1, 2, 3, 4]);
    expect(m?.asientos[1].excelId).toBe(100);
    expect(m).toMatchObject({ nivel: 8, isRanked: true, numPartida: 2, torneoId: null, rey: 1 });
  });

  it("acepta el nivel como texto (numeric de Postgres)", () => {
    const m = parsearMesa(respuesta([0, 1, 2, 3, 4].map((p) => asiento(p)), { nivel: "6.5" }));
    expect(m?.nivel).toBe(6.5);
  });

  // Ante una respuesta rara no se pinta nada a medias: null = "no existe".
  it("rechaza null, menos de 5 asientos, un rey fuera de la mesa o una fase desconocida", () => {
    const cinco = [0, 1, 2, 3, 4].map((p) => asiento(p));
    expect(parsearMesa(null)).toBeNull();
    expect(parsearMesa(respuesta(cinco.slice(0, 4)))).toBeNull();
    expect(parsearMesa(respuesta(cinco, { rey: 5 }))).toBeNull();
    expect(parsearMesa(respuesta(cinco, { fase: "otra" }))).toBeNull();
    expect(parsearMesa(respuesta(cinco, { id: "no-uuid" }))).toBeNull();
  });

  it("ignora una dinastía que no es de las cinco", () => {
    const m = parsearMesa(respuesta([0, 1, 2, 3, 4].map((p) => asiento(p, { dinastia: "LE" }))));
    expect(m?.asientos.every((a) => a.dinastia === null)).toBe(true);
  });
});

describe("estadoAsiento y asientosParaPintar", () => {
  const base: AsientoCompartido = {
    posicion: 0, jugador: "A", reclamado: true, listo: false,
    excelId: null, oculto: false, dinastia: null, revelado: false,
  };

  it("oculto manda sobre todo (stealth), luego la carta, luego listo", () => {
    expect(estadoAsiento({ ...base, oculto: true, listo: true })).toBe("stealth");
    expect(estadoAsiento({ ...base, excelId: 5, listo: true })).toBe("carta");
    expect(estadoAsiento({ ...base, listo: true })).toBe("listo");
    expect(estadoAsiento(base)).toBe("pendiente");
  });

  it("pone al rey el primero", () => {
    const m = parsearMesa(respuesta([0, 1, 2, 3, 4].map((p) => asiento(p))))!;
    const pintar = asientosParaPintar(m);
    expect(pintar.map((a) => a.jugadorId)).toEqual(["J1", "J2", "J3", "J4", "J0"]);
    expect(pintar[0].esRey).toBe(true);
    expect(pintar[0].posicion).toBe(1);
  });

  // La ficha se navega con "Siguiente": un stealth no tiene excelId y no
  // debe ser destino (abrirlo enseñaría la carta oculta).
  it("Siguiente salta los stealth y los no revelados", () => {
    const m = parsearMesa(respuesta([
      asiento(0, { excel_id: 10 }),
      asiento(1, { oculto: true, listo: true }),
      asiento(2, { listo: true }),
      asiento(3, { excel_id: 30 }),
      asiento(4),
    ], { rey: 0, fase: "revelada" }))!;
    expect(siguienteExcelIdFicha(asientosParaPintar(m), 10)).toBe(30);
    expect(siguienteExcelIdFicha(asientosParaPintar(m), 30)).toBe(10);
  });

  it("asientosLibres deja fuera los reclamados", () => {
    const m = parsearMesa(respuesta([0, 1, 2, 3, 4].map((p) => asiento(p, { reclamado: p % 2 === 0 }))))!;
    expect(asientosLibres(m).map((a) => a.posicion)).toEqual([1, 3]);
  });
});

describe("debeReleer", () => {
  it("sólo con una versión más nueva, o si no se entiende el aviso", () => {
    expect(debeReleer(3, { version: 4 })).toBe(true);
    expect(debeReleer(3, { version: 3 })).toBe(false);
    expect(debeReleer(3, { version: 2 })).toBe(false);
    expect(debeReleer(3, {})).toBe(true);
    expect(debeReleer(null, { version: 1 })).toBe(true);
  });
});

describe("controlesJugador", () => {
  const a = (extra: Partial<AsientoCompartido> = {}): AsientoCompartido => ({
    posicion: 0, jugador: "A", reclamado: true, listo: true,
    excelId: null, oculto: false, dinastia: null, revelado: false, ...extra,
  });

  it("un LE pide dinastía; uno normal no", () => {
    expect(controlesJugador({ esLe: true }, a()).pedirDinastia).toBe(true);
    expect(controlesJugador({ esLe: false }, a()).pedirDinastia).toBe(false);
    expect(controlesJugador(null, a()).pedirDinastia).toBe(false);
  });

  it("un stealth avisa siempre, y sólo deja revelar cuando la mesa lo marca oculto", () => {
    const antes = controlesJugador({ esStealth: true, esLe: false }, a());
    expect(antes).toMatchObject({ avisoStealth: true, puedeRevelar: false });
    const despues = controlesJugador({ esStealth: true, esLe: false }, a({ oculto: true }));
    expect(despues).toMatchObject({ avisoStealth: true, puedeRevelar: true });
    const revelado = controlesJugador({ esStealth: true, esLe: false }, a({ revelado: true }));
    expect(revelado).toMatchObject({ avisoStealth: false, puedeRevelar: false });
  });
});

describe("leerIdMesa", () => {
  it("sólo acepta un uuid", () => {
    expect(leerIdMesa(`?m=${ID.toUpperCase()}`)).toBe(ID);
    expect(leerIdMesa("?m=123")).toBeNull();
    // Sin `m` (p. ej. un enlace del formato antiguo, ya retirado).
    expect(leerIdMesa("?jugadores=[]")).toBeNull();
  });
});

describe("mesa con reparto automático", () => {
  const cinco = [0, 1, 2, 3, 4].map((p) => asiento(p));

  // Una mesa de un servidor sin el script 29 no trae `modo`: tiene que seguir
  // siendo la compartida, o la web pediría rol y mano a quien no los tiene.
  it("parsearMesa lee el modo, con la compartida por defecto", () => {
    expect(parsearMesa(respuesta(cinco))?.modo).toBe("compartida");
    expect(parsearMesa(respuesta(cinco, { modo: "automatico" }))?.modo).toBe("automatico");
    expect(parsearMesa(respuesta(cinco, { modo: "otro" }))?.modo).toBe("compartida");
  });

  // Tras liberar el asiento, el número de cartas delataría el rol: con
  // rol_oculto no se devuelve ni rol ni mano aunque llegaran.
  it("parsearMiReparto oculta todo con rol_oculto y rechaza lo que no entiende", () => {
    expect(parsearMiReparto({ rol: "A", mano: [3, 4, 5, 6, 7], mano_rey: [], rol_oculto: false }))
      .toEqual({ rol: "A", mano: [3, 4, 5, 6, 7], manoRey: [], rolOculto: false });
    expect(parsearMiReparto({ rol: "V", mano: [1, 2, 3], rol_oculto: true }))
      .toEqual({ rol: null, mano: [], manoRey: [], rolOculto: true });
    expect(parsearMiReparto(null)).toBeNull();
    expect(parsearMiReparto({ rol: "X", mano: [1] })).toBeNull();
  });

  it("imagenRol: rol mientras se elige, dorso al revelar salvo mientras se mira", () => {
    expect(imagenRol("R", "eligiendo", false)).toBe(IMAGEN_ROL.R);
    expect(imagenRol("A", "revelada", false)).toBe(IMAGEN_DORSO_ROL);
    expect(imagenRol("A", "revelada", true)).toBe(IMAGEN_ROL.A);
    expect(imagenRol(null, "eligiendo", true)).toBe(IMAGEN_DORSO_ROL);
  });

  // Protege contra mover o renombrar una imagen de public/ sin tocar la
  // constante: el Worker sirve en modo SPA, así que una ruta mala no da 404 y
  // la Mesa enseña una imagen rota sin ningún error. Se compara con el listado
  // de la carpeta y no con existsSync porque Windows no distingue mayúsculas y
  // Cloudflare sí.
  it("las imágenes de rol existen en public/ con las mayúsculas exactas", () => {
    const publica = join(dirname(fileURLToPath(import.meta.url)), "../../public");
    for (const ruta of [...Object.values(IMAGEN_ROL), IMAGEN_DORSO_ROL]) {
      let carpeta = publica;
      for (const tramo of ruta.split("/")) {
        expect(readdirSync(carpeta), ruta).toContain(tramo);
        carpeta = join(carpeta, tramo);
      }
    }
  });

  // Un rey stealth ya ha elegido aunque la mesa no enseñe su carta (oculto):
  // sin mirar `oculto`, el resto se quedaría esperando para siempre.
  it("puedeElegirDeMano: primero el rey, también si su carta es stealth", () => {
    const sinRey = parsearMesa(respuesta(cinco))!;
    expect(puedeElegirDeMano(sinRey, 1)).toEqual({ puede: true, motivo: null });
    expect(puedeElegirDeMano(sinRey, 0)).toEqual({ puede: false, motivo: "esperaRey" });
    const reyStealth = parsearMesa(
      respuesta(cinco.map((a) => (a.posicion === 1 ? { ...a, oculto: true, listo: true } : a)))
    )!;
    expect(puedeElegirDeMano(reyStealth, 0)).toEqual({ puede: true, motivo: null });
    expect(puedeElegirDeMano(reyStealth, 1)).toEqual({ puede: false, motivo: "reyYaEligio" });
  });
});