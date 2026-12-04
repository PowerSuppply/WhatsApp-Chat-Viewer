// UI strings. Add a language by copying the `en` block.
const STRINGS = {
  es: {
    appName: 'Visor de chats',
    tagline: 'Abre, busca y analiza tus chats exportados de WhatsApp. Todo ocurre en tu dispositivo: nada se sube a internet.',
    dropTitle: 'Arrastra aquí tu chat exportado',
    dropHint: 'Archivo .txt o .zip (exportado “con archivos” para ver fotos, audios y vídeos)',
    chooseFile: 'Elegir archivo',
    or: 'o',
    tryDemo: 'Probar con un chat de demostración',
    pasteHint: 'También puedes pegar el texto del chat con Ctrl+V.',
    howTo: '¿Cómo exporto un chat?',
    howAndroid: 'Android',
    howIphone: 'iPhone',
    howAndroidSteps: 'Abre el chat → ⋮ (Más opciones) → Más → Exportar chat → elige “Incluir archivos” para ver la multimedia. Guarda el archivo y ábrelo aquí.',
    howIphoneSteps: 'Abre el chat → toca el nombre del contacto o grupo → Exportar chat → “Adjuntar archivos”. Guarda el .zip en Archivos y ábrelo aquí.',
    privacyTitle: 'Privado de verdad',
    privacyText: 'Tus chats se procesan en tu navegador. Esta página no tiene servidor, ni cuentas, ni anuncios, ni rastreadores, y bloquea cualquier conexión saliente.',
    savedChats: 'Chats guardados en este dispositivo',
    open: 'Abrir',
    delete: 'Eliminar',
    confirmDelete: '¿Eliminar este chat guardado?',
    locked: 'Protegido con contraseña',
    reading: 'Leyendo archivo…',
    unzipping: 'Descomprimiendo…',
    parsing: 'Analizando mensajes…',
    noMessages: 'No se encontraron mensajes. ¿Es un chat exportado de WhatsApp?',
    noChatInZip: 'El ZIP no contiene ningún chat (.txt).',
    readError: 'No se pudo leer el archivo.',
    back: 'Volver',
    search: 'Buscar',
    searchPlaceholder: 'Buscar en el chat…',
    prev: 'Anterior',
    next: 'Siguiente',
    close: 'Cerrar',
    filters: 'Filtros',
    allSenders: 'Todas las personas',
    kindAll: 'Todo',
    kindText: 'Texto',
    kindMedia: 'Multimedia',
    kindLinks: 'Enlaces',
    kindDeleted: 'Eliminados',
    kindPolls: 'Encuestas',
    from: 'Desde',
    to: 'Hasta',
    clearFilters: 'Quitar filtros',
    filteredCount: '{n} de {total} mensajes',
    results: 'Resultados',
    resultsCount: '{i} de {n}',
    noResults: 'Sin resultados',
    showingFirst: 'Mostrando los primeros {n}',
    jumpToDate: 'Ir a una fecha',
    gallery: 'Multimedia, enlaces y documentos',
    stats: 'Estadísticas',
    export: 'Exportar',
    settings: 'Ajustes',
    menu: 'Más opciones',
    theme: 'Tema',
    themeSystem: 'Automático',
    themeLight: 'Claro',
    themeDark: 'Oscuro',
    language: 'Idioma',
    whoAreYou: '¿Quién eres tú en este chat?',
    whoAreYouHint: 'Tus mensajes se mostrarán a la derecha.',
    nobody: 'Nadie (solo leer)',
    anonymize: 'Anonimizar nombres y teléfonos',
    anonymizeHint: 'Útil para hacer capturas o compartir exportaciones.',
    person: 'Persona {n}',
    participants: '{n} participantes',
    messagesCount: '{n} mensajes',
    you: 'Tú',
    today: 'Hoy',
    yesterday: 'Ayer',
    edited: 'Editado',
    deleted: 'Se eliminó este mensaje',
    e2e: 'Los mensajes y las llamadas están cifrados de extremo a extremo.',
    media_image: 'Imagen',
    media_video: 'Vídeo',
    media_audio: 'Audio',
    media_sticker: 'Sticker',
    media_gif: 'GIF',
    media_document: 'Documento',
    media_contact: 'Contacto',
    media_file: 'Archivo',
    notIncluded: 'no incluido en la exportación',
    votes: '{n} votos',
    poll: 'Encuesta',
    download: 'Descargar',
    goToMessage: 'Ir al mensaje',
    tabMedia: 'Multimedia',
    tabLinks: 'Enlaces',
    tabDocs: 'Documentos',
    loadMore: 'Cargar más',
    noMediaZip: 'Este chat no incluye archivos. Exporta el chat “con archivos” (ZIP) para ver aquí las fotos, vídeos y audios.',
    nothingHere: 'No hay nada aquí todavía.',
    toBottom: 'Ir al final',
    toTop: 'Ir al principio',
    // stats
    sMessages: 'Mensajes',
    sDays: 'Días de conversación',
    sActiveDays: 'días con mensajes',
    sWords: 'Palabras',
    sMedia: 'Multimedia',
    sStreak: 'Racha más larga',
    sStreakDays: '{n} días seguidos',
    sBusiest: 'Día más activo',
    sPerPerson: 'Por persona',
    sPerson: 'Persona',
    sShare: '% del chat',
    sEmojis: 'Emojis',
    sLinks: 'Enlaces',
    sStarts: 'Inicia la conversación',
    sReply: 'Tiempo de respuesta (mediana)',
    sTimeline: 'Mensajes por mes',
    sHeatmap: '¿Cuándo se habla?',
    sHeatmapHint: 'Mensajes por día de la semana y hora',
    sByHour: 'Por hora del día',
    sTopEmojis: 'Emojis más usados',
    sTopWords: 'Palabras más usadas',
    sLongest: 'Mensaje más largo',
    sChars: '{n} caracteres',
    sCopy: 'Copiar resumen',
    sCopied: 'Resumen copiado',
    sOthers: 'Otros',
    sTable: 'Ver como tabla',
    weekdays: 'Lun,Mar,Mié,Jue,Vie,Sáb,Dom',
    // export
    exportScope: 'Qué exportar',
    exportAll: 'Todo el chat',
    exportFiltered: 'Solo lo filtrado ({n} mensajes)',
    exportFormat: 'Formato',
    fmtPdf: 'PDF (imprimir)',
    fmtPdfHint: 'Abre el diálogo de impresión: elige “Guardar como PDF”.',
    fmtHtml: 'Página web (HTML)',
    fmtHtmlHint: 'Un único archivo que se abre en cualquier navegador.',
    fmtTxt: 'Texto limpio (TXT)',
    fmtCsv: 'Hoja de cálculo (CSV)',
    fmtJson: 'Datos (JSON)',
    exportAnonNote: 'La anonimización está activada: los nombres y teléfonos se ocultarán.',
    bigPrint: 'Vas a imprimir {n} mensajes. Puede tardar un poco. ¿Continuar?',
    // storage
    saveOnDevice: 'Guardar en este dispositivo',
    saveHint: 'Se guarda en el almacenamiento del navegador para abrirlo después sin volver a elegir el archivo. No sale de tu equipo.',
    passwordOptional: 'Contraseña (opcional, cifra el chat)',
    save: 'Guardar',
    saved: 'Chat guardado',
    saveError: 'No se pudo guardar (¿falta espacio?).',
    enterPassword: 'Este chat está cifrado. Introduce la contraseña:',
    wrongPassword: 'Contraseña incorrecta.',
    alreadySaved: 'Este chat ya está guardado.',
    shortcuts: 'Atajos: Ctrl+F buscar · Enter / Mayús+Enter siguiente / anterior · Esc cerrar',
  },
  en: {
    appName: 'Chat Viewer',
    tagline: 'Open, search and analyze your exported WhatsApp chats. Everything happens on your device: nothing is uploaded.',
    dropTitle: 'Drop your exported chat here',
    dropHint: '.txt or .zip file (export “with media” to see photos, audio and video)',
    chooseFile: 'Choose file',
    or: 'or',
    tryDemo: 'Try a demo chat',
    pasteHint: 'You can also paste the chat text with Ctrl+V.',
    howTo: 'How do I export a chat?',
    howAndroid: 'Android',
    howIphone: 'iPhone',
    howAndroidSteps: 'Open the chat → ⋮ (More options) → More → Export chat → choose “Include media”. Save the file and open it here.',
    howIphoneSteps: 'Open the chat → tap the contact or group name → Export Chat → “Attach Media”. Save the .zip to Files and open it here.',
    privacyTitle: 'Truly private',
    privacyText: 'Your chats are processed in your browser. This page has no server, no accounts, no ads and no trackers, and it blocks every outgoing connection.',
    savedChats: 'Chats saved on this device',
    open: 'Open',
    delete: 'Delete',
    confirmDelete: 'Delete this saved chat?',
    locked: 'Password protected',
    reading: 'Reading file…',
    unzipping: 'Unzipping…',
    parsing: 'Parsing messages…',
    noMessages: 'No messages found. Is this an exported WhatsApp chat?',
    noChatInZip: 'The ZIP does not contain a chat (.txt).',
    readError: 'Could not read the file.',
    back: 'Back',
    search: 'Search',
    searchPlaceholder: 'Search the chat…',
    prev: 'Previous',
    next: 'Next',
    close: 'Close',
    filters: 'Filters',
    allSenders: 'Everyone',
    kindAll: 'Everything',
    kindText: 'Text',
    kindMedia: 'Media',
    kindLinks: 'Links',
    kindDeleted: 'Deleted',
    kindPolls: 'Polls',
    from: 'From',
    to: 'To',
    clearFilters: 'Clear filters',
    filteredCount: '{n} of {total} messages',
    results: 'Results',
    resultsCount: '{i} of {n}',
    noResults: 'No results',
    showingFirst: 'Showing the first {n}',
    jumpToDate: 'Jump to date',
    gallery: 'Media, links and docs',
    stats: 'Statistics',
    export: 'Export',
    settings: 'Settings',
    menu: 'More options',
    theme: 'Theme',
    themeSystem: 'Automatic',
    themeLight: 'Light',
    themeDark: 'Dark',
    language: 'Language',
    whoAreYou: 'Who are you in this chat?',
    whoAreYouHint: 'Your messages will be shown on the right.',
    nobody: 'Nobody (just read)',
    anonymize: 'Anonymize names and phone numbers',
    anonymizeHint: 'Handy for screenshots or sharing exports.',
    person: 'Person {n}',
    participants: '{n} participants',
    messagesCount: '{n} messages',
    you: 'You',
    today: 'Today',
    yesterday: 'Yesterday',
    edited: 'Edited',
    deleted: 'This message was deleted',
    e2e: 'Messages and calls are end-to-end encrypted.',
    media_image: 'Photo',
    media_video: 'Video',
    media_audio: 'Audio',
    media_sticker: 'Sticker',
    media_gif: 'GIF',
    media_document: 'Document',
    media_contact: 'Contact',
    media_file: 'File',
    notIncluded: 'not included in the export',
    votes: '{n} votes',
    poll: 'Poll',
    download: 'Download',
    goToMessage: 'Go to message',
    tabMedia: 'Media',
    tabLinks: 'Links',
    tabDocs: 'Docs',
    loadMore: 'Load more',
    noMediaZip: 'This chat has no files. Export it “with media” (ZIP) to see photos, videos and audio here.',
    nothingHere: 'Nothing here yet.',
    toBottom: 'Go to the end',
    toTop: 'Go to the start',
    sMessages: 'Messages',
    sDays: 'Days of conversation',
    sActiveDays: 'days with messages',
    sWords: 'Words',
    sMedia: 'Media',
    sStreak: 'Longest streak',
    sStreakDays: '{n} days in a row',
    sBusiest: 'Busiest day',
    sPerPerson: 'Per person',
    sPerson: 'Person',
    sShare: '% of chat',
    sEmojis: 'Emojis',
    sLinks: 'Links',
    sStarts: 'Starts conversations',
    sReply: 'Reply time (median)',
    sTimeline: 'Messages per month',
    sHeatmap: 'When do you talk?',
    sHeatmapHint: 'Messages by weekday and hour',
    sByHour: 'By hour of day',
    sTopEmojis: 'Top emojis',
    sTopWords: 'Top words',
    sLongest: 'Longest message',
    sChars: '{n} characters',
    sCopy: 'Copy summary',
    sCopied: 'Summary copied',
    sOthers: 'Others',
    sTable: 'Show as table',
    weekdays: 'Mon,Tue,Wed,Thu,Fri,Sat,Sun',
    exportScope: 'What to export',
    exportAll: 'The whole chat',
    exportFiltered: 'Only filtered ({n} messages)',
    exportFormat: 'Format',
    fmtPdf: 'PDF (print)',
    fmtPdfHint: 'Opens the print dialog: choose “Save as PDF”.',
    fmtHtml: 'Web page (HTML)',
    fmtHtmlHint: 'A single file that opens in any browser.',
    fmtTxt: 'Clean text (TXT)',
    fmtCsv: 'Spreadsheet (CSV)',
    fmtJson: 'Data (JSON)',
    exportAnonNote: 'Anonymization is on: names and phone numbers will be hidden.',
    bigPrint: 'You are about to print {n} messages. It may take a while. Continue?',
    saveOnDevice: 'Save on this device',
    saveHint: 'Stored in your browser so you can reopen it later without picking the file again. It never leaves your device.',
    passwordOptional: 'Password (optional, encrypts the chat)',
    save: 'Save',
    saved: 'Chat saved',
    saveError: 'Could not save (out of space?).',
    enterPassword: 'This chat is encrypted. Enter the password:',
    wrongPassword: 'Wrong password.',
    alreadySaved: 'This chat is already saved.',
    shortcuts: 'Shortcuts: Ctrl+F search · Enter / Shift+Enter next / previous · Esc close',
  },
};

export const LANGS = { es: 'Español', en: 'English' };

let lang = (() => {
  const saved = typeof localStorage !== 'undefined' && localStorage.getItem('wcv.lang');
  if (saved && STRINGS[saved]) return saved;
  const nav = (typeof navigator !== 'undefined' && navigator.language) || 'en';
  return nav.toLowerCase().startsWith('es') ? 'es' : 'en';
})();

export function getLang() {
  return lang;
}

export function setLang(l) {
  if (!STRINGS[l]) return;
  lang = l;
  localStorage.setItem('wcv.lang', l);
  document.documentElement.lang = l;
}

export function t(key, vars) {
  let s = STRINGS[lang][key] ?? STRINGS.en[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  return s;
}

/** Apply translations to elements with data-i18n / data-i18n-attr. */
export function translateDom(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-attr]')) {
    for (const pair of el.dataset.i18nAttr.split(';')) {
      const [attr, key] = pair.split(':');
      el.setAttribute(attr, t(key));
    }
  }
}

// ---- Locale-aware formatting --------------------------------------------------
const cache = new Map();
function fmt(key, opts) {
  const k = lang + key;
  if (!cache.has(k)) cache.set(k, new Intl.DateTimeFormat(lang, opts));
  return cache.get(k);
}
export const fmtTime = (ts) => fmt('time', { hour: '2-digit', minute: '2-digit' }).format(ts);
export const fmtDate = (ts) => fmt('date', { day: 'numeric', month: 'long', year: 'numeric' }).format(ts);
export const fmtDateShort = (ts) => fmt('dshort', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(ts);
export const fmtDateTime = (ts) => fmt('dt', { dateStyle: 'medium', timeStyle: 'short' }).format(ts);
export const fmtMonth = (ts) => fmt('month', { month: 'short', year: 'numeric' }).format(ts);
export const fmtWeekdayDate = (ts) => fmt('wdd', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(ts);
export const fmtNumber = (n) => new Intl.NumberFormat(lang).format(n);

export function fmtDuration(ms) {
  if (ms == null) return '—';
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  const h = ms / 3600000;
  if (h < 24) return `${h.toFixed(h < 10 ? 1 : 0)} h`;
  return `${(h / 24).toFixed(1)} d`;
}

export function fmtBytes(n) {
  if (n < 1024) return `${n} B`;
  const u = ['KB', 'MB', 'GB'];
  let i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < u.length - 1);
  return `${n.toFixed(n < 10 ? 1 : 0)} ${u[i]}`;
}

/** "Hoy", "Ayer" or the full date. */
export function fmtDayLabel(ts) {
  const d = new Date(ts);
  const today = new Date();
  const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(today) - start(d)) / 86400000);
  if (diff === 0) return t('today');
  if (diff === 1) return t('yesterday');
  return fmtDate(ts);
}
