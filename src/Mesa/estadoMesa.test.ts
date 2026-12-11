import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  IMAGEN_CARTA_ROL,
  parsearFinalMesa,
  parsearMano,
  pedirRol,
  asientosLibres,
  asientosParaIdentificarse,
  asientosParaPintar,
  controlesJugador,
  debeReleer,
  empezarEscritura,
  estadoAsiento,
  indicePerspectivaDe,
  GUARDA_INICIAL,
  leerIdMesa,
  parsearMesa,
  puedeElegirMiPersonaje,
  esCorreccion,
  sincronizarIdentidad,
  terminarEscritura,
  type AsientoCompartido,
} from "./estadoMesa";
import { siguienteExcelIdFicha } from "./mesa";
import { opcionesDinastia } from "./dinastias";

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

  // Script 33. Un valor con un tipo raro cuenta como ausente: nadie muerto,
  // sin rol y espías desconocidos.
  it("muerto, rol_puesto y espias, presentes, ausentes o con un tipo raro", () => {
    const m = parsearMesa(
      respuesta(
        [0, 1, 2, 3, 4].map((p) =>
          asiento(p, p === 2 ? { muerto: true, rol_puesto: true } : p === 3 ? { muerto: "sí", rol_puesto: 1 } : {})
        ),
        { espias: 2 }
      )
    )!;
    expect(m.espias).toBe(2);
    expect(m.asientos.map((a) => a.muerto)).toEqual([false, false, true, false, false]);
    expect(m.asientos.map((a) => a.rolPuesto)).toEqual([false, false, true, false, false]);
    const raro = parsearMesa(respuesta([0, 1, 2, 3, 4].map((p) => asiento(p)), { espias: "2" }))!;
    expect(raro.espias).toBeNull();
    expect(asientosParaPintar(m).map((a) => a.muerto)).toEqual([false, true, false, false, false]);
  });

  // El mazo es opcional (mesas de antes del script 35, o "Todos"): un valor
  // raro no puede dejar la mesa sin pintar, se toma por "Todos".
  it("impreso: el mazo recortado, y null si falta o no es texto", () => {
    const cinco = [0, 1, 2, 3, 4].map((p) => asiento(p));
    expect(parsearMesa(respuesta(cinco, { impreso: " Arcan " }))?.impreso).toBe("Arcan");
    expect(parsearMesa(respuesta(cinco))?.impreso).toBeNull();
    expect(parsearMesa(respuesta(cinco, { impreso: 7 }))?.impreso).toBeNull();
    expect(parsearMesa(respuesta(cinco, { impreso: "  " }))?.impreso).toBeNull();
  });

  // Script 36. Un valor raro no puede dejar la mesa sin pintar: 45 s y parado.
  it("temporizador: duración, cuenta, marca y hora del servidor", () => {
    const cinco = [0, 1, 2, 3, 4].map((p) => asiento(p));
    const marca = "0A1B2C3D-4E5F-4A6B-8C7D-9E0F1A2B3C4D";
    const m = parsearMesa(
      respuesta(cinco, {
        temporizador: 30,
        temporizador_fin_ms: 1_800_000_045_000,
        temporizador_restante_ms: null,
        temporizador_marca: marca,
        ahora_ms: 1_800_000_000_000,
      })
    )!;
    expect(m.temporizador).toEqual({
      duracionS: 30,
      finMs: 1_800_000_045_000,
      restanteMs: null,
      marca: marca.toLowerCase(),
    });
    expect(m.ahoraMs).toBe(1_800_000_000_000);

    // Sin el script 36: 45 s, parado, sin hora del servidor.
    const vieja = parsearMesa(respuesta(cinco))!;
    expect(vieja.temporizador).toEqual({ duracionS: 45, finMs: null, restanteMs: null, marca: null });
    expect(vieja.ahoraMs).toBeNull();

    // Fuera de 10..60 (o no entero), 45; corriendo y en pausa a la vez, parado.
    for (const temporizador of [9, 61, 30.5, "30"]) {
      expect(parsearMesa(respuesta(cinco, { temporizador }))!.temporizador.duracionS).toBe(45);
    }
    const incoherente = parsearMesa(
      respuesta(cinco, { temporizador_fin_ms: 1_800_000_045_000, temporizador_restante_ms: 5000 })
    )!;
    expect(incoherente.temporizador).toMatchObject({ finMs: null, restanteMs: null });
    expect(
      parsearMesa(respuesta(cinco, { temporizador_restante_ms: 12_000, temporizador_marca: "x" }))!
        .temporizador
    ).toEqual({ duracionS: 45, finMs: null, restanteMs: 12_000, marca: null });
  });

  // Las siete del CHECK de la BD (script 37): las cinco, y LE y DE de un
  // híbrido "LE&DE". Lo demás se ignora.
  it("acepta LE y DE e ignora una dinastía que no se elige", () => {
    const con = (d: string) =>
      parsearMesa(respuesta([0, 1, 2, 3, 4].map((p) => asiento(p, { dinastia: d }))));
    expect(con("LE")?.asientos.every((a) => a.dinastia === "LE")).toBe(true);
    expect(con("DE")?.asientos.every((a) => a.dinastia === "DE")).toBe(true);
    for (const d of ["WEST", "QUN&SHU", "qun"]) {
      expect(con(d)?.asientos.every((a) => a.dinastia === null)).toBe(true);
    }
  });
});

describe("estadoAsiento y asientosParaPintar", () => {
  const base: AsientoCompartido = {
    posicion: 0, jugador: "A", reclamado: true, listo: false,
    excelId: null, oculto: false, dinastia: null, revelado: false,
    muerto: false, rolPuesto: false,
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
  });

  // La mesa se orienta hacia el asiento de este móvil: indicePerspectivaDe
  // traduce la posición de la BD al orden de asientosParaPintar. Si uno de
  // los dos cambia de orden sin el otro, la mesa miraría desde otro jugador.
  it("indicePerspectivaDe señala en asientosParaPintar el asiento de esa posición", () => {
    const m = parsearMesa(respuesta([0, 1, 2, 3, 4].map((p) => asiento(p)), { rey: 2 }))!;
    const pintar = asientosParaPintar(m);
    for (const a of m.asientos) {
      const indice = indicePerspectivaDe(m, a.posicion);
      expect(indice).not.toBeNull();
      expect(pintar[indice!].jugadorId).toBe(a.jugador);
    }
    expect(indicePerspectivaDe(m, null)).toBeNull();
    expect(indicePerspectivaDe(m, 7)).toBeNull();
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

  // Si la lista de "¿Quién eres?" vuelve a dejar fuera a los ocupados, los
  // botones se corren cuando otro entra y la gente toca el nombre de otro.
  it("asientosParaIdentificarse conserva todos los asientos y marca libres los de asientosLibres", () => {
    const m = parsearMesa(respuesta([0, 1, 2, 3, 4].map((p) => asiento(p, { reclamado: p % 2 === 0 }))))!;
    const lista = asientosParaIdentificarse(m);
    expect(lista.map((x) => x.asiento.posicion)).toEqual([0, 1, 2, 3, 4]);
    expect(lista.filter((x) => x.libre).map((x) => x.asiento)).toEqual(asientosLibres(m));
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
    excelId: null, oculto: false, dinastia: null, revelado: false,
    muerto: false, rolPuesto: false, ...extra,
  });

  it("un LE pide dinastía; uno normal no", () => {
    expect(controlesJugador({ esLe: true }, a(), "eligiendo").pedirDinastia).toBe(true);
    expect(controlesJugador({ esLe: false }, a(), "eligiendo").pedirDinastia).toBe(false);
    expect(controlesJugador(null, a(), "eligiendo").pedirDinastia).toBe(false);
  });

  // Decisión del cliente: tras la revelación la dinastía de un LE ya no se
  // cambia. Se sigue enseñando (bloqueada, con la de la mesa), y antes de la
  // revelación se puede cambiar: la mesa no se revela sin ella.
  it("la dinastía se bloquea con la mesa revelada, y sólo entonces", () => {
    const le = { esLe: true };
    expect(controlesJugador(le, a({ dinastia: "WEI" }), "eligiendo")).toMatchObject({
      pedirDinastia: true,
      dinastiaBloqueada: false,
    });
    expect(
      controlesJugador(le, a({ dinastia: "WEI", excelId: 7, revelado: true }), "revelada")
    ).toMatchObject({ pedirDinastia: true, dinastiaBloqueada: true });
  });

  // Decisión del cliente: un híbrido, en cambio, cambia a su otra dinastía
  // tras la revelación ("Cambiar a dinastía X"), y sólo entonces (antes se
  // elige con los botones de siempre). Las opciones salen de opcionesDinastia.
  it("un híbrido revelado cambia a la otra; un LE o un híbrido con una sola, no", () => {
    const hibrido = { esLe: true };
    const qunShu = { opciones: opcionesDinastia("QUN&SHU", 11), actual: "QUN" as const };
    const revelado = a({ dinastia: "QUN", excelId: 7, revelado: true });
    expect(controlesJugador(hibrido, revelado, "revelada", qunShu)).toMatchObject({
      dinastiaBloqueada: true,
      cambiarA: "SHU",
    });
    expect(
      controlesJugador(hibrido, revelado, "revelada", { ...qunShu, actual: "SHU" }).cambiarA
    ).toBe("QUN");
    expect(controlesJugador(hibrido, a(), "eligiendo", qunShu).cambiarA).toBeNull();
    const le = { opciones: opcionesDinastia("LE", 11), actual: "QUN" as const };
    expect(controlesJugador(hibrido, revelado, "revelada", le).cambiarA).toBeNull();
    const jinWei8 = { opciones: opcionesDinastia("JIN&WEI", 8), actual: "WEI" as const };
    expect(controlesJugador(hibrido, revelado, "revelada", jinWei8).cambiarA).toBeNull();
    expect(controlesJugador({ esLe: false }, revelado, "revelada", qunShu).cambiarA).toBeNull();
  });

  it("un stealth avisa siempre, y sólo deja revelar cuando la mesa lo marca oculto", () => {
    const antes = controlesJugador({ esStealth: true, esLe: false }, a(), "eligiendo");
    expect(antes).toMatchObject({ avisoStealth: true, puedeRevelar: false });
    const despues = controlesJugador(
      { esStealth: true, esLe: false },
      a({ oculto: true }),
      "revelada"
    );
    expect(despues).toMatchObject({ avisoStealth: true, puedeRevelar: true });
    const revelado = controlesJugador(
      { esStealth: true, esLe: false },
      a({ revelado: true }),
      "revelada"
    );
    expect(revelado).toMatchObject({ avisoStealth: false, puedeRevelar: false });
  });

  // Un rey stealth que se revela antes de la revelación general: la mesa
  // enmascarada sigue mandando `revelado: false` (sólo es true en la fase
  // revelada), pero ya enseña su carta. Si la mesa la enseña, nadie ve
  // "Stealth" y el aviso sobra.
  it("con la carta ya visible en la mesa no avisa ni deja revelar", () => {
    const reyRevelado = controlesJugador(
      { esStealth: true, esLe: false },
      a({ excelId: 7, oculto: false, revelado: false }),
      "eligiendo"
    );
    expect(reyRevelado).toMatchObject({ avisoStealth: false, puedeRevelar: false });
  });

  // Gestionar ya no revela a otros: "Revelar mi personaje" es la única vía.
  // Tras "No soy X" o en otro navegador el móvil no recuerda la carta (la BD
  // no la devuelve hasta revelarla); si el botón dependiera de ella, ese
  // stealth no se podría revelar nunca.
  it("deja revelar con el asiento oculto aunque el móvil no recuerde la carta", () => {
    expect(controlesJugador(null, a({ oculto: true }), "revelada")).toMatchObject({
      avisoStealth: true,
      puedeRevelar: true,
    });
    expect(controlesJugador(null, a(), "eligiendo")).toMatchObject({
      avisoStealth: false,
      puedeRevelar: false,
    });
  });
});

describe("leerIdMesa", () => {
  it("sólo acepta un uuid", () => {
    expect(leerIdMesa(`?m=${ID.toUpperCase()}`)).toBe(ID);
    expect(leerIdMesa("?m=123")).toBeNull();
    // Sin `m`.
    expect(leerIdMesa("?ficha=12")).toBeNull();
  });
});

describe("modo de la mesa y mano", () => {
  const cinco = [0, 1, 2, 3, 4].map((p) => asiento(p));

  // Un modo ausente o desconocido es la compartida: la web no esperará una
  // mano que no existe.
  it("parsearMesa lee el modo, con la compartida por defecto", () => {
    expect(parsearMesa(respuesta(cinco))?.modo).toBe("compartida");
    expect(parsearMesa(respuesta(cinco, { modo: "automatico" }))?.modo).toBe("automatico");
    expect(parsearMesa(respuesta(cinco, { modo: "otro" }))?.modo).toBe("compartida");
  });

  // leer_mano devuelve null mientras no hay mano (falta el rol): el panel lo
  // pinta como "Cargando", no como una mano vacía ("no te ha tocado nada").
  it("parsearMano: null sin mano; descarta lo que no es una carta", () => {
    expect(parsearMano({ mano: [3, 4, "x", -1, 5], mano_rey: [] })).toEqual({
      mano: [3, 4, 5],
      manoRey: [],
    });
    expect(parsearMano({ mano: [6, 7, 8], mano_rey: [1, 2, 3, 4, 5] })?.manoRey).toEqual([
      1, 2, 3, 4, 5,
    ]);
    expect(parsearMano(null)).toBeNull();
    expect(parsearMano({ mano_rey: [1] })).toBeNull();
  });

  // Protege contra mover o renombrar una imagen de public/ sin tocar la
  // constante: el Worker sirve en modo SPA, así que una ruta mala no da 404 y
  // la Mesa enseña una imagen rota sin ningún error. Se compara con el listado
  // de la carpeta y no con existsSync porque Windows no distingue mayúsculas y
  // Cloudflare sí.
  it("las cartas de rol existen en public/ con las mayúsculas exactas", () => {
    const publica = join(dirname(fileURLToPath(import.meta.url)), "../../public");
    for (const ruta of IMAGEN_CARTA_ROL.map((c) => c.imagen)) {
      let carpeta = publica;
      for (const tramo of ruta.split("/")) {
        expect(readdirSync(carpeta), ruta).toContain(tramo);
        carpeta = join(carpeta, tramo);
      }
    }
  });
});

/*
 * Las reglas de "Tu personaje" y su acoplamiento con la BD (script 34):
 * elegir_mi_personaje rechaza al rey que ya eligió y a todos tras la
 * revelación. En la automática el panel bloquea esos casos; en la compartida
 * los deja pasar como corrección (esCorreccion), por elegir_personaje. Si
 * divergen, el panel deja tocar un botón que la BD rechaza, bloquea a quien sí
 * podría elegir, o salta las reglas de la BD en una elección normal.
 */
describe("puedeElegirMiPersonaje y esCorreccion", () => {
  // Rey en la posición 1. El 0 y el 2 tienen rol; el 3 no.
  const conRoles = (extra: (p: number) => Record<string, unknown> = () => ({})) =>
    [0, 1, 2, 3, 4].map((p) =>
      asiento(p, { reclamado: true, rol_puesto: p !== 3, ...extra(p) })
    );
  const reyEligio = (p: number) => (p === 1 ? { excel_id: 7, listo: true } : {});
  const reyStealth = (p: number) => (p === 1 ? { oculto: true, listo: true } : {});
  const automatica = { modo: "automatico" };

  it("en las dos, el rey primero; el resto espera al rey y no elige sin rol", () => {
    for (const extra of [{}, automatica]) {
      const m = parsearMesa(respuesta(conRoles(), extra))!;
      expect(puedeElegirMiPersonaje(m, 1)).toBeNull();
      expect(puedeElegirMiPersonaje(m, 0)).toBe("esperaRey");
      expect(esCorreccion(m, 1)).toBe(false);
      const conRey = parsearMesa(respuesta(conRoles(reyEligio), extra))!;
      expect(puedeElegirMiPersonaje(conRey, 0)).toBeNull();
      expect(esCorreccion(conRey, 0)).toBe(false);
      expect(puedeElegirMiPersonaje(conRey, 3)).toBe("sinRol");
      const revelada = parsearMesa(respuesta(conRoles(reyEligio), { ...extra, fase: "revelada" }))!;
      expect(puedeElegirMiPersonaje(revelada, 3)).toBe("sinRol");
      expect(esCorreccion(revelada, 3)).toBe(false);
    }
  });

  it("automática: el rey una sola vez y nadie tras la revelación", () => {
    const m = parsearMesa(respuesta(conRoles(reyEligio), automatica))!;
    expect(puedeElegirMiPersonaje(m, 1)).toBe("reyYaEligio");
    expect(esCorreccion(m, 1)).toBe(false);
    const revelada = parsearMesa(respuesta(conRoles(reyEligio), { ...automatica, fase: "revelada" }))!;
    expect(puedeElegirMiPersonaje(revelada, 0)).toBe("revelada");
    expect(puedeElegirMiPersonaje(revelada, 1)).toBe("reyYaEligio");
    expect(esCorreccion(revelada, 0)).toBe(false);
  });

  it("compartida: el rey corrige tras elegir y todos tras la revelación, como corrección", () => {
    const m = parsearMesa(respuesta(conRoles(reyEligio)))!;
    expect(puedeElegirMiPersonaje(m, 1)).toBeNull();
    expect(esCorreccion(m, 1)).toBe(true);
    const revelada = parsearMesa(respuesta(conRoles(reyEligio), { fase: "revelada" }))!;
    for (const p of [0, 1, 2]) {
      expect(puedeElegirMiPersonaje(revelada, p)).toBeNull();
      expect(esCorreccion(revelada, p)).toBe(true);
    }
  });

  // Un rey stealth ya ha elegido aunque la mesa no enseñe su carta (oculto):
  // sin mirar `oculto`, el resto se quedaría esperando para siempre, y su
  // cambio iría a elegir_mi_personaje, que lo rechaza.
  it("un rey stealth cuenta como elegido", () => {
    const m = parsearMesa(respuesta(conRoles(reyStealth)))!;
    expect(puedeElegirMiPersonaje(m, 0)).toBeNull();
    expect(esCorreccion(m, 1)).toBe(true);
    const auto = parsearMesa(respuesta(conRoles(reyStealth), automatica))!;
    expect(puedeElegirMiPersonaje(auto, 1)).toBe("reyYaEligio");
  });

  // Entre que la BD acepta el rol y llega la mesa releída, mi asiento aún no
  // tiene `rolPuesto`. El panel pasa `rolRecienPuesto` en ese hueco: sin él
  // salía un momento "Primero pon tu rol." justo después de ponerlo.
  it("con el rol recién puesto ya no pide rol, y las demás reglas siguen", () => {
    const m = parsearMesa(respuesta(conRoles()))!;
    expect(puedeElegirMiPersonaje(m, 3, true)).toBe("esperaRey");
    const conRey = parsearMesa(respuesta(conRoles(reyEligio)))!;
    expect(puedeElegirMiPersonaje(conRey, 3, true)).toBeNull();
    expect(puedeElegirMiPersonaje(conRey, 3, false)).toBe("sinRol");
  });
});
/*
 * Lo que se protege: el acoplamiento entre la versión que devuelve cada
 * escritura de la BD (`mesa_cambiada`, script 27) y el efecto del panel que
 * compara mi identidad con la mesa leída. Caso real: dos jugadores pulsan su
 * nombre a la vez y la lectura del cambio del otro (V+1, con mi asiento aún
 * libre) llega antes que mi respuesta (V+2). Si esa lectura contara, me
 * borraría la identidad recién creada y el asiento quedaría reclamado sin que
 * nadie lo tuviera: sólo se recuperaría liberándolo desde Gestionar.
 */
describe("sincronizarIdentidad: escrituras propias en vuelo", () => {
  const V = 5;
  const mio = { posicion: 2, excelId: null, dinastia: null };
  const miAsientoCon = (extra: Record<string, unknown>) =>
    parsearMesa(respuesta([0, 1, 2, 3, 4].map((p) => asiento(p, p === 2 ? extra : {}))))!
      .asientos[2];
  const libre = miAsientoCon({ reclamado: false });
  const reclamado = miAsientoCon({ reclamado: true });

  it("una mesa de antes de mi escritura no cuenta, ni en vuelo ni al volver", () => {
    const enVuelo = empezarEscritura(GUARDA_INICIAL);
    expect(sincronizarIdentidad(mio, libre, V + 1, enVuelo)).toEqual({ tipo: "nada" });
    const vuelta = terminarEscritura(enVuelo, V + 2);
    expect(sincronizarIdentidad(mio, libre, V + 1, vuelta)).toEqual({ tipo: "nada" });
    expect(sincronizarIdentidad(mio, reclamado, V + 2, vuelta)).toEqual({ tipo: "nada" });
    // Lo que pase después sí: que me liberen desde Gestionar.
    expect(sincronizarIdentidad(mio, libre, V + 3, vuelta)).toEqual({ tipo: "olvidar" });
  });

  it("con dos escrituras a la vez espera a las dos, aunque una falle", () => {
    const una = terminarEscritura(empezarEscritura(empezarEscritura(GUARDA_INICIAL)), null);
    expect(sincronizarIdentidad(mio, libre, V + 9, una)).toEqual({ tipo: "nada" });
    const ninguna = terminarEscritura(una, V + 1);
    expect(sincronizarIdentidad(mio, libre, V + 9, ninguna)).toEqual({ tipo: "olvidar" });
  });

  it("adopta la carta que otro me puso sólo cuando la mesa la enseña", () => {
    const g = terminarEscritura(empezarEscritura(GUARDA_INICIAL), V);
    const conCarta = { ...mio, excelId: 7 };
    expect(
      sincronizarIdentidad(conCarta, miAsientoCon({ reclamado: true, excel_id: 9 }), V + 1, g)
    ).toEqual({ tipo: "adoptar", excelId: 9, dinastia: null });
    // Antes de la revelación la mesa no enseña la carta: no hay nada que adoptar.
    expect(
      sincronizarIdentidad(conCarta, miAsientoCon({ reclamado: true, listo: true }), V + 1, g)
    ).toEqual({ tipo: "nada" });
  });
});

describe("pedirRol", () => {
  // Rey en la posición 1; el asiento 0 reclamado sin rol, el 2 con rol.
  const m = parsearMesa(
    respuesta([
      asiento(0, { reclamado: true }),
      asiento(1, { reclamado: true }),
      asiento(2, { reclamado: true, rol_puesto: true }),
      asiento(3),
      asiento(4, { reclamado: true }),
    ])
  )!;

  it("sólo a quien no es el rey, tiene el asiento y aún no tiene rol", () => {
    expect(pedirRol(m, { posicion: 0 })).toBe(true);
    expect(pedirRol(m, { posicion: 1 })).toBe(false); // el rey
    expect(pedirRol(m, { posicion: 2 })).toBe(false); // ya tiene rol
    expect(pedirRol(m, { posicion: 3 })).toBe(false); // asiento sin reclamar
    expect(pedirRol(m, null)).toBe(false);
  });

  // Desde el script 34 la automática también pide el rol: es lo que decide la
  // mano. Antes la BD lo sorteaba y aquí se devolvía false.
  it("igual en la mesa automática", () => {
    const auto = { ...m, modo: "automatico" as const };
    expect(pedirRol(auto, { posicion: 0 })).toBe(true);
    expect(pedirRol(auto, { posicion: 4 })).toBe(true);
    expect(pedirRol(auto, { posicion: 1 })).toBe(false);
  });
});

describe("parsearFinalMesa", () => {
  it("traduce la respuesta de leer_final_mesa", () => {
    expect(
      parsearFinalMesa({ terminada: true, roles: [{ posicion: 0, rol: "R" }, { posicion: 3, rol: "A" }] })
    ).toEqual({ terminada: true, roles: [{ posicion: 0, rol: "R" }, { posicion: 3, rol: "A" }] });
  });

  // Sin terminar no se usa ningún rol, aunque llegue alguno.
  it("sin terminar, sin roles; y null ante una respuesta rara", () => {
    expect(parsearFinalMesa({ terminada: false, roles: [{ posicion: 0, rol: "R" }] })).toEqual({
      terminada: false,
      roles: [],
    });
    expect(parsearFinalMesa(null)).toBeNull();
    expect(parsearFinalMesa({ terminada: true, roles: [{ posicion: 0, rol: "X" }] })).toBeNull();
    expect(parsearFinalMesa({ roles: [] })).toBeNull();
  });
});