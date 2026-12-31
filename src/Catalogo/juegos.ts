/**
 * Catálogo de juegos de Sanguosha (página /juegos).
 *
 * Para añadir un juego:
 *   1. La imagen va en public/img/juegos/<id>.webp (nombre con las mismas
 *      mayúsculas: Cloudflare las distingue y una ruta rota da la web con 200).
 *   2. Una entrada en JUEGOS con `id` en formato de enlace (`sgs-ol-edicion`):
 *      es lo que va en /juegos?juego=<id> y no debe cambiar una vez publicado.
 *      El nombre chino no va entre paréntesis en `nombre`, sino en `nombreChino`.
 *   3. `npm test`: juegos.test.ts comprueba la imagen, los servidores (contra
 *      la columna `Server` de characters.xlsm), los niveles y los enlaces.
 */

export const TIPOS_JUEGO = ["oficial", "semioficial"] as const;
export type TipoJuego = (typeof TIPOS_JUEGO)[number];
export const NOMBRE_TIPO_JUEGO: Record<TipoJuego, string> = {
  oficial: "Oficial",
  semioficial: "Semioficial",
};

export const UIS_JUEGO = ["Nueva", "Clásica", "Móvil", "Chibi", "Otras"] as const;
export type UiJuego = (typeof UIS_JUEGO)[number];

/** Niveles de `desde` a `hasta`, ambos incluidos. */
export interface TramoNiveles {
  desde: number;
  hasta: number;
}

export interface Juego {
  /** Identidad y parte del enlace: `[a-z0-9]` separados por guiones. */
  id: string;
  /** En español o inglés, sin caracteres chinos (ésos van en `nombreChino`). */
  nombre: string;
  /**
   * El nombre chino, sin paréntesis alrededor ("珍藏封印"). Sólo sale en la
   * ficha, en su propia línea debajo del nombre.
   */
  nombreChino?: string;
  tipo: TipoJuego;
  /** Número de personajes del juego. */
  personajes: number;
  ui: UiJuego;
  /** En euros. 0 = gratis; null = sin confirmar. */
  precio: number | null;
  /** Nombre del fichero dentro de public/img/juegos/. */
  imagen: string;
  /** Con los mismos nombres que la columna `Server` del Excel. */
  servidores?: readonly string[];
  /** Código del producto (p. ej. "E0051"), sin espacios. */
  codigo?: string;
  /** Año de salida. */
  anyo?: number;
  /**
   * Tramos de niveles, con valores de NIVELES_PARTIDA, en orden y sin
   * solaparse: "1–6 y 10" es [{desde: 1, hasta: 6}, {desde: 10, hasta: 10}].
   * Un tramo que cruza el 6.5 lo incluye: si el juego no trae el 6.5, se
   * parte ("1–6 y 7–8" es [{1, 6}, {7, 8}], no [{1, 8}]).
   */
  niveles?: readonly TramoNiveles[];
  /** Texto libre; los saltos de línea se respetan y los https:// son enlaces. */
  notas?: string;
  /** URL del vídeo de unboxing. */
  unboxing?: string;
  /** URL de compra. */
  compra?: string;
  /**
   * Los jugadores que tienen el juego, escritos como en la BD
   * (`jugadores.nombre`). Si no lo tiene nadie, sin el campo (no lista vacía).
   */
  propietarios?: readonly string[];
  /** Ya hay una versión mejor. Sólo `true`: un juego vigente no lleva el campo. */
  superado?: true;
}

export const JUEGOS: readonly Juego[] = [
  {
    id: "edicion-guan-yu",
    nombre: "Edición de Guan Yu",
    tipo: "semioficial",
    personajes: 290,
    ui: "Clásica",
    precio: 8,
    imagen: "edicion-guan-yu.webp",
    niveles: [{ desde: 1, hasta: 6 }],
    notas: [
      "Con 290 personajes, era el juego semioficial que tenía más personajes antes de que sacaran la serie K; pero es destacable porque vale solo 8 €, muy rentable en mi opinión.",
      "Es la última edición de «nombre de personaje» que ha salido. Solo menciono esta porque es la más completa: la anterior, la Edición de Zhao Yun, tiene 284, y sigue descontando hacia atrás.",
      "Si hay que ponerle alguna pega, es que usa la UI vieja (aunque hay mucha gente que la prefiere a la nueva).",
      "Además de los niveles 1–6, trae unos 100 personajes de niveles superiores.",
      "",
      "Personajes de la caja: 标准版 27 · 界限突破 26 · 风火林山阴雷 48 · 神 12 · 一将成名 (2011–2017) 62 · 星火燎原 48 · 活动专属 8 · 手机专属 11 · SP 42 · 新武将 6.",
    ].join("\n"),
    compra: "https://es.aliexpress.com/item/1005005394213056.html",
    superado: true,
  },
  {
    id: "serie-k",
    nombre: "Serie K",
    tipo: "semioficial",
    personajes: 450,
    ui: "Clásica",
    precio: 200,
    imagen: "serie-k.webp",
    anyo: 2022,
    notas: [
      "Es la última edición semioficial de las 11 que han salido con letra.",
      "Es el juego que combina más personajes del Yokaverse hasta la fecha, pero su precio es desorbitado.",
      "El otro inconveniente, en mi opinión, es que usa la UI vieja.",
    ].join("\n"),
    unboxing: "https://www.bilibili.com/video/BV1ob4y1x7Nz/",
    compra: "https://detail.tmall.com/item.htm?id=666584947974&skuId=4974744311177",
    superado: true,
  },
  {
    id: "edicion-premium-2023",
    nombre: "Edición Premium de 2023",
    nombreChino: "三国杀尊享版2023",
    tipo: "semioficial",
    personajes: 305,
    ui: "Nueva",
    precio: 10,
    imagen: "edicion-premium-2023.webp",
    codigo: "E0051",
    anyo: 2023,
    niveles: [{ desde: 7, hasta: 15 }],
    notas: [
      "El primer juego semioficial que usa la nueva UI (la anterior oficial fue la Edición de Coleccionista de 2020).",
      "Trae un montonazo de skins y tokens para poder jugar algunos personajes offline de manera más cómoda.",
      "Inconveniente: muchos de los personajes vienen solo con una skin alternativa y no viene la original.",
    ].join("\n"),
    unboxing: "https://www.bilibili.com/video/BV1qz4y1v72X/",
    compra: "https://www.taobao.com/list/item/720014590707.htm",
    propietarios: ["Miquel"],
    superado: true,
  },
  {
    id: "edicion-15-aniversario",
    nombre: "Edición de Conmemoración del 15 Aniversario",
    nombreChino: "三国杀飞鸿印雪",
    tipo: "oficial",
    personajes: 208,
    ui: "Clásica",
    precio: 50,
    imagen: "edicion-15-aniversario.webp",
    anyo: 2023,
    notas: [
      "Hasta la fecha es la versión oficial del juego con más personajes.",
      "Viene también con 52 cartas de tokens especiales para poder jugar offline ciertos personajes.",
      "Por primera vez (excluyendo las versiones piratas inglesas) trae las cartas del mazo en color, y algunas con dibujos rediseñados.",
      "Las cartas, en lugar de ser de papel, son de PVC, así que la calidad está garantizada.",
      "La pega: usa la UI vieja. Aparentemente a la comunidad de Sanguosha no le gustó mucho la nueva UI y han decidido sacarlo con la vieja 🙁",
    ].join("\n"),
    unboxing: "https://www.bilibili.com/video/BV1ar4y1Z74p/",
    compra: "https://detail.tmall.com/item.htm?id=730127182836&skuId=5232957955513",
    propietarios: ["Miquel"],
    superado: true,
  },
  {
    id: "edicion-coleccionista-2022",
    nombre: "Edición Coleccionista 2022",
    nombreChino: "三国杀2022珍藏版",
    tipo: "oficial",
    personajes: 130,
    ui: "Nueva",
    precio: 13,
    imagen: "edicion-coleccionista-2022.webp",
    anyo: 2022,
    notas: [
      "Primera versión que introduce el veneno, la mecánica de «gift» y otras cartas especiales en el mazo (ver las cartas aquí: https://www.facebook.com/media/set/?set=oa.1330195604595948&type=3).",
      "Inconveniente: no lo hemos probado, así que no sabemos cómo de divertido o no puede ser este nuevo juego.",
    ].join("\n"),
    unboxing: "https://www.bilibili.com/video/BV1La41167gJ/",
    compra:
      "https://www.taobao.com/list/product/%E4%B8%89%E5%9B%BD%E6%9D%802022%E7%8F%8D%E8%97%8F%E7%89%88.htm",
    propietarios: ["World"],
  },
  {
    id: "edicion-god-zhang-fei",
    nombre: "Edición de God Zhang Fei (Serie E)",
    tipo: "semioficial",
    personajes: 447,
    ui: "Clásica",
    precio: 9.5,
    imagen: "edicion-god-zhang-fei.webp",
    anyo: 2023,
    niveles: [{ desde: 1, hasta: 6 }],
    notas: [
      "Así como la Edición de Guan Yu sustituía a la de Zhao Yun, esta sustituye a la de Guan Yu: es la edición de nombre más actual y la que tiene más personajes (entre los que, irónicamente, no está God Zhang Fei...).",
      "Como todas las ediciones de nombre, sigue usando la UI vieja.",
      "Novedad: el reverso de las cartas del mazo es igual al de la Edición Premium 2023, así que se puede jugar con personajes que «marcan» cartas en mano.",
      "Además de los niveles 1–6, trae unos 250 personajes de niveles 7 o más.",
    ].join("\n"),
    unboxing: "https://www.bilibili.com/video/BV1W94y147N9/",
    compra: "https://item.taobao.com/item.htm?id=735588759981",
    propietarios: ["Elías", "Abigail", "Qtus"],
    superado: true,
  },
  {
    id: "edicion-torneo-2023",
    nombre: "Edición del Torneo 2023",
    nombreChino: "十五周年千人面杀卡牌",
    tipo: "oficial",
    personajes: 76,
    ui: "Nueva",
    precio: 50,
    imagen: "edicion-torneo-2023.webp",
    anyo: 2023,
    notas: [
      "Incluye los 54 personajes que se usaron en el torneo y los 22 semidioses que existen hasta la fecha, con imágenes a todo color (sin texto, quedan genial).",
      "Recomendado para partidas puntuales: partidas equilibradas garantizadas, tanto con los 54 personajes como solo con los semidioses.",
      "El set de torneo que se hizo Chirimoya era el de 2020, así que ya está 3 años anticuado.",
      "La pega es el precio: sale más a cuenta comprar otro de los juegos recomendados y apartar los personajes que sobren para hacer el set de torneo.",
    ].join("\n"),
    unboxing: "https://www.bilibili.com/video/BV1dN411i7Sq/",
    compra: "https://item.taobao.com/item.htm?id=735569172187",
    superado: true,
  },
  {
    id: "edicion-happy-killing",
    nombre: "Edición Happy Killing",
    tipo: "oficial",
    personajes: 33,
    ui: "Chibi",
    precio: 29,
    imagen: "edicion-happy-killing.webp",
    anyo: 2023,
    servidores: ["欢乐杀"],
    notas: [
      "La versión oficial del juego de móvil «Happy Killing».",
      "Todas las cartas del mazo son a color, con diseños chibi.",
      "Al ser el primer pack trae pocos personajes; si tiene éxito probablemente saquen más, pero nunca llegará a los 500 de otros juegos: Happy Killing es el más nuevo y el que tiene menos personajes.",
      "Unboxing y cartas: https://www.facebook.com/media/set/?set=oa.334980948174249&type=3",
    ].join("\n"),
    compra: "https://es.aliexpress.com/item/1005005394191185.html",
    superado: true,
  },
  {
    id: "collection-box-2024",
    nombre: "Sanguosha Collection Box 2024",
    nombreChino: "三国杀珍藏：热爱",
    tipo: "oficial",
    personajes: 180,
    ui: "Nueva",
    precio: 26,
    imagen: "collection-box-2024.webp",
    anyo: 2024,
    niveles: [{ desde: 7, hasta: 8 }],
    notas: [
      "Nuevo producto oficial: tal como se ve en la imagen, 180 personajes.",
      "Lo bueno: usa la nueva UI.",
      "Lo malo: como todos los productos oficiales, son unos rácanos y viene con pocos personajes...",
    ].join("\n"),
    unboxing: "https://www.bilibili.com/video/BV1jG411273b/",
    compra: "https://m.tb.cn/h.5SnG6EC?tk=Vf2AW1RFh7t",
    superado: true,
  },
  {
    id: "serie-e9",
    nombre: "Serie E9",
    tipo: "semioficial",
    personajes: 384,
    ui: "Nueva",
    precio: 7,
    imagen: "serie-e9.webp",
    anyo: 2024,
    niveles: [
      { desde: 1, hasta: 6 },
      { desde: 7, hasta: 8 },
      { desde: 10, hasta: 10 },
    ],
    notas: [
      "Pasa a ser la edición con más personajes con la nueva UI, quitándole el puesto a la Edición Premium de 2023.",
      "Diferencias con ésta: la Premium traía multitud de tokens personalizados por personaje y ésta no; y ésta está basada principalmente en el 10º aniversario, así que sólo trae sus personajes.",
    ].join("\n"),
    compra: "https://item.taobao.com/item.htm?id=763478274206",
    propietarios: ["Danu"],
    superado: true,
  },
  {
    id: "serie-e10",
    nombre: "Serie E10",
    tipo: "semioficial",
    personajes: 467,
    ui: "Móvil",
    precio: 9,
    imagen: "serie-e10.webp",
    anyo: 2024,
    servidores: ["Mobile"],
    notas: "El juego con más personajes hasta la fecha, pero sólo contiene los del juego de móvil.",
    compra: "https://item.taobao.com/item.htm?id=758638409266&skuId=5403189463198",
    superado: true,
  },
  {
    id: "todos-los-personajes",
    nombre: "Todos los personajes",
    nombreChino: "三国杀畅玩:全武将",
    tipo: "semioficial",
    personajes: 500,
    ui: "Nueva",
    precio: 14,
    imagen: "todos-los-personajes.webp",
    anyo: 2024,
    servidores: ["OL", "Mobile", "HL"],
    niveles: [
      { desde: 1, hasta: 6 },
      { desde: 7, hasta: 8 },
      { desde: 10, hasta: 10 },
      { desde: 12, hasta: 13 },
    ],
    unboxing: "https://www.bilibili.com/video/BV19J4m1M74q/",
    compra: "https://item.taobao.com/item.htm?id=789814908331&skuId=5391217889213",
    propietarios: ["Qtus"],
    superado: true,
  },
  {
    id: "king-battle-2024",
    nombre: "King Battle 2024",
    nombreChino: "王战2024",
    tipo: "oficial",
    personajes: 75,
    ui: "Nueva",
    precio: 36,
    imagen: "king-battle-2024.webp",
    anyo: 2024,
    notas: "Edición oficial del torneo de 2024.",
    unboxing: "https://www.bilibili.com/video/BV1Gb421H714/",
    compra: "https://item.taobao.com/item.htm?id=805138651786&skuId=5480025389926",
  },
  {
    id: "nueve-calderos",
    nombre: "Los 9 Calderos",
    nombreChino: "三国杀九鼎",
    tipo: "oficial",
    personajes: 270,
    ui: "Clásica",
    precio: 50,
    imagen: "nueve-calderos.webp",
    anyo: 2024,
    niveles: [{ desde: 7, hasta: 10 }],
    notas: [
      "Es básicamente la versión 2.0 de la Edición del 15 Aniversario: una mejora directa que la sustituye.",
      "Frente a la del 15 Aniversario trae 70 personajes y 2 tokens más, con los MOU («super super saiyan») y los Jin.",
      "Mantiene sus ventajas: mazo extra con cartas a color, cartas de PVC…",
      "Los niveles 7 a 10 vienen completos.",
    ].join("\n"),
    unboxing: "https://www.bilibili.com/video/BV1Yi421h7Ls/",
    compra: "https://my.world.taobao.com/item/816695890249.htm",
    superado: true,
  },
  {
    id: "chivalrous-person",
    nombre: "Chivalrous Person",
    nombreChino: "侠客行",
    tipo: "semioficial",
    personajes: 406,
    ui: "Nueva",
    precio: 29,
    imagen: "chivalrous-person.webp",
    codigo: "E24",
    anyo: 2024,
    servidores: ["GOH"],
    niveles: [
      { desde: 1, hasta: 6 },
      { desde: 7, hasta: 8 },
    ],
    notas: [
      "Lo recomiendo a pesar de tener menos personajes que el anterior (Todos los personajes, con 500) porque incluye 22 personajes exclusivos del GOH que no están en ningún otro juego.",
      "Además de los niveles 1–8, trae algunos personajes del nivel 13.",
    ].join("\n"),
    unboxing: "https://www.bilibili.com/video/BV1TfmvYTEMy/",
    compra: "https://item.taobao.com/item.htm?id=847521470484&skuId=5631937232283",
  },
  {
    id: "all-ol-generals",
    nombre: "All OL generals Collection",
    nombreChino: "全武将典藏开箱",
    tipo: "semioficial",
    personajes: 508,
    ui: "Clásica",
    precio: 17,
    imagen: "all-ol-generals.webp",
    codigo: "E15",
    anyo: 2025,
    servidores: ["OL"],
    niveles: [
      { desde: 1, hasta: 6 },
      { desde: 7, hasta: 9 },
    ],
    notas: [
      "Su carencia es que sólo tiene personajes del OL; por otro lado, trae algunos que no están en ningún otro juego.",
      "Los niveles 1 al 9 vienen completos: son todos del OL, y los del juego de móvil entran a partir del nivel 10.",
      "Además de los niveles 1–9, trae algunos personajes del nivel 13.",
    ].join("\n"),
    unboxing: "https://www.bilibili.com/video/BV1X6GRzoE2b/",
    compra: "https://detail.tmall.com/item.htm?id=916707733634&skuId=5785029225121",
    propietarios: ["Elías", "Miquel", "Gabri", "Alektusv7"],
  },
  {
    id: "brush-and-ink",
    nombre: "The Brush and Ink of History",
    nombreChino: "青史翰墨",
    tipo: "oficial",
    personajes: 523,
    ui: "Nueva",
    precio: 80,
    imagen: "brush-and-ink.webp",
    anyo: 2025,
    niveles: [{ desde: 7, hasta: 13 }],
    notas:
      "Continuación directa de Los 9 Calderos: la 3.ª versión (la que tiene Qtus). Tiene todo lo de las anteriores y más contenido.",
    unboxing: "https://www.bilibili.com/video/BV1KqEbzxEQi/",
    compra: "https://www.taobao.com/list/item/920996484105.htm",
    propietarios: ["Qtus"],
    superado: true,
  },
  {
    id: "seal-collection",
    nombre: "The Seal Collection",
    nombreChino: "珍藏封印",
    tipo: "oficial",
    personajes: 163,
    ui: "Nueva",
    precio: 14,
    imagen: "seal-collection.webp",
    anyo: 2025,
    servidores: ["Offline"],
    niveles: [{ desde: 6.5, hasta: 6.5 }],
    notas: [
      "Lo recomiendo a pesar de tener menos de 500 personajes: los otros juegos apenas traían 10 personajes más que el anterior, y aquí hay más de 100 personajes de niveles 12 y 13 (dioses incluidos) traídos al nivel 6.5, lo que lo hace un nivel muy interesante para jugar.",
      "Además contiene 8 personajes exclusivos y 2 armas exclusivas de esta versión.",
    ].join("\n"),
    unboxing: "https://www.bilibili.com/video/BV1tWMmzDER2/",
    compra: "https://www.taobao.com/list/item/939350429834.htm",
    propietarios: ["Arcan"],
  },
  {
    id: "rise-to-fame-e10",
    nombre: "One General's Rise to Fame - Complete Expansion",
    nombreChino: "三国杀一将成名全扩",
    tipo: "semioficial",
    personajes: 448,
    ui: "Nueva",
    precio: 8,
    imagen: "rise-to-fame-e10.webp",
    codigo: "E10",
    anyo: 2025,
    servidores: ["HL"],
    niveles: [
      { desde: 7, hasta: 10 },
      { desde: 12, hasta: 13 },
    ],
    notas: [
      "Mayormente niveles 12 y 13.",
      "Lo recomiendo a pesar de tener menos de 500 personajes porque, hasta la fecha, es el juego con más personajes del HL: trae algunos que no están en ningún otro juego.",
    ].join("\n"),
    compra: "https://pcdetail.taobao.com/U3lEL3VVOXNxcElwMjdWNlg2Vlk2dz09.html",
    superado: true,
  },
  {
    id: "warrior-frenzy-e40",
    nombre: "All-Out Warrior Frenzy: Future Warriors Emerge",
    nombreChino: "全武将狂潮：惊现未来战士",
    tipo: "semioficial",
    personajes: 1475,
    ui: "Nueva",
    precio: 50,
    imagen: "warrior-frenzy-e40.webp",
    codigo: "E40",
    anyo: 2026,
    servidores: ["Mobile", "OL", "HL", "欢乐杀", "小程序", "GOH"],
    niveles: [
      { desde: 1, hasta: 6 },
      { desde: 7, hasta: 10 },
      { desde: 12, hasta: 15 },
    ],
    notas: [
      "Trae todo lo de móvil, OL y HL; de Happy Killing, WeChat y GOH sólo los personajes exclusivos.",
      "Tiene truco: otros juegos (como https://www.facebook.com/photo/?fbid=10234105737168781&set=oa.651445866706736) traen una sola versión de cada personaje, y éste trae las de todos los servidores, así que muchos se repiten y no nos valen (pasamos del texto chino).",
      "Quitando repetidos salen unos 682 únicos, quizá más, porque los del mismo nombre y distinta dinastía se contaron como uno. Aun así, es seguro el juego con más personajes que existe.",
      "Contra: dicen que la calidad de las cartas es bastante baja (no extraña, con tantos personajes a un precio asequible).",
      "Trivia: el nombre y el diseño de la caja vienen de 6 personajes nuevos inventados en versiones «futurísticas»; como suele pasar en los semioficiales, con un diseño flojo.",
    ].join("\n"),
    unboxing: "https://www.bilibili.com/video/BV1D5zEBAEzZ/",
  },
  {
    id: "tecnicas-secretas-hk-g13",
    nombre: "Las técnicas secretas de todos los generales, edición Happy Killing",
    nombreChino: "全武将奥义",
    tipo: "semioficial",
    personajes: 554,
    ui: "Chibi",
    precio: 15,
    imagen: "tecnicas-secretas-hk-g13.webp",
    codigo: "G13",
    anyo: 2026,
    servidores: ["欢乐杀"],
    niveles: [
      { desde: 1, hasta: 6 },
      { desde: 7, hasta: 8 },
      { desde: 12, hasta: 15 },
    ],
    notas: [
      "Si obviamos que la mitad de los personajes del E40 son repetidos, éste sería en realidad el óptimo en número de personajes frente a precio: vale 1/3 del E40.",
      "La estética de Happy Killing puede ser un incentivo para comprarlo.",
    ].join("\n"),
    unboxing: "https://www.bilibili.com/video/BV1vArkB1ENU/",
    compra: "https://www.taobao.com/list/item/b2xoZzFYVjEySXlnamg2OHhYUEZudz09.htm",
  },
  {
    id: "supreme-god-demon",
    nombre: "Supreme God and Demon in a Single Thought",
    nombreChino: "至尊一念神魔",
    tipo: "semioficial",
    personajes: 551,
    ui: "Clásica",
    precio: 15,
    imagen: "supreme-god-demon.webp",
    codigo: "E15002",
    anyo: 2026,
    servidores: ["Mobile", "OL", "HL"],
    niveles: [
      { desde: 1, hasta: 6 },
      { desde: 7, hasta: 8 },
      { desde: 10, hasta: 10 },
      { desde: 12, hasta: 15 },
    ],
    notas: "Incluye un dios y un demonio exclusivos de Sun Quan (los de la portada).",
    unboxing: "https://www.bilibili.com/video/BV1tooxBbEpH/",
    compra: "https://item.taobao.com/item.htm?id=1046037559100&skuId=6074340960240",
  },
  {
    id: "spring-and-autumn",
    nombre: "The Spring and Autumn",
    nombreChino: "春秋演墨",
    tipo: "oficial",
    personajes: 586,
    ui: "Nueva",
    precio: 107,
    imagen: "spring-and-autumn.webp",
    anyo: 2026,
    servidores: ["OL", "HL", "Offline"],
    niveles: [{ desde: 7, hasta: 15 }],
    notas: [
      "Cartas de PVC y a color.",
      "Viene a ser la versión 4: como siempre, incluye todo lo de las anteriores y más (Elías tiene la versión 1, Miquel la 2, Qtus la 3… y tú puedes ser el siguiente 😉).",
    ].join("\n"),
    unboxing: "https://www.bilibili.com/video/BV1o75e6fEVA/",
    compra: "https://detail.tmall.com/item.htm?id=1044807250061&skuId=6233888598243",
    propietarios: ["Zapper"],
  },
  {
    id: "hero-special-abilities-g14",
    nombre: "Complete Collection of Hero Special Abilities",
    nombreChino: "全武将奥义（OL版）",
    tipo: "semioficial",
    personajes: 560,
    ui: "Otras",
    precio: 15,
    imagen: "hero-special-abilities-g14.webp",
    codigo: "G14",
    anyo: 2026,
    servidores: ["OL"],
    niveles: [
      { desde: 1, hasta: 6 },
      { desde: 7, hasta: 9 },
      { desde: 13, hasta: 15 },
    ],
    notas: ["Incluye demonios.", "Trae además 140 cartas de tokens."].join("\n"),
    unboxing: "https://www.bilibili.com/video/BV11RK36dEK8/",
    compra: "https://www.taobao.com/list/item/Z204L2VWVmpzbmtVTlZ3Q0VNSkJIUT09.htm",
  },
  {
    id: "hidden-blade-g30",
    nombre: "Hidden Blade Limited Edition",
    nombreChino: "藏锋限定",
    tipo: "semioficial",
    personajes: 1135,
    ui: "Nueva",
    precio: 37,
    imagen: "hidden-blade-g30.webp",
    codigo: "G30",
    anyo: 2026,
    servidores: ["Mobile", "OL", "HL"],
    niveles: [
      { desde: 1, hasta: 6 },
      { desde: 7, hasta: 10 },
      { desde: 12, hasta: 15 },
    ],
    unboxing: "https://www.bilibili.com/video/BV1uDyFz5EV3/",
    compra: "https://item.taobao.com/item.htm?id=1018494120864&skuId=6191304019194",
  },
  {
    id: "mundo-mascotas-adorables",
    nombre: "El mundo de las mascotas adorables",
    nombreChino: "萌宠天下",
    tipo: "oficial",
    personajes: 224,
    ui: "Chibi",
    precio: 28,
    imagen: "mundo-mascotas-adorables.webp",
    anyo: 2025,
    servidores: ["OL", "HL", "欢乐杀"],
    notas: "De regalo, una figura articulada con voz y una carta brillante de general.",
    compra: "https://detail.tmall.com/item.htm?id=966587176465&skuId=5909316189396",
    superado: true,
  },
  {
    id: "xiao-meng-shan-zhan",
    nombre: "Valiente, ágil y hábil en la batalla",
    nombreChino: "骁萌善战",
    tipo: "oficial",
    personajes: 245,
    ui: "Chibi",
    precio: 33,
    imagen: "xiao-meng-shan-zhan.webp",
    anyo: 2026,
    servidores: ["欢乐杀"],
    notas: "Incluye 9 cartas foil.",
    compra: "https://detail.tmall.com/item.htm?id=1044070487682",
  },
  {
    id: "edicion-coleccionista-2026",
    nombre: "Edición Coleccionista 2026 de celadón",
    nombreChino: "三国杀珍藏版2026 青瓷版",
    tipo: "oficial",
    personajes: 202,
    ui: "Nueva",
    precio: 25,
    imagen: "edicion-coleccionista-2026.webp",
    anyo: 2026,
    notas: "Trae el personaje exclusivo God Huang Yueying.",
    compra: "https://detail.tmall.com/item.htm?id=1093534434436&skuId=6150753633538",
  },
];

/** Un trozo de las notas: texto tal cual o un enlace https://. */
export type TrozoNotas = { tipo: "texto"; texto: string } | { tipo: "enlace"; url: string };

/**
 * Parte las notas en texto y enlaces. La puntuación final (`).,;:!?»`) queda
 * fuera del enlace: "(ver: https://x.com/a)." enlaza sólo https://x.com/a.
 */
export function trozosDeNotas(notas: string): TrozoNotas[] {
  const trozos: TrozoNotas[] = [];
  const patron = /https:\/\/[^\s]+/g;
  let desde = 0;
  let m: RegExpExecArray | null;
  while ((m = patron.exec(notas)) !== null) {
    const url = m[0].replace(/[).,;:!?»]+$/, "");
    if (m.index > desde) trozos.push({ tipo: "texto", texto: notas.slice(desde, m.index) });
    trozos.push({ tipo: "enlace", url });
    desde = m.index + url.length;
  }
  if (desde < notas.length) trozos.push({ tipo: "texto", texto: notas.slice(desde) });
  return trozos;
}

/**
 * Quien tiene algún juego, sin repetir y en orden alfabético: las opciones del
 * filtro «Propietario». Salen de los datos, así no aparece nadie sin juegos.
 */
export const PROPIETARIOS: readonly string[] = [
  ...new Set(JUEGOS.flatMap((j) => j.propietarios ?? [])),
].sort((a, b) => a.localeCompare(b, "es"));

/** Una casilla de datos de la ficha; `valor` null = sin datos. */
export interface DatoFicha {
  etiqueta: string;
  valor: string | null;
}

/**
 * Las casillas de la ficha, siempre las mismas y en el mismo orden (cada dato
 * en el mismo sitio en todas las fichas). Lo que falta va con `valor` null.
 */
export function datosDeFicha(juego: Juego): DatoFicha[] {
  return [
    { etiqueta: "Tipo", valor: NOMBRE_TIPO_JUEGO[juego.tipo] },
    { etiqueta: "UI", valor: juego.ui },
    { etiqueta: "Personajes", valor: juego.personajes.toLocaleString("es-ES") },
    { etiqueta: "Precio", valor: textoPrecio(juego.precio) },
    { etiqueta: "Año", valor: juego.anyo !== undefined ? String(juego.anyo) : null },
    { etiqueta: "Código", valor: juego.codigo ?? null },
    {
      etiqueta: "Servidores",
      valor: juego.servidores && juego.servidores.length > 0 ? juego.servidores.join(", ") : null,
    },
    {
      etiqueta: "Niveles",
      valor: juego.niveles && juego.niveles.length > 0 ? textoNiveles(juego.niveles) : null,
    },
    {
      etiqueta: "Propietarios",
      valor:
        juego.propietarios && juego.propietarios.length > 0 ? juego.propietarios.join(", ") : null,
    },
  ];
}

export const rutaImagenJuego = (juego: Juego): string => `/img/juegos/${juego.imagen}`;

/** "35 €", "12,50 €", "Gratis" o "Precio sin confirmar". */
export function textoPrecio(precio: number | null): string {
  if (precio === null) return "Precio sin confirmar";
  if (precio === 0) return "Gratis";
  return `${precio.toLocaleString("es-ES", {
    minimumFractionDigits: Number.isInteger(precio) ? 0 : 2,
    maximumFractionDigits: 2,
  })} €`;
}

/**
 * "6.5", "1–9" o "1–8, 10 y 12–13". Sin "Niveles" delante: la etiqueta de la
 * ficha ya lo dice.
 */
export function textoNiveles(niveles: readonly TramoNiveles[]): string {
  // U+2060 (unión de palabras) detrás de la raya: sin él, en el móvil "12–13"
  // se partía y el 13 bajaba solo a la línea siguiente.
  const trozos = niveles.map((t) =>
    t.desde === t.hasta ? `${t.desde}` : `${t.desde}–\u2060${t.hasta}`
  );
  return trozos.length === 1
    ? trozos[0]
    : `${trozos.slice(0, -1).join(", ")} y ${trozos[trozos.length - 1]}`;
}
