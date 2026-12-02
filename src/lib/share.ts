import type { Recipe } from './types'
import { db } from './db'
import { MINE_PREFIX, serverBase, toDraft, toRecipe } from './mine'
import { processPhoto, putPhoto } from './photos'

/** Przepis odebrany z linku (te same pola co Recipe, bez id). */
export type Shared = Omit<Recipe, 'id' | 'lic' | 'ing'> & { ing: { n: string; q: number | null; u: string | null }[]; rest: number }

/** Numer udostępnienia z linku: …/kucharz-import/p/<id> albo …#/udostepniony/<id>. */
export const shareIdFrom = (s: string) => s.trim().match(/(?:kucharz-import\/p\/|#\/udostepniony\/)([A-Za-z0-9]{4,20})/)?.[1] ?? null
export const sharedMineId = (sid: string) => MINE_PREFIX + 's-' + sid

async function call(path: string, init?: RequestInit) {
  const base = await serverBase()
  let res: Response
  try { res = await fetch(base + path, { ...init, signal: AbortSignal.timeout(40000) }) } catch {
    throw new Error('Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.')
  }
  const j = await res.json().catch(() => null)
  if (!res.ok || !j?.ok) throw new Error(j?.error || `Serwer odpowiedział błędem (${res.status}).`)
  return j
}

/** Wysyła przepis (ze zdjęciem, jeśli jest) na serwer i zwraca link z podglądem. Ten sam przepis = ten sam link. */
export async function createShareLink(r: Recipe): Promise<string> {
  const photo = (await db.photos.get(r.id))?.data ?? null
  const recipe = { ...r, tags: r.tags.filter(t => t !== 'signature') }
  const j = await call('/share', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ recipe, photo }) })
  return j.url as string
}

export async function fetchShared(sid: string): Promise<{ recipe: Shared; photo: string | null }> {
  const j = await call('/share/' + encodeURIComponent(sid))
  return { recipe: j.recipe, photo: j.photo ?? null }
}

/** Zapisuje odebrany przepis jako „mój” – tak samo jak każdy inny dodany przepis (składniki, tagi diety, zdjęcie). */
export async function saveShared(sid: string, s: Shared, photoUrl: string | null): Promise<string> {
  const id = sharedMineId(sid)
  const d = toDraft({ ...s, id, lic: 'moje', ing: s.ing.map(i => ({ ...i, k: '' })) } as Recipe)
  const r = toRecipe({ ...d, src: s.src || 'Przepis udostępniony' }, id)
  await db.mine.put({ ...r, rest: s.rest || 0, at: Date.now() })
  if (photoUrl) {
    try {
      const blob = await (await fetch(photoUrl)).blob()
      await putPhoto(id, await processPhoto(new File([blob], 'danie', { type: blob.type || 'image/jpeg' })))
    } catch { /* przepis zostaje bez zdjęcia */ }
  }
  return id
}

export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true
