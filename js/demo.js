// Demo chats (fictional) and a synthetic generator for performance testing.

function stamp(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)}, ${p(d.getHours())}:${p(d.getMinutes())}`;
}

const SCRIPT = {
  es: {
    title: 'Viaje a la montaña',
    lines: [
      [null, 'Los mensajes y las llamadas están cifrados de extremo a extremo. Nadie fuera de este chat, ni siquiera WhatsApp, puede leerlos ni escucharlos.'],
      [null, 'Lucía creó el grupo "Viaje a la montaña 🏔️"'],
      [null, 'Lucía añadió a Marcos y a Sofía'],
      ['Lucía', '¡Hola a todos! Os he creado el grupo para organizar el viaje 🎒'],
      ['Marcos', '¡Por fin! 🙌'],
      ['Sofía', 'Qué ganas!! ¿Qué fechas teníais pensadas?'],
      ['Lucía', 'Había pensado del *14 al 16 de marzo*. ¿Os va bien?'],
      ['Marcos', 'A mí me va _perfecto_'],
      ['Sofía', 'Yo el viernes salgo tarde del trabajo, ~a las 6~ a las 7 😅'],
      ['Lucía', 'No pasa nada, salimos el viernes por la tarde'],
      ['Lucía', 'Mirad la casa rural que he encontrado: https://example.com/casa-rural-los-pinos'],
      ['Marcos', 'Ostras qué pasada\nTiene chimenea y todo 🔥\nY está al lado del sendero'],
      ['Sofía', '😍😍😍'],
      ['Lucía', 'POLL:\n¿Quién conduce a la ida?\nOPTION: Marcos (2 votes)\nOPTION: Lucía (1 vote)\nOPTION: Sofía (0 votes)'],
      ['Marcos', 'Vale, conduzco yo 🚗'],
      ['Sofía', '<Multimedia omitido>'],
      ['Sofía', 'La ruta que os decía, son 12 km'],
      ['Marcos', 'Se eliminó este mensaje'],
      ['Marcos', 'Llevo yo la tienda de campaña por si acaso <Se editó este mensaje.>'],
      ['Lucía', 'Lista de cosas:\n> botas\n> chubasquero\n> linterna\n> comida para el sábado'],
      ['Sofía', 'Yo llevo la comida. El código de la puerta es ```4821#```'],
      ['Lucía', 'audio omitido'],
      ['Marcos', 'jajaja vale, mañana lo hablamos'],
      ['Sofía', '¡Buenas noches! 🌙'],
      ['Lucía', '¡Ya estamos aquí! 🏔️'],
      ['Lucía', 'imagen omitida'],
      ['Marcos', 'Qué vistas!! 😍'],
      ['Sofía', 'Mejor viaje del año ❤️'],
      ['Marcos', '❤️'],
    ],
  },
  en: {
    title: 'Mountain trip',
    lines: [
      [null, 'Messages and calls are end-to-end encrypted. No one outside of this chat, not even WhatsApp, can read or listen to them.'],
      [null, 'Lucy created group "Mountain trip 🏔️"'],
      [null, 'Lucy added Mark and Sophie'],
      ['Lucy', 'Hi all! I made this group to plan the trip 🎒'],
      ['Mark', 'Finally! 🙌'],
      ['Sophie', 'Can\'t wait!! What dates were you thinking?'],
      ['Lucy', 'I was thinking *March 14 to 16*. Does that work?'],
      ['Mark', 'Works _perfectly_ for me'],
      ['Sophie', 'I finish work late on Friday, ~at 6~ at 7 😅'],
      ['Lucy', 'No problem, we leave Friday evening'],
      ['Lucy', 'Look at the cabin I found: https://example.com/pine-cabin'],
      ['Mark', 'Wow that\'s amazing\nIt has a fireplace 🔥\nAnd it\'s right by the trail'],
      ['Sophie', '😍😍😍'],
      ['Lucy', 'POLL:\nWho drives there?\nOPTION: Mark (2 votes)\nOPTION: Lucy (1 vote)\nOPTION: Sophie (0 votes)'],
      ['Mark', 'Ok, I\'ll drive 🚗'],
      ['Sophie', '<Media omitted>'],
      ['Sophie', 'The trail I mentioned, it\'s 12 km'],
      ['Mark', 'This message was deleted'],
      ['Mark', 'I\'ll bring the tent just in case <This message was edited>'],
      ['Lucy', 'Packing list:\n> boots\n> rain jacket\n> torch\n> food for Saturday'],
      ['Sophie', 'I\'ll bring food. The door code is ```4821#```'],
      ['Lucy', 'audio omitted'],
      ['Mark', 'haha ok, let\'s talk tomorrow'],
      ['Sophie', 'Good night! 🌙'],
      ['Lucy', 'We\'re here! 🏔️'],
      ['Lucy', 'image omitted'],
      ['Mark', 'What a view!! 😍'],
      ['Sophie', 'Best trip of the year ❤️'],
      ['Mark', '❤️'],
    ],
  },
};

export function demoChat(lang) {
  const s = SCRIPT[lang] || SCRIPT.en;
  const d = new Date(2025, 1, 20, 19, 2);
  const out = [];
  // Day breaks: group created (20 Feb), planning (21 Feb), packing (10 Mar), trip (14 Mar).
  const breaks = { 3: [2025, 1, 21, 18, 30], 15: [2025, 2, 10, 20, 5], 23: [2025, 2, 10, 23, 40], 24: [2025, 2, 14, 21, 15] };
  s.lines.forEach(([who, text], i) => {
    if (breaks[i]) d.setTime(new Date(...breaks[i]).getTime());
    else if (i) d.setTime(d.getTime() + 60000 * (1 + (i * 7) % 6));
    out.push(`${stamp(d)} - ${who ? `${who}: ` : ''}${text}`);
  });
  return { title: s.title, text: out.join('\n') };
}

/** Synthetic chat with `n` messages, for performance testing (?stress=200000). */
export function stressChat(n) {
  const people = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elena', 'Fabio', 'Gala', 'Hugo', 'Inés', 'Javier'];
  const words = 'hola qué tal bien genial mañana quedamos cine cena viaje foto risa *perfecto* _vale_ jajaja 😂 ❤️ 👍 trabajo casa playa montaña lluvia sol café https://example.com'.split(' ');
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const d = new Date(2016, 0, 1, 9, 0);
  const out = [];
  for (let i = 0; i < n; i++) {
    d.setTime(d.getTime() + Math.floor(rnd() * rnd() * 1.2 * 3600000) + 20000);
    const who = people[Math.floor(rnd() * rnd() * people.length)];
    const len = 1 + Math.floor(rnd() * rnd() * 40);
    const text = Array.from({ length: len }, () => words[Math.floor(rnd() * words.length)]).join(' ');
    out.push(`${stamp(d)} - ${who}: ${i % 97 === 0 ? 'imagen omitida' : text}`);
  }
  return { title: `Stress ${n}`, text: out.join('\n') };
}
