import { btn, hide, num, row } from './html.ts'
import * as M from './model.ts'
import * as G from './shop.ts'
import { dayName, type Day } from './weather.ts'

// The pages of the iPad. They only read the game; every button is handled in main.ts.
export type Tab = 'news' | 'booth' | 'stock' | 'promo' | 'money' | 'sky'
const TABS: [Tab, string][] = [['news', 'Laporan'], ['booth', 'Booth'], ['stock', 'Pemasok'], ['promo', 'Promosi'], ['money', 'Keuangan'], ['sky', 'Cuaca']]
export interface Cart { supplier: number; items: G.Stock }
export interface Look { tab: Tab; spot: number; cart: Cart; sure: string }
export const clock = (t: number) => { const m = Math.floor(t / 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}.${String(m % 60).padStart(2, '0')}` }
const when = (g: G.Game, t: number) => `${['', 'besok '][Math.floor(t / 86400) - Math.floor(g.t / 86400)] ?? 'lusa '}${clock(t)}`
/** A length of time in words. */
export const lasts = (s: number) => { const v = Math.round(s); return v < 60 ? `${v} detik` : `${Math.floor(v / 60)} mnt${v % 60 ? ` ${v % 60} dtk` : ''}` }
const NAMES: Record<G.Item, string> = { teh: 'Teh', gula: 'Gula', es: 'Es batu', cup: 'Cup dan sedotan' }
const mark = (text: string, tone = 'ok') => `<em class="${tone}">${text}</em>`
export const stars = (v: number) => `${num(v, 1)} ★`
export const bar = (part: number, tone = 'water') => `<div class="bar"><i class="${tone}" style="width:${Math.max(0, Math.min(100, part * 100))}%"></i></div>`
const tone = (v: number, low: number, mid: number) => (v < low ? 'bad' : v < mid ? 'warn' : 'ok')
/** How crowded a kind of place is, hour by hour. */
export function rush(kind: string, now = -1) {
  const list = G.KINDS[kind].hours, most = Math.max(...list)
  return `<div class="rush" role="img" aria-label="Jam ramai: ${list.map((v, i) => (v > most * 0.75 ? `${i + G.OPEN}.00` : '')).filter(Boolean).join(', ')}">${list.map((v, i) => `<i class="${i + G.OPEN === now ? 'now' : ''}" style="height:${(v / most) * 100}%"></i>`).join('')}</div><div class="hours"><span>7</span><span>12</span><span>17</span><span>21</span></div>`
}

const news = (g: G.Game) => g.news.map((n) => `<article><h3>${n.title}${n.seen ? '' : mark('Baru', n.tone || 'warn')}</h3><small>${dayName(Math.floor(n.t / 86400))}, pukul ${clock(n.t)}</small><p>${n.text}</p>${n.spot !== undefined && G.boothAt(g, n.spot) ? btn(`see:${n.spot}`, 'Lihat booth', 'mini') : ''}</article>`).join('') || '<p>Belum ada laporan.</p>'

function booth(g: G.Game, b: G.Booth, look: Look) {
  const level = G.LEVELS[b.level], next = G.LEVELS[b.level + 1], why = G.problem(g, b), me = g.me === b.spot, spot = G.SPOTS[b.spot]
  return `<article><h3>${level.name}${mark(why || (G.openHour(g.t) ? 'Buka' : `Buka pukul ${G.opens(b)}`), why === G.RESTING ? 'warn' : why ? 'bad' : 'ok')}</h3>
    ${row('Penilaian pembeli', stars(b.rating), b.rating < 3 ? 'bad' : '')}${row('Terjual hari ini', `${num(b.today.cups)} cup`)}${row('Pulang tanpa membeli', `${num(b.today.lost)} orang`, b.today.lost > 10 ? 'bad' : '')}${row('Pergi karena antre lama', `${num(b.today.left)} orang`, b.today.left > Math.max(4, b.today.cups * 0.08) ? 'bad' : '')}${row('Terjual sejak buka', `${num(b.cups)} cup`)}
    ${row('Waktu melayani', `${lasts(G.serving(g, b))} per cup`)}${row('Sewa berikutnya', `${G.rp(G.rentOf(b))}, ${dayName(Math.floor(b.rentDue / 86400))}`)}
    <div class="step"><span>Harga per cup</span>${btn(`price:${b.spot}:-500`, '−', 'mini')}<b>${G.rp(b.price)}</b>${btn(`price:${b.spot}:500`, '+', 'mini')}</div>
    <p>${btn(`shut:${b.spot}`, b.closed ? 'Buka toko' : 'Tutup toko', 'mini')}</p></article>
  <article><h3>Orang</h3>${row('Anda', me ? 'Menjaga booth ini' : g.me < 0 ? 'Tidak menjaga booth' : `Di ${G.SPOTS[g.me].name}`)}${row('Karyawan', b.hired ? 'Ada' : 'Belum ada')}${row('Gaji karyawan', `${G.rp(level.wage)} per hari`)}
    <p>Sendiri, satu cup selesai dalam ${lasts(G.serving(g, b, false))}. Berdua ${lasts(G.serving(g, b, true))}.</p><p>${btn(`hire:${b.spot}`, b.hired ? 'Berhentikan karyawan' : 'Pekerjakan karyawan', 'mini')} ${me ? '' : btn(`me:${b.spot}`, 'Saya jaga di sini', 'mini')}</p></article>
  <article><h3>Alat</h3>${b.tools.map((q, i) => `<div class="tool"><b>${G.TOOLS[i].name}</b>${q.broken ? mark(q.done ? `Selesai ${clock(q.done)}` : 'Rusak', q.done ? 'warn' : 'bad') : mark(q.wear < 0.5 ? 'Baik' : q.wear < 0.8 ? 'Mulai aus' : 'Aus, mudah rusak', tone(1 - q.wear, 0.2, 0.5))}<span>${q.broken && !q.done ? btn(`fix:${b.spot}:${i}:0`, `Perbaiki ${G.rp(G.TOOLS[i].repair)}`, 'mini') : ''} ${q.done || q.wear < 0.2 ? '' : btn(`fix:${b.spot}:${i}:1`, `Ganti baru ${G.rp(G.TOOLS[i].price)}`, 'mini')}</span></div>`).join('')}</article>
  <article><h3>Percepat pelayanan</h3>${G.GEAR.map((q, i) => `<div class="tool"><b>${q.name}</b>${b.gear[i] ? mark('Terpasang') : `<em class="plain">−${num((1 - q.time) * 100)}% waktu</em>`}<span>${b.gear[i] ? '' : btn(`equip:${b.spot}:${i}`, `Beli ${G.rp(q.price)}`, 'mini')}</span></div>`).join('')}<p>Antrean panjang membuat pembeli pergi, dan penilaian turun.</p></article>
  <article><h3>Buka tutup otomatis${b.keeper ? mark('Terpasang') : ''}</h3>${b.keeper ? `${(['open', 'close'] as const).map((k) => `<div class="step"><span>${k === 'open' ? 'Buka' : 'Tutup'}</span>${btn(`hours:${b.spot}:${k}:-1`, '−', 'mini')}<b>${clock(b.keeper![k] * 3600)}</b>${btn(`hours:${b.spot}:${k}:1`, '+', 'mini')}</div>`).join('')}<p>Booth juga tutup saat bahan habis, dan buka lagi saat bahan datang.</p>` : `<p>Booth buka dan tutup sendiri pada jam yang Anda pilih. Saat bahan habis booth ikut tutup, jadi pembeli tidak kecewa.</p><p>${btn(`keeper:${b.spot}`, `Beli ${G.rp(G.KEEPER)}`, 'mini')}</p>`}</article>
  <article><h3>Kembangkan</h3>${next ? `<p><b>${next.name}</b>, ${G.rp(next.price)}. Lebih menarik, melayani lebih cepat (${lasts(next.time)} per cup tanpa alat tambahan), menyimpan ${num(next.room)} porsi. Sewa jadi ${G.rp(spot.rent * next.rent)} per bulan. Tutup 1 hari untuk dibangun.</p>${b.level === 1 && !spot.dine ? '<p>Tempat ini terlalu kecil untuk dine-in.</p>' : `<p>${btn(`upgrade:${b.spot}`, `Bangun ${next.name.toLowerCase()}`, 'mini')}</p>`}` : '<p>Booth ini sudah paling besar.</p>'}
    <p>${btn(`sell:${b.spot}`, look.sure === `sell:${b.spot}` ? `Yakin? Jual ${G.rp(G.worth(b))}` : 'Jual booth ini', 'mini')}</p></article>`
}
function stock(g: G.Game, b: G.Booth, { cart }: Look) {
  const level = G.LEVELS[b.level], q = G.SUPPLIERS[cart.supplier], cost = G.orderCost(cart.supplier, cart.items)
  return `<article class="wide"><h3>Stok di ${G.nameOf(b)}<span>Cukup untuk ${num(G.portions(b))} cup</span></h3><table class="goods"><thead><tr><th>Bahan</th><th>Stok</th><th>Mutu</th><th>Harga</th><th>Pesan</th></tr></thead><tbody>
    ${G.ITEMS.map((k) => { const due = b.orders.filter((o) => o.items[k]), coming = due.reduce((a, o) => a + o.items[k], 0); return `<tr><th scope="row">${NAMES[k]}</th><td>${num(Math.floor(b.stock[k]))}${coming ? `<small>+${num(coming)}, datang ${when(g, Math.min(...due.map((o) => o.at)))}</small>` : ''}</td><td>${b.stock[k] >= 1 ? G.grade(b.quality[k]) : '–'}</td><td>${G.rp(G.COST[k] * q.price)}</td><td class="step">${btn(`add:${k}:-25`, '−', 'mini')}<b>${num(cart.items[k])}</b>${btn(`add:${k}:25`, '+', 'mini')}</td></tr>` }).join('')}</tbody></table>
    <p class="line">Isi sampai ${[50, 100, 200, 400, 800, 1600].filter((v) => v <= level.room).map((v) => btn(`fill:${v}`, `${v}`, 'mini')).join(' ')} porsi. Tempat simpan: ${num(level.room)}.${b.level ? ' Kulkas menjaga es.' : ' Es mencair dalam sehari.'}</p>
    <p class="line"><b>${cost ? G.rp(cost) : 'Belum ada pesanan'}</b>${cost ? ` termasuk ongkir ${G.rp(q.fee)}` : ''} ${btn('order', 'Pesan sekarang', 'key')}</p></article>
  <article><h3>Pilih pemasok</h3>${G.SUPPLIERS.map((s, i) => `<button class="pick" aria-pressed="${i === cart.supplier}" data-act="supplier:${i}"><b>${s.name}</b><small>${s.note}. Datang ${s.hours} jam, paling sedikit ${s.least} porsi.</small></button>`).join('')}</article>
  <article><h3>Jam antar es batu</h3><p>Pilih satu jam atau lebih, lalu es dibagi rata. Tanpa pilihan, es datang bersama bahan lain. Berlaku untuk pesanan berikutnya.</p><p class="line">${G.ICE_HOURS.map((h) => `<button class="mode" aria-pressed="${b.ice.includes(h)}" data-act="ice:${h}">${clock(h * 3600)}</button>`).join('')}</p></article>
  <article><h3>Pesanan harian</h3><p>Setiap pagi stok diisi sampai jumlah yang Anda pilih. Pemasok: ${G.SUPPLIERS[b.auto?.supplier ?? cart.supplier].name}.</p><p class="line">${[0, 100, 200, 400, 800, 1600].filter((v) => v <= level.room).map((v) => `<button class="mode" aria-pressed="${(b.auto?.amount ?? 0) === v}" data-act="auto:${v}">${v || 'Tidak'}</button>`).join('')}</p>
    ${[...b.orders].sort((x, y) => x.at - y.at).map((o) => row(`Datang ${when(g, o.at)}`, G.ITEMS.filter((k) => o.items[k]).map((k) => `${k} ${num(o.items[k])}`).join(', '))).join('')}</article>`
}
const promo = (g: G.Game, b: G.Booth) => `<article class="wide"><h3>Promosi untuk ${G.nameOf(b)}<span>${G.boost(g, b) > 0.01 ? `Pembeli +${num(G.boost(g, b) * 100)}% sekarang` : 'Belum ada promosi yang terasa'}</span></h3><p>Hasil promosi tidak pasti dan berkurang setiap hari. Penilaian booth ini ${stars(b.rating)}. Orang kurang percaya promosi dari booth dengan penilaian buruk.</p></article>
  ${G.PROMOS.map((q, i) => `<article><h3>${q.name}</h3>${row('Biaya', G.rp(q.price))}${row('Terasa', `sekitar ${q.days} hari`)}${row('Jangkauan', ['Pelanggan sekitar', 'Bisa ramai, bisa sepi', 'Luas'][i])}${b.tired[i] > 0.5 ? '<p>Orang masih ingat promosi yang lalu, jadi hasilnya lebih kecil.</p>' : ''}<p>${btn(`promo:${i}`, 'Pasang', 'mini')}</p></article>`).join('')}`

const NAME: Record<G.Line, string> = { jual: 'Penjualan', bahan: 'Bahan baku', gaji: 'Gaji', sewa: 'Sewa', promosi: 'Promosi', alat: 'Alat', booth: 'Booth', pinjaman: 'Pinjaman' }
function money(g: G.Game, look: Look) {
  const last = (n: number) => g.book.slice(-n), add = (n: number, k: G.Line) => last(n).reduce((a, p) => a + p[k], 0), made = (n: number) => last(n).reduce((a, p) => a + G.profit(p), 0)
  const days = last(14), first = g.book.length - days.length, most = Math.max(50000, ...days.map((p) => Math.abs(G.profit(p)))), W = 520, H = 170, step = (W - 20) / 14, mid = days.some((p) => G.profit(p) < 0) ? 80 : 135, scale = (mid - 22) / most
  const cell = (v: number) => `<td class="${v < 0 ? 'bad' : ''}">${v ? G.rp(v) : '–'}</td>`
  return `<article class="wide"><h3>Untung per hari, 14 hari terakhir<span>Tanpa biaya booth dan pinjaman</span></h3><svg class="profit" viewBox="0 0 ${W} ${H}" role="img" aria-label="Untung per hari: ${days.map((p) => G.rp(G.profit(p))).join(', ')}"><path class="grid" d="M10 ${mid}H${W - 10}"/>
    ${days.map((p, i) => { const v = G.profit(p), h = Math.min(Math.abs(v) * scale, v < 0 ? H - mid - 22 : 999), x = 10 + i * step; return `<g><title>${dayName(first + i)}: ${G.rp(v)}, ${p.cups} cup</title><rect class="hit" x="${x}" y="0" width="${step}" height="${H}"/><rect class="${v < 0 ? 'loss' : ''}" x="${x + 6}" y="${v < 0 ? mid : mid - h}" width="${step - 12}" height="${Math.max(1, h)}" rx="3"/>${i === days.length - 1 ? `<text x="${x + step / 2}" y="${v < 0 ? mid - 6 : mid - h - 6}" text-anchor="middle">${num(v / 1000)} rb</text>` : ''}<text x="${x + step / 2}" y="${H - 4}" text-anchor="middle">${dayName(first + i).replace(/^\S+ /, '').replace(/ .*/, '')}</text></g>` }).join('')}</svg></article>
  <article class="wide"><table><thead><tr><th></th><th>Hari ini</th><th>7 hari</th><th>30 hari</th></tr></thead><tbody>${G.LINES.map((k) => `<tr><th scope="row">${NAME[k]}</th>${[1, 7, 30].map((n) => cell(add(n, k))).join('')}</tr>`).join('')}<tr class="sum"><th scope="row">Untung usaha</th>${[1, 7, 30].map((n) => cell(made(n))).join('')}</tr></tbody></table></article>
  <article><h3>Pinjaman</h3>${g.debt ? `${row('Sisa pinjaman', G.rp(g.debt), 'bad')}<p>${G.SHARE * 100}% dari setiap penjualan dipakai untuk membayar. Jika uang habis lagi sebelum lunas, usaha bangkrut.</p>` : `<p>Anda bisa meminjam ${G.rp(G.LOAN)} dan mengembalikan ${G.rp(G.OWED)}. Jika uang habis lagi sebelum lunas, usaha bangkrut.</p><p>${btn('borrow', `Pinjam ${G.rp(G.LOAN)}`, 'mini')}</p>`}</article>
  <article><h3>Tujuan</h3>${G.GOALS.map(([id, name]) => row(name, g.goals.includes(id) ? 'Tercapai' : 'Belum', g.goals.includes(id) ? 'good' : '')).join('')}<p>${btn('new', look.sure === 'new' ? 'Yakin? Semua akan hilang' : 'Mulai baru', 'mini')}</p></article>`
}
function sky(g: G.Game, list: M.Outlook[], days: Day[]) {
  const now = Math.floor(g.t / 86400), line = (name: string, unit: string, cell: (d: M.Outlook, i: number) => string, bad = (_: M.Outlook) => false) => `<tr><th scope="row">${name}<small>${unit}</small></th>${list.map((d, i) => `<td class="${bad(d) ? 'bad' : ''}">${cell(d, i)}</td>`).join('')}</tr>`
  const most = Math.max(20, ...list.map((d) => d.high)), own = g.booths.filter((b) => G.SPOTS[b.spot].low), deep = (d: M.Outlook, i: number) => G.wetAt(G.SPOTS[i], (k) => d.deep[k])
  return `<table><thead><tr><th></th>${list.map((d, i) => `<th scope="col">${i ? dayName(now + i) : 'Hari ini'}<small>${M.rainClass(d.mid)}</small></th>`).join('')}</tr></thead><tbody>
    <tr class="rain" aria-hidden="true"><th></th>${list.map((d) => `<td><i style="height:${(d.high / most) * 100}%"></i></td>`).join('')}</tr>
    ${line('Suhu siang', '°C', (_, i) => { const v = days[now + i].hot + Math.sin(now * 7.7 + i * 31.1) * 0.25 * i; return i ? `${Math.floor(v - 0.3 * i)}–${Math.ceil(v + 0.3 * i)}` : num(v) })}${line('Hujan', 'mm', (d) => (d.high < 1 ? '0' : d.low === d.high ? String(d.low) : `${d.low}–${d.high}`), (d) => d.mid >= 50)}${line('Peluang hujan', '%', (d) => num(d.chance))}
    <tr class="part"><th colspan="8" scope="colgroup">Air di jalan paling rendah, cm</th></tr>${Object.keys(M.DISTRICTS).map((k) => line(k, '', (d) => num(d.deep[k] * 100), (d) => d.deep[k] > 0.1)).join('')}
    ${own.length ? `<tr class="part"><th colspan="8" scope="colgroup">Air di booth Anda, cm (tutup di atas 10 cm)</th></tr>${own.map((b) => line(G.nameOf(b), '', (d) => num(deep(d, b.spot) * 100), (d) => deep(d, b.spot) > 0.1)).join('')}` : ''}
  </tbody></table><p>Perkiraan bisa meleset. Makin jauh harinya, makin tidak pasti.</p>`
}

export function pad(g: G.Game, look: Look, list: M.Outlook[], days: Day[]) {
  const { tab } = look, b = G.boothAt(g, look.spot) ?? g.booths[0], own = tab === 'booth' || tab === 'stock' || tab === 'promo'
  const body = own && !b ? '<p>Anda belum punya booth. Pilih tempat di peta dulu.</p>' : { news: () => news(g), booth: () => booth(g, b, look), stock: () => stock(g, b, look), promo: () => promo(g, b), money: () => money(g, look), sky: () => sky(g, list, days) }[tab]()
  return `<header><h2>Es Teh Solo</h2><span>${dayName(Math.floor(g.t / 86400))}, pukul ${clock(g.t)}</span><b class="cash">${G.rp(g.money)}</b>${hide('pad', 'iPad')}</header><nav>${TABS.map(([id, name]) => `<button class="mode" aria-pressed="${id === tab}" data-act="tab:${id}">${name}</button>`).join('')}</nav>
  ${own && g.booths.length > 1 ? `<nav class="which" aria-label="Pilih booth">${g.booths.map((x) => `<button class="mode" aria-pressed="${x === b}" data-act="pick:${x.spot}">${G.nameOf(x)}${['', G.RESTING].includes(G.problem(g, x)) ? '' : ' !'}</button>`).join('')}</nav>` : '<nav class="which" hidden></nav>'}
  <section class="${tab}" tabindex="0" aria-label="${TABS.find(([id]) => id === tab)![1]}">${body}</section><p class="answer" role="status"></p>`
}
