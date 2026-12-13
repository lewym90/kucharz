import { db, setSetting } from './db'
import { fold } from './keys'

// Pobieranie całych kanałów zostało wyłączone (decyzja właściciela, v0.11.1) – przepisy dodaje się pojedynczymi linkami.
// Zostaje: rozpoznawanie linków do kanałów (żeby podpowiedzieć, że trzeba wkleić link do jednego filmu)
// i usuwanie starych zakładek z przepisami pobranymi wcześniej z kanałów.
setSetting('channelJob', null).catch(() => {})

export const isChannelUrl = (u: string) => {
  const s = u.trim()
  return /youtube\.com\/(@[^/?#]+|channel\/[^/?#]+|c\/[^/?#]+|user\/[^/?#]+)(\/(videos|shorts|streams|featured))?\/?(\?.*)?$/i.test(s)
    || (/youtube\.com\/playlist\?/i.test(s) && /list=/.test(s))
    || /tiktok\.com\/@[^/?#]+\/?(\?.*)?$/i.test(s)
    || /instagram\.com\/(?!p\/|reel\/|reels\/|tv\/|stories\/|explore\/)[\w.]+\/?(\?.*)?$/i.test(s)
}

const SOCIAL = /(youtube\.com|youtu\.be|tiktok\.com|instagram\.com|facebook\.com|fb\.com|fb\.watch)/i
export const isFacebookProfile = (u: string) => /facebook\.com\/(?!share|watch|reel|groups\/[^/]+\/(posts|permalink)|[^/]+\/(posts|videos|photos)\/|story\.php|permalink\.php|photo)[\w.-]+\/?(\?.*)?$/i.test(u.trim())
export const isSocialSource = (url: string) => SOCIAL.test(url)

/** Usuwa zakładkę kanału: wszystkie jej przepisy, zdjęcia, oceny i wpisy w planie. */
export async function deleteChannel(key: string) {
  const ids = (await db.mine.filter(m => m.ch === key).toArray()).map(m => m.id)
  await db.transaction('rw', [db.mine, db.photos, db.thumbs, db.favs, db.ratings, db.hist, db.plan, db.colls, db.videos, db.vmeta], async () => {
    await db.mine.bulkDelete(ids); await db.photos.bulkDelete(ids); await db.thumbs.bulkDelete(ids)
    await db.videos.bulkDelete(ids); await db.vmeta.bulkDelete(ids)
    await db.favs.bulkDelete(ids); await db.ratings.bulkDelete(ids); await db.hist.bulkDelete(ids)
    await db.plan.filter(p => ids.includes(p.rid)).delete(); await db.colls.delete('ch:' + key)
  })
}

/** Na prośbę właściciela (27.11.2026): usuwa przepisy pobrane kiedyś z kanału „Policzona Szama” (były błędne).
 *  Rusza tylko przepisy z zakładki tego kanału (pole ch) – przepisy dodane pojedynczo i wbudowane zostają.
 *  Działa przy każdym starcie, więc posprząta też, gdy takie przepisy przyjdą z innego urządzenia przez synchronizację. */
const BANNED = ['policzonaszama']
const norm = (s: string) => fold(s).replace(/[^a-z0-9]/g, '')
export async function removeBannedChannels() {
  const colls = await db.colls.filter(c => c.id.startsWith('ch:')).toArray()
  const keys = new Set(colls.filter(c => BANNED.some(b => norm(`${c.name} ${c.url ?? ''} ${c.id}`).includes(b))).map(c => c.id.slice(3)))
  const known = new Set(colls.map(c => c.id.slice(3)))
  for (const m of await db.mine.filter(m => !!m.ch).toArray()) // zakładka bez opisu (np. niedosynchronizowana) – po kluczu albo hashtagu w tytule
    if (BANNED.some(b => norm(m.ch!).includes(b) || (!known.has(m.ch!) && norm(m.title).includes(b)))) keys.add(m.ch!)
  for (const k of keys) await deleteChannel(k)
  return keys.size
}
setTimeout(() => { removeBannedChannels().catch(() => {}) }, 1500)
