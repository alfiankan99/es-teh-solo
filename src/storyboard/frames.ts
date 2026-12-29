import { city, type City } from './city.ts'
import { street, type Stage } from './street.ts'

type V = [number, number, number]
export interface Frame {
  part: string; title: string; note: string; why: string
  make: () => Stage | City
  /** Camera path: it glides from the first point to the second and back. */
  from: V; to: V; look: V
  hud: string
  says?: [anchor: string, text: string][]
  split?: [without: number, with_: number]
  shake?: boolean
}

const icon = (n: string) => `<img data-icon="${n}" alt="">`
const chip = (i: string, v: string, l: string) => `<div class="chip">${icon(i)}<div><b>${v}</b><small>${l}</small></div></div>`
const bar = (level: number, money: string, month: string, trust: number) => `<div class="hud-top"><div class="badge">${icon('mayor')}<span>${level}</span></div>${chip('coin', money, 'Kas kota')}${chip('calendar', month, 'Sebelum badai')}${chip('heart', `${trust}%`, 'Kepercayaan')}</div>`
const hand = (cards: [string, string, string, string?][]) => `<div class="hand">${cards.map(([i, n, p, on]) => `<div class="cardx ${on ?? ''}">${icon(i)}<b>${n}</b><span>${p}</span></div>`).join('')}</div>`
const next = (t = 'Mulai hari') => `<div class="round">${t}</div>`
const talk = (who: string, name: string, text: string, keys = '') => `<div class="talk">${icon(who)}<div><b>${name}</b><p>${text}</p>${keys}</div></div>`
const storm = (level: number, clock: string, siaga: number, h: number) => `<div class="hud-top"><div class="badge">${icon('mayor')}<span>${level}</span></div>${chip('cloud', clock, 'Badai berlangsung')}<div class="speed"><i class="pause"></i><i class="play on"></i><i class="fast"></i></div></div><div class="gauge s${siaga}"><div><i style="height:${h}%"></i></div><b>Siaga ${siaga}</b></div>`
const orders = (on = '') => `<div class="hand live">${[['pump', 'Kirim pompa'], ['boat', 'Kirim perahu'], ['gate', 'Pintu air'], ['siren', 'Sirene']].map(([i, n]) => `<div class="cardx ${n === on ? 'on' : ''}">${icon(i)}<b>${n}</b></div>`).join('')}</div>`

const wide = { from: [-26, 50, 66] as V, to: [22, 46, 68] as V, look: [0, 0, 2] as V }

export const frames: Frame[] = [
  { part: 'Opening', title: 'Title screen', make: () => city({ clouds: 6 }), from: [-46, 34, 52], to: [40, 30, 56], look: [0, 0, 0],
    hud: `<div class="logo"><h1>Siaga<br>Barat</h1><p>Selamatkan Jakarta Barat dari banjir</p><div class="keys"><span class="key big">Mulai</span><span class="key blue">Lanjutkan</span></div></div>`,
    note: 'West Jakarta as a living 3D model: real districts, rivers and main roads, with traffic moving on them.', why: 'It looks like a toy city you want to take care of, not a web map.' },
  { part: 'Opening', title: 'Meet the mayor', make: () => street({ actors: ['mayor', 'life'] }), from: [18, 5, 33], to: [13, 6, 35], look: [6, 1.3, 20],
    hud: talk('mayor', 'Anda, Wali Kota', 'Kota ini tanggung jawab saya sekarang. Lima musim hujan akan datang, dan setiap musim lebih berat.', '<span class="key">Mulai bekerja</span>'),
    note: 'You play as this 3D character, with the city and its people behind you.', why: 'The story is told by characters in the scene, not in pop-up windows.' },
  { part: 'Prepare', title: 'The city map', make: () => city({ clouds: 3, tint: { Cengkareng: 0xd9825f, Kalideres: 0xe3bf62, Tambora: 0xe3bf62 }, pins: [['Cengkareng', 'warn'], ['Tambora', 'warn'], ['Kembangan', 'work'], ['Palmerah', 'pump']] }), ...wide,
    hud: bar(1, 'Rp 120 M', '3 hari', 62) + hand([['pump', 'Pompa', '5 M'], ['excavator', 'Keruk', '15 M'], ['canal', 'Kanal', '90 M'], ['pumpHouse', 'Rumah pompa', '40 M'], ['officer', 'Aturan', 'Gratis'], ['bin', 'Kebersihan', '4 M']]) + next(),
    says: [['Cengkareng', 'Saluran tersumbat'], ['Tambora', 'Sampah menumpuk']],
    note: 'The main screen, fully 3D. Turn it, zoom it, and tap a district. Red districts are most at risk. Pick a card at the bottom to build.', why: 'Zooming in goes straight down to street level, as in the next frame.' },
  { part: 'Prepare', title: 'Street life', make: () => street({ actors: ['life'], crowd: 1.7, traffic: 1.2, trash: 40 }), from: [-20, 15, 33], to: [16, 12, 30], look: [0, 0, -12],
    hud: bar(1, 'Rp 120 M', '3 hari', 62) + `<div class="tag">Kedoya, Kebon Jeruk</div>`,
    note: 'Citizens walk, children play, a food cart sells, and cars, buses, angkot and motorbikes pass. Trash floats in the river.', why: 'What you see is the state of the city. A dirty river means the drains are clogging.' },
  { part: 'Prepare', title: 'Place a pump', make: () => street({ actors: ['ghost', 'life'], trash: 20 }), from: [-9, 13, 21], to: [15, 14, 20], look: [2, 0, -8],
    hud: bar(1, 'Rp 120 M', '3 hari', 62) + hand([['pump', 'Pompa', '5 M', 'on'], ['excavator', 'Keruk', '15 M'], ['canal', 'Kanal', '90 M'], ['pumpHouse', 'Rumah pompa', '40 M'], ['officer', 'Aturan', 'Gratis'], ['bin', 'Kebersihan', '4 M']]),
    says: [['ghost', 'Pasang di sini?']],
    note: 'Choose the pump card and a see-through model follows your finger. Green means it fits here.', why: 'You place things in the world yourself. There is no form to fill in.' },
  { part: 'Prepare', title: 'The pump arrives', make: () => street({ actors: ['crane', 'life'] }), from: [-10, 11, 17], to: [17, 10, 15], look: [1, 2.4, -7],
    hud: bar(1, 'Rp 115 M', '3 hari', 63) + `<div class="tag">Memasang pompa</div>`,
    note: 'A crane truck lifts the pump into place, workers guide it, and then water pours out of the pipe.', why: 'Everything you buy arrives with its own animation, which can be skipped.' },
  { part: 'Prepare', title: 'Dredge the river', make: () => street({ actors: ['dredge', 'life'], trash: 26, level: -2.6 }), from: [-15, 9, 21], to: [15, 11, 22], look: [0, 0, -1],
    hud: bar(2, 'Rp 195 M', '5 hari', 66) + `<div class="tag">Mengeruk Kali Pesanggrahan</div><div class="progress"><i></i></div>`,
    note: 'An excavator on a barge scoops up mud and loads it onto a truck. The pile grows as the river gets deeper.', why: 'The river really holds more water afterwards in the simulation.' },
  { part: 'Prepare', title: 'Dig a canal', make: () => street({ actors: ['canal'], level: -2.2 }), from: [-14, 21, 50], to: [30, 19, 47], look: [11, -1, 17],
    hud: bar(4, 'Rp 240 M', '9 hari', 68) + `<div class="tag">Menggali kanal baru</div><div class="progress"><i></i></div>`,
    note: 'Two excavators dig, trucks carry the soil away, and concrete walls go in. River water fills the finished part.', why: 'A canal is the biggest project in the game, so it should look like it.' },
  { part: 'Prepare', title: 'Catch people who litter', make: () => street({ actors: ['litter'], trash: 90, crowd: 0.7 }), from: [-5, 5, 6.5], to: [8, 6, 7], look: [1.2, 1.2, -8],
    hud: bar(2, 'Rp 189 M', '4 hari', 64) + `<div class="choices"><span class="key">Denda Rp 500 ribu</span><span class="key blue">Kerja bakti</span><span class="key grey">Beri peringatan</span></div>`,
    says: [['litter', 'Pak, dilarang buang sampah ke kali!']],
    note: 'A man throws a bag into the river and an officer catches him. You decide the punishment, and that becomes the city rule.', why: 'With bins nearby, as here, a fine feels fair. Without them you lose public trust.' },
  { part: 'Prepare', title: 'A factory pollutes', make: () => street({ actors: ['factory'], trash: 30 }), from: [2, 12, 25], to: [27, 13, 24], look: [15, 2, -14],
    hud: bar(2, 'Rp 180 M', '3 hari', 61) + `<div class="choices"><span class="key">Denda Rp 10 M</span><span class="key blue">Wajib bersihkan sungai</span><span class="key grey">Tutup pabrik</span></div>`,
    says: [['waste', 'Limbah pabrik!']],
    note: 'Dark waste runs from a hidden pipe while the factory keeps smoking. Each answer has a price.', why: 'Closing it cleans the river but costs 800 people their jobs.' },
  { part: 'Storm', title: 'Level 1: the first rain', make: () => street({ rain: 0.5, umbrellas: true, run: true, level: -0.7, trash: 60, speed: 0.6, actors: ['pumps'] }), from: [-14, 12, 27], to: [22, 11, 25], look: [4, 0, -11],
    hud: storm(1, 'Jam ke-1', 3, 48) + orders(),
    note: 'The sky darkens and people run or open umbrellas. The river climbs while your pumps work.', why: 'The gauge uses Jakarta\'s own Siaga levels. Siaga 1 is the worst.' },
  { part: 'Storm', title: 'Command the city', make: () => city({ rain: 0.55, clouds: 7, flood: 4.4, grow: true, convoy: true, tint: { Cengkareng: 0xd9825f }, pins: [['Cengkareng', 'warn'], ['Tambora', 'warn'], ['Palmerah', 'pump']] }), from: [-22, 40, 54], to: [14, 40, 56], look: [-2, 0, 2],
    hud: storm(2, 'Jam ke-9', 2, 70) + orders('Kirim pompa'), says: [['Cengkareng', 'Air 40 cm dan naik!']],
    note: 'Level 2, from above. Brown water spreads out of the rivers while your pump trucks drive to Cengkareng.', why: 'Trucks need real time to arrive, and flooded roads slow them down.' },
  { part: 'Storm', title: 'Level 3: a wave from upstream', make: () => street({ level: -1.6, wave: true, actors: ['life'], crowd: 1.2 }), from: [-22, 14, 28], to: [8, 13, 29], look: [-2, -2.5, 1],
    hud: storm(3, 'Jam ke-6', 1, 86) + talk('officer', 'Pos Depok', 'Gelombang air menuju kota Anda! Di sana tidak hujan, tapi sungai akan meluap.'),
    note: 'The sun is shining, but a wave from Bogor and Depok rolls down the river and over the promenade.', why: 'A surprise level. Only an early warning system gives people time to leave.' },
  { part: 'Storm', title: 'Level 4: storm and high tide', make: () => street({ level: -1.7, rain: 0.8, storm: true, night: true, actors: ['gate'], traffic: 0.5, speed: 0.7, crowd: 0.2, umbrellas: true }), from: [-21, 15, 31], to: [2, 17, 33], look: [7, 2, 0],
    hud: storm(4, 'Jam ke-20', 1, 90) + orders('Pintu air'), says: [['gate', 'Laut lebih tinggi dari sungai']],
    note: 'Night, lightning and a blackout on half the street. The tide gate holds back the sea while pumps lift river water over it.', why: 'Open the gate at the wrong moment and the sea comes in.' },
  { part: 'Storm', title: 'Level 5: rescue', make: () => street({ level: 1.25, rain: 1, storm: true, traffic: 0.8, speed: 0, crowd: 0, trash: 70, actors: ['rescue'] }), from: [-15, 7.5, 14], to: [9, 8, 13], look: [-1, 0.6, -7],
    hud: storm(5, 'Hari ke-3', 1, 98) + orders('Kirim perahu'), says: [['boat', 'Bertahan, kami datang!']], shake: true,
    note: 'The street is under water. Cars float, and families wait outside their homes while rescue boats collect them.', why: 'This flood cannot be stopped. You win by saving people and limiting the damage.' },
  { part: 'Result', title: 'Level passed', make: () => city({}), from: [-6, 58, 50], to: [6, 58, 50], look: [0, 0, 4], split: [6.4, 1.9],
    hud: `<div class="sides"><b>Tanpa Anda</b><b>Dengan Anda</b></div><div class="win"><div class="stars"><i class="on"></i><i class="on"></i><i></i></div><h2>Kota selamat!</h2><p>Kerusakan berkurang <b>68%</b>. Target 60%.</p><span class="key big">Level berikutnya</span></div>`,
    note: 'The same storm twice, side by side: the flood without your work on the left, and with it on the right.', why: 'This comparison decides whether you pass.' },
  { part: 'Result', title: 'Level failed', make: () => street({ level: 0.55, storm: false, rain: 0.12, traffic: 1, speed: 0, crowd: 0, trash: 120, actors: ['stranded'] }), from: [-12, 11, 22], to: [12, 9, 20], look: [0, 0, -11],
    hud: `<div class="win lose"><h2>Kota terendam</h2><p>Kerusakan hanya berkurang <b>37%</b>. Target 50%.</p><ul><li>${icon('excavator')}Lumpur Kali Pesanggrahan belum dikeruk</li><li>${icon('pump')}Pompa Cengkareng tersumbat sampah</li><li>${icon('siren')}Peringatan dini belum ada</li></ul><span class="key big">Coba lagi</span></div>`,
    note: 'Stuck traffic and people wading home. The game shows the three biggest reasons you failed.', why: 'You restart the level knowing what to do differently.' },
  { part: 'Result', title: 'The city stands', make: () => street({ dusk: true, crowd: 1.2, actors: ['cheer', 'cleanup'] }), from: [-14, 7, 34], to: [12, 9, 35], look: [0, 2, 6],
    hud: `<div class="end"><h2>Jakarta Barat bertahan</h2><div>${chip('boat', '18.400', 'warga selamat')}${chip('excavator', '21 km', 'sungai dikeruk')}${chip('heart', '71%', 'kepercayaan')}</div></div>`,
    note: 'Sunset after the last storm. Citizens and workers celebrate while others sweep the road.', why: 'The ending is about the people you protected.' },
]
