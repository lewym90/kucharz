import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSetting, setSetting } from './db'

/** Filmy do przepisów: pobiera je Wir (lewym90/wir – ten sam serwer, yt-dlp, ciasteczka, przeróbka na MP4 H.264 dla iPhone'a),
 *  aplikacja ściąga gotowy plik do pamięci telefonu i od razu kasuje go z serwera. Filmy nie idą do synchronizacji ani kopii. */
export const WIR_DEFAULT = 'https://188-68-247-201.sslip.io/wir-api'
const QUALITY = '720' // wystarczy na telefon, a zajmuje kilka razy mniej niż 1080p
const MAX_BYTES = 600e6 // większy plik może przepełnić pamięć telefonu przy zapisie (długie filmy z YouTube)

export const isVideoSrc = (src: string) =>
  /^https?:\/\/([\w-]+\.)*(youtube\.com|youtu\.be|tiktok\.com|instagram\.com|facebook\.com|fb\.watch|vimeo\.com|x\.com|twitter\.com|reddit\.com|dailymotion\.com)\//i.test(src || '')

const wirBase = async () => ((await getSetting<string>('wirUrl', '')) || WIR_DEFAULT).replace(/\/+$/, '')
export const wirToken = () => getSetting<string>('wirToken', '')
export function useWirToken() { return useLiveQuery(async () => (await db.settings.get('wirToken'))?.v as string | undefined ?? '', []) }

async function wir(path: string, init: RequestInit = {}, token?: string) {
  const t = token ?? await wirToken()
  let res: Response
  try {
    res = await fetch((await wirBase()) + path, { ...init, headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}), ...(init.headers || {}) }, signal: AbortSignal.timeout(30000) })
  } catch { throw new Error('Brak połączenia z Wirem. Sprawdź internet i spróbuj ponownie.') }
  const j = await res.json().catch(() => ({}))
  if (res.status === 401 && path !== '/polacz') { await setSetting('wirToken', ''); throw Object.assign(new Error('Połączenie z Wirem wygasło – wpisz hasło jeszcze raz.'), { code: 'auth' }) }
  if (!res.ok) throw new Error(j.blad || `Wir odpowiedział błędem (${res.status}).`)
  return j
}

/** Jednorazowe połączenie tym samym hasłem co w aplikacji Wir. Hasła nie zapisujemy – tylko klucz urządzenia. */
export async function wirConnect(haslo: string) {
  const j = await wir('/polacz', { method: 'POST', body: JSON.stringify({ haslo, nazwa: 'Książka Kucharska' }) }, '')
  await setSetting('wirToken', j.token)
}
export async function wirDisconnect() {
  try { await wir('/wyloguj', { method: 'POST' }) } catch { /* i tak zapominamy */ }
  await setSetting('wirToken', '')
}

// ── pobieranie (jedno na przepis; działa w tle, gdy chodzisz po aplikacji) ──
export type VideoJob = { stage: 'start' | 'kolejka' | 'pobieranie' | 'obrobka' | 'przesyl' | 'blad'; pct: number; err?: string; size?: number }
const jobs = new Map<string, VideoJob>()
const subs = new Set<() => void>()
const emit = () => subs.forEach(f => f())
const set = (rid: string, j: VideoJob | null) => { if (j) jobs.set(rid, j); else jobs.delete(rid); emit() }
export function useVideoJob(rid: string) {
  const [, tick] = useState(0)
  useEffect(() => { const f = () => tick(x => x + 1); subs.add(f); return () => { subs.delete(f) } }, [])
  return jobs.get(rid) ?? null
}
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

export async function startVideo(rid: string, src: string) {
  if (jobs.has(rid) && jobs.get(rid)!.stage !== 'blad') return
  set(rid, { stage: 'start', pct: 0 })
  try {
    if (!(await wirToken())) throw Object.assign(new Error('Połącz aplikację z Wirem, żeby pobierać filmy.'), { code: 'auth' })
    let p = await wir('/pobrania', { method: 'POST', body: JSON.stringify({ url: src, tryb: 'wideo', jakosc: QUALITY }) })
    const t0 = Date.now()
    while (p.stan !== 'gotowe') {
      if (p.stan === 'blad' || p.stan === 'anulowane') throw new Error(p.blad || 'Wir nie dał rady pobrać tego filmu.')
      if (Date.now() - t0 > 25 * 60e3) throw new Error('Pobieranie trwa za długo. Spróbuj ponownie później.')
      set(rid, { stage: p.stan === 'obrobka' || p.etap === 'obrobka' ? 'obrobka' : p.stan === 'kolejka' ? 'kolejka' : 'pobieranie', pct: Math.round(p.postep ?? 0) })
      await sleep(1500)
      p = await wir('/pobrania/' + p.id)
    }
    if (p.rozmiar && p.rozmiar > MAX_BYTES) {
      wir('/pobrania/' + p.id, { method: 'DELETE' }).catch(() => {})
      throw new Error(`Ten film ma ${fmtMB(p.rozmiar)} – za dużo, żeby trzymać go w aplikacji. Obejrzyj go w serwisie przyciskiem „Obejrzyj film”.`)
    }
    // przesył gotowego pliku na telefon, z postępem
    set(rid, { stage: 'przesyl', pct: 0, size: p.rozmiar })
    const res = await fetch((await wirBase()) + p.plik_url)
    if (!res.ok || !res.body) throw new Error('Plik filmu wygasł na serwerze. Spróbuj ponownie.')
    const total = Number(res.headers.get('Content-Length')) || p.rozmiar || 0
    const reader = res.body.getReader(); const parts: Uint8Array[] = []; let got = 0, last = 0
    for (;;) {
      const { done, value } = await reader.read(); if (done) break
      parts.push(value); got += value.length
      if (total && Date.now() - last > 250) { last = Date.now(); set(rid, { stage: 'przesyl', pct: Math.round(got / total * 100), size: total }) }
    }
    const buf = await new Blob(parts as BlobPart[]).arrayBuffer() // ArrayBuffer, nie Blob – Safari potrafi zgubić Bloby z bazy po restarcie
    await db.transaction('rw', db.videos, db.vmeta, async () => {
      await db.videos.put({ id: rid, data: buf })
      await db.vmeta.put({ id: rid, mime: p.mime || 'video/mp4', size: buf.byteLength, w: p.szer ?? null, h: p.wys ?? null, dur: p.czas ?? null, src, at: Date.now() })
    })
    try { await (navigator.storage as any)?.persist?.() } catch { /* */ }
    wir('/pobrania/' + p.id, { method: 'DELETE' }).catch(() => {}) // film zostaje tylko w telefonie
    set(rid, null)
  } catch (e: any) {
    set(rid, { stage: 'blad', pct: 0, err: e.message || 'Nie udało się pobrać filmu.', ...(e.code === 'auth' ? { size: -1 } : {}) })
  }
}
export const clearVideoJob = (rid: string) => set(rid, null)

export const deleteVideo = (rid: string) => db.transaction('rw', db.videos, db.vmeta, async () => { await db.videos.delete(rid); await db.vmeta.delete(rid) })
export const deleteAllVideos = () => db.transaction('rw', db.videos, db.vmeta, async () => { await db.videos.clear(); await db.vmeta.clear() })

/** Adres do odtwarzacza z filmu zapisanego w telefonie (zwalniany po zamknięciu przepisu). */
export function useVideoUrl(rid: string) {
  const meta = useLiveQuery(() => db.vmeta.get(rid), [rid])
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!meta) { setUrl(null); return }
    let u: string | null = null, live = true
    db.videos.get(rid).then(v => { if (v && live) { u = URL.createObjectURL(new Blob([v.data], { type: meta.mime || 'video/mp4' })); setUrl(u) } })
    return () => { live = false; if (u) URL.revokeObjectURL(u) }
  }, [rid, meta?.at])
  return { url, meta: meta ?? null, loading: meta === undefined }
}
/** Ile filmów i ile miejsca zajmują (z lekkiej tabeli – bez wczytywania samych filmów). */
export function useVideoUsage() {
  return useLiveQuery(async () => {
    const all = await db.vmeta.toArray()
    return { n: all.length, b: all.reduce((a, v) => a + v.size, 0) }
  }, [])
}
export const fmtMB = (b: number) => (b >= 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' GB' : Math.max(1, Math.round(b / 1e6)) + ' MB')
