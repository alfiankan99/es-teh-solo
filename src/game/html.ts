export const num = (v: number, digits = 0) => v.toLocaleString('id-ID', { maximumFractionDigits: digits })
export const cm = (m: number) => `${Math.round(m * 100)} cm`
export const btn = (act: string, text: string, cls = 'key', off = false) => `<button class="${cls}" data-act="${act}" ${off ? 'disabled' : ''}>${text}</button>`
/** Hides a panel. "Tutup" is only used for closing a shop. */
export const hide = (act: string, what: string) => `<button class="mini x" data-act="${act}" aria-label="Sembunyikan ${what}">×</button>`
export const row = (name: string, value: string, tone = '') => `<div class="row ${tone}"><span>${name}</span><b>${value}</b></div>`
