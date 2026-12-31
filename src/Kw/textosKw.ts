/**
 * Los textos de las páginas de Kingdom Wars en sus cuatro idiomas. Es un
 * `Record` de todos los idiomas: una clave que falte en uno no compila.
 *
 * Redactados sin revisión nativa (decisión del cliente): el cantonés va en
 * caracteres tradicionales con formas habladas (揀, 嘅, 唔). 翻面, 连环状态 y 叠置
 * son los términos que dio el cliente y van tal cual.
 */
import type { DinastiaKw } from "./catalogoKw";

export const IDIOMAS_KW = ["es", "en", "zh-Hans", "yue"] as const;
export type IdiomaKw = (typeof IDIOMAS_KW)[number];

export const esIdiomaKw = (v: unknown): v is IdiomaKw =>
  typeof v === "string" && (IDIOMAS_KW as readonly string[]).includes(v);

/** El idioma con que empieza la página de crear si no hay uno recordado. */
export const IDIOMA_INICIAL_KW: IdiomaKw = "zh-Hans";

/** Para el desplegable: cada idioma en su propia lengua. */
export const NOMBRE_IDIOMA: Record<IdiomaKw, string> = {
  es: "Español",
  en: "English",
  "zh-Hans": "简体中文",
  yue: "廣東話",
};

/** El atributo `lang` (elige la fuente china correcta). */
export const LANG_HTML: Record<IdiomaKw, string> = {
  es: "es",
  en: "en",
  "zh-Hans": "zh-Hans",
  yue: "yue-Hant",
};

export interface TextosKw {
  dinastia: Record<DinastiaKw, string>;
  // Crear la mesa
  titulo: string;
  idioma: string;
  jugadores: string;
  cartasPorJugador: string;
  dinastiasBaneadas: string;
  aleatorio: string;
  expansiones: string;
  crearMesa: string;
  creando: string;
  disponibles: (cartas: number, porJugador: number, pedidas: number) => string;
  sinExpansiones: string;
  pocasCartas: string;
  sinPareja: string;
  mesaCreada: string;
  copiarEnlace: string;
  enlaceCopiado: string;
  noSeCopia: string;
  compartir: string;
  irALaMesa: string;
  otraMesa: string;
  noSeCrea: (motivo: string) => string;
  // La mesa
  cargando: string;
  enlaceNoValido: string;
  noExiste: string;
  reintentar: string;
  sinActualizar: string;
  escogeAsiento: string;
  ocupado: string;
  creaClave: (asiento: number) => string;
  escribeClave: (asiento: number) => string;
  clave: string;
  entrar: string;
  entrando: string;
  cancelar: string;
  tuAsiento: (asiento: number) => string;
  eligeDos: string;
  eligeOtra: (dinastia: string) => string;
  noPuedeSer: (dinastia: string) => string;
  elegir: string;
  quitar: string;
  confirmar: string;
  confirmando: string;
  manoDesconocida: string;
  sinMano: string;
  // Las cartas
  mostrar: (nombre: string) => string;
  ocultar: (nombre: string) => string;
  flip: string;
  chain: string;
  pantallaCompleta: string;
  salirPantallaCompleta: string;
  administrar: string;
  cerrar: string;
  // Administrar
  tituloAdministrar: string;
  libre: string;
  dentro: string;
  haElegido: string;
  liberar: string;
  seguroLiberar: (asiento: number) => string;
  volver: string;
  // Errores
  errAsientoOcupado: string;
  errClave: string;
  errFueraDelAsiento: string;
  errYaConfirmado: string;
  errDemasiadas: string;
  errSinRespuesta: string;
  errSinConexion: string;
  errRechazo: (mensaje: string) => string;
  errGenerico: (mensaje: string) => string;
}

const DINASTIA_LATINA: Record<DinastiaKw, string> = {
  HAN: "HAN",
  JIN: "JIN",
  WU: "WU",
  SHU: "SHU",
  WEI: "WEI",
  QUN: "QUN",
};

export const TEXTOS_KW: Record<IdiomaKw, TextosKw> = {
  es: {
    dinastia: DINASTIA_LATINA,
    titulo: "Partida de Kingdom Wars",
    idioma: "Idioma",
    jugadores: "Número de jugadores",
    cartasPorJugador: "Personajes por jugador",
    dinastiasBaneadas: "Dinastías baneadas",
    aleatorio: "🎲 Aleatorio",
    expansiones: "Expansiones",
    crearMesa: "Crear mesa",
    creando: "⏳ Creando la mesa…",
    disponibles: (c, k, p) =>
      `Hay ${c} personajes disponibles: ${k} para cada jugador` +
      (k < p ? ` (no llegan para ${p}).` : "."),
    sinExpansiones: "Elige al menos una expansión.",
    pocasCartas: "No hay personajes para repartir al menos 2 a cada jugador.",
    sinPareja:
      "No se ha podido dar a cada jugador dos personajes de la misma dinastía. Elige más expansiones o menos jugadores.",
    mesaCreada: "Mesa creada. Pasa este enlace a los demás jugadores:",
    copiarEnlace: "📋 Copiar enlace",
    enlaceCopiado: "Enlace copiado.",
    noSeCopia: "Este navegador no deja copiar: mantén pulsado el enlace para copiarlo.",
    compartir: "📤 Compartir",
    irALaMesa: "Ir a la mesa",
    otraMesa: "Crear otra mesa",
    noSeCrea: (m) => `No se ha podido crear la mesa: ${m}`,
    cargando: "Cargando la mesa…",
    enlaceNoValido: "Este enlace no es de una mesa de Kingdom Wars.",
    noExiste: "Esta mesa no existe o ha caducado.",
    reintentar: "Reintentar",
    sinActualizar: "⚠️ Sin actualizar",
    escogeAsiento: "Escoge tu número de asiento",
    ocupado: "ocupado",
    creaClave: (n) =>
      `Crea una contraseña para el asiento #${n}. Te la pedirá si vuelves a entrar desde otro navegador.`,
    escribeClave: (n) => `Escribe la contraseña del asiento #${n}.`,
    clave: "Contraseña",
    entrar: "Entrar",
    entrando: "⏳ Entrando…",
    cancelar: "Cancelar",
    tuAsiento: (n) => `Asiento #${n}`,
    eligeDos: "Elige 2 personajes de la misma dinastía.",
    eligeOtra: (d) => `Elige otro personaje de ${d}.`,
    noPuedeSer: (d) => `No puede ser ${d}`,
    elegir: "Elegir",
    quitar: "✔ Quitar",
    confirmar: "Confirmar selección",
    confirmando: "⏳ Confirmando…",
    manoDesconocida: "Tu mano tiene personajes que esta página no conoce: recarga la página.",
    sinMano: "No se ha podido leer tu mano.",
    mostrar: (n) => `Mostrar ${n}`,
    ocultar: (n) => `Ocultar ${n}`,
    flip: "Flip (翻面)",
    chain: "Chain (连环状态)",
    pantallaCompleta: "Pantalla completa",
    salirPantallaCompleta: "Salir de pantalla completa",
    administrar: "Administrar: liberar jugadores",
    cerrar: "Cerrar",
    tituloAdministrar: "Administrar asientos",
    libre: "libre",
    dentro: "conectado",
    haElegido: "ha elegido",
    liberar: "Liberar",
    seguroLiberar: (n) =>
      `¿Liberar el asiento #${n}? Para volver a entrar hará falta su contraseña.`,
    volver: "Volver",
    errAsientoOcupado: "Ese asiento ya está ocupado.",
    errClave: "Contraseña incorrecta.",
    errFueraDelAsiento: "Ya no estás en este asiento: vuelve a entrar.",
    errYaConfirmado: "Ya has confirmado tus personajes.",
    errDemasiadas: "Se han creado demasiadas mesas en la última hora; prueba en un rato.",
    errSinRespuesta: "La base de datos no ha respondido a tiempo: vuelve a intentarlo.",
    errSinConexion: "No hay conexión con la base de datos: comprueba la red y vuelve a intentarlo.",
    errRechazo: (m) => `La base de datos lo ha rechazado: ${m}`,
    errGenerico: (m) => `Algo ha fallado: ${m}`,
  },
  en: {
    dinastia: DINASTIA_LATINA,
    titulo: "Kingdom Wars game",
    idioma: "Language",
    jugadores: "Number of players",
    cartasPorJugador: "Characters per player",
    dinastiasBaneadas: "Banned kingdoms",
    aleatorio: "🎲 Randomize",
    expansiones: "Expansions",
    crearMesa: "Create table",
    creando: "⏳ Creating the table…",
    disponibles: (c, k, p) =>
      `${c} characters available: ${k} for each player` +
      (k < p ? ` (not enough for ${p}).` : "."),
    sinExpansiones: "Choose at least one expansion.",
    pocasCartas: "There are not enough characters to deal at least 2 to each player.",
    sinPareja:
      "Could not give every player two characters of the same kingdom. Choose more expansions or fewer players.",
    mesaCreada: "Table created. Send this link to the other players:",
    copiarEnlace: "📋 Copy link",
    enlaceCopiado: "Link copied.",
    noSeCopia: "This browser does not allow copying: long-press the link to copy it.",
    compartir: "📤 Share",
    irALaMesa: "Go to the table",
    otraMesa: "Create another table",
    noSeCrea: (m) => `The table could not be created: ${m}`,
    cargando: "Loading the table…",
    enlaceNoValido: "This link is not a Kingdom Wars table.",
    noExiste: "This table does not exist or has expired.",
    reintentar: "Retry",
    sinActualizar: "⚠️ Not up to date",
    escogeAsiento: "Choose your seat number",
    ocupado: "taken",
    creaClave: (n) =>
      `Create a password for seat #${n}. You will need it to come back from another browser.`,
    escribeClave: (n) => `Enter the password for seat #${n}.`,
    clave: "Password",
    entrar: "Enter",
    entrando: "⏳ Entering…",
    cancelar: "Cancel",
    tuAsiento: (n) => `Seat #${n}`,
    eligeDos: "Choose 2 characters of the same kingdom.",
    eligeOtra: (d) => `Choose another ${d} character.`,
    noPuedeSer: (d) => `Cannot be ${d}`,
    elegir: "Choose",
    quitar: "✔ Remove",
    confirmar: "Confirm selection",
    confirmando: "⏳ Confirming…",
    manoDesconocida: "Your hand has characters this page does not know: reload the page.",
    sinMano: "Your hand could not be loaded.",
    mostrar: (n) => `Show ${n}`,
    ocultar: (n) => `Hide ${n}`,
    flip: "Flip (翻面)",
    chain: "Chain (连环状态)",
    pantallaCompleta: "Full screen",
    salirPantallaCompleta: "Exit full screen",
    administrar: "Manage: release players",
    cerrar: "Close",
    tituloAdministrar: "Manage seats",
    libre: "free",
    dentro: "connected",
    haElegido: "has chosen",
    liberar: "Release",
    seguroLiberar: (n) => `Release seat #${n}? Its password will be needed to enter again.`,
    volver: "Back",
    errAsientoOcupado: "That seat is already taken.",
    errClave: "Wrong password.",
    errFueraDelAsiento: "You are no longer in this seat: enter again.",
    errYaConfirmado: "You have already confirmed your characters.",
    errDemasiadas: "Too many tables were created in the last hour; try again later.",
    errSinRespuesta: "The database did not answer in time: try again.",
    errSinConexion: "No connection to the database: check your network and try again.",
    errRechazo: (m) => `The database rejected it: ${m}`,
    errGenerico: (m) => `Something went wrong: ${m}`,
  },
  "zh-Hans": {
    dinastia: { HAN: "汉", JIN: "晋", WU: "吴", SHU: "蜀", WEI: "魏", QUN: "群" },
    titulo: "国战对局",
    idioma: "语言",
    jugadores: "玩家人数",
    cartasPorJugador: "每人发放武将数",
    dinastiasBaneadas: "禁用势力",
    aleatorio: "🎲 随机",
    expansiones: "扩展包",
    crearMesa: "创建房间",
    creando: "⏳ 正在创建房间…",
    disponibles: (c, k, p) =>
      `可用武将 ${c} 名：每人 ${k} 名` + (k < p ? `（不足 ${p} 名）。` : "。"),
    sinExpansiones: "请至少选择一个扩展包。",
    pocasCartas: "武将不足，无法给每位玩家至少发放 2 名。",
    sinPareja: "无法给每位玩家发放两名同势力的武将。请多选扩展包或减少玩家人数。",
    mesaCreada: "房间已创建。把这个链接发给其他玩家：",
    copiarEnlace: "📋 复制链接",
    enlaceCopiado: "链接已复制。",
    noSeCopia: "此浏览器不允许复制：请长按链接进行复制。",
    compartir: "📤 分享",
    irALaMesa: "进入房间",
    otraMesa: "再创建一个房间",
    noSeCrea: (m) => `无法创建房间：${m}`,
    cargando: "正在加载房间…",
    enlaceNoValido: "这个链接不是国战房间。",
    noExiste: "这个房间不存在或已过期。",
    reintentar: "重试",
    sinActualizar: "⚠️ 未更新",
    escogeAsiento: "选择你的座位号",
    ocupado: "已占用",
    creaClave: (n) => `为 ${n} 号座位设置密码。换浏览器重新进入时需要输入。`,
    escribeClave: (n) => `请输入 ${n} 号座位的密码。`,
    clave: "密码",
    entrar: "进入",
    entrando: "⏳ 正在进入…",
    cancelar: "取消",
    tuAsiento: (n) => `${n} 号座位`,
    eligeDos: "选择 2 名同势力的武将。",
    eligeOtra: (d) => `再选择一名${d}势力武将。`,
    noPuedeSer: (d) => `不能为${d}势力`,
    elegir: "选择",
    quitar: "✔ 取消选择",
    confirmar: "确认选择",
    confirmando: "⏳ 正在确认…",
    manoDesconocida: "你的手牌中有本页面不认识的武将：请刷新页面。",
    sinMano: "无法读取你的武将。",
    mostrar: (n) => `明置 ${n}`,
    ocultar: (n) => `暗置 ${n}`,
    flip: "翻面",
    chain: "连环状态",
    pantallaCompleta: "全屏",
    salirPantallaCompleta: "退出全屏",
    administrar: "管理：释放玩家",
    cerrar: "关闭",
    tituloAdministrar: "管理座位",
    libre: "空闲",
    dentro: "已连接",
    haElegido: "已选将",
    liberar: "释放",
    seguroLiberar: (n) => `释放 ${n} 号座位？重新进入需要该座位的密码。`,
    volver: "返回",
    errAsientoOcupado: "这个座位已被占用。",
    errClave: "密码错误。",
    errFueraDelAsiento: "你已不在这个座位上：请重新进入。",
    errYaConfirmado: "你已经确认过武将了。",
    errDemasiadas: "最近一小时创建的房间太多，请稍后再试。",
    errSinRespuesta: "数据库没有及时响应：请重试。",
    errSinConexion: "无法连接数据库：请检查网络后重试。",
    errRechazo: (m) => `数据库拒绝了该操作：${m}`,
    errGenerico: (m) => `出错了：${m}`,
  },
  yue: {
    dinastia: { HAN: "漢", JIN: "晉", WU: "吳", SHU: "蜀", WEI: "魏", QUN: "群" },
    titulo: "國戰對局",
    idioma: "語言",
    jugadores: "玩家人數",
    cartasPorJugador: "每人派幾多個武將",
    dinastiasBaneadas: "禁用勢力",
    aleatorio: "🎲 隨機",
    expansiones: "擴展包",
    crearMesa: "開房",
    creando: "⏳ 開緊房…",
    disponibles: (c, k, p) =>
      `有 ${c} 個武將可以用：每人 ${k} 個` + (k < p ? `（唔夠 ${p} 個）。` : "。"),
    sinExpansiones: "最少揀一個擴展包。",
    pocasCartas: "武將唔夠，冇辦法每人派最少 2 個。",
    sinPareja: "冇辦法派畀每位玩家兩個同勢力嘅武將。揀多啲擴展包或者少啲玩家。",
    mesaCreada: "開咗房。將呢條連結發畀其他玩家：",
    copiarEnlace: "📋 複製連結",
    enlaceCopiado: "已經複製咗連結。",
    noSeCopia: "呢個瀏覽器唔畀複製：㩒住條連結就可以複製。",
    compartir: "📤 分享",
    irALaMesa: "入房",
    otraMesa: "再開一間房",
    noSeCrea: (m) => `開唔到房：${m}`,
    cargando: "載入緊房間…",
    enlaceNoValido: "呢條連結唔係國戰房間。",
    noExiste: "呢間房唔存在或者已經過期。",
    reintentar: "再試",
    sinActualizar: "⚠️ 未更新",
    escogeAsiento: "揀你嘅座位號碼",
    ocupado: "有人坐",
    creaClave: (n) => `幫 ${n} 號座位設個密碼。轉瀏覽器再入嚟嗰陣要用。`,
    escribeClave: (n) => `輸入 ${n} 號座位嘅密碼。`,
    clave: "密碼",
    entrar: "入去",
    entrando: "⏳ 入緊去…",
    cancelar: "取消",
    tuAsiento: (n) => `${n} 號座位`,
    eligeDos: "揀 2 個同勢力嘅武將。",
    eligeOtra: (d) => `再揀多一個${d}勢力嘅武將。`,
    noPuedeSer: (d) => `唔可以係${d}勢力`,
    elegir: "揀",
    quitar: "✔ 唔要",
    confirmar: "確認選擇",
    confirmando: "⏳ 確認緊…",
    manoDesconocida: "你手上有啲武將呢個網頁唔識：請重新載入網頁。",
    sinMano: "讀唔到你嘅武將。",
    mostrar: (n) => `明置 ${n}`,
    ocultar: (n) => `暗置 ${n}`,
    flip: "翻面",
    chain: "連環狀態",
    pantallaCompleta: "全螢幕",
    salirPantallaCompleta: "離開全螢幕",
    administrar: "管理：釋放玩家",
    cerrar: "關閉",
    tituloAdministrar: "管理座位",
    libre: "空位",
    dentro: "已連線",
    haElegido: "揀咗將",
    liberar: "釋放",
    seguroLiberar: (n) => `釋放 ${n} 號座位？再入嚟要用返嗰個座位嘅密碼。`,
    volver: "返回",
    errAsientoOcupado: "呢個座位已經有人坐。",
    errClave: "密碼唔啱。",
    errFueraDelAsiento: "你已經唔喺呢個座位：請再入過。",
    errYaConfirmado: "你已經確認咗武將。",
    errDemasiadas: "過去一個鐘開咗太多房，遲啲再試。",
    errSinRespuesta: "數據庫冇及時回應：請再試。",
    errSinConexion: "連唔到數據庫：檢查下網絡再試。",
    errRechazo: (m) => `數據庫拒絕咗：${m}`,
    errGenerico: (m) => `出咗問題：${m}`,
  },
};
