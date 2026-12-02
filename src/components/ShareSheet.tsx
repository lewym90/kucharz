import { useEffect, useState } from 'react'
import { Check, Copy, Loader2, Send, X } from 'lucide-react'
import type { Recipe } from '../lib/types'
import { DIFF, catLabel } from '../lib/types'
import { fmtMin } from '../lib/format'
import { createShareLink } from '../lib/share'
import { catImg } from './RecipeCard'

/** Okienko „Udostępnij przepis”: najpierw link powstaje na serwerze, potem osobne dotknięcie „Wyślij”
 *  (iPhone pozwala otworzyć menu udostępniania tylko prosto z dotknięcia, nie po czekaniu na serwer). */
export function ShareSheet({ r, photo, onClose }: { r: Recipe; photo: string | null; onClose: () => void }) {
  const [url, setUrl] = useState('')
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)
  const make = () => { setErr(''); setUrl(''); createShareLink(r).then(setUrl).catch(e => setErr(e.message || 'Nie udało się przygotować linku.')) }
  useEffect(make, [r.id])
  const text = `${r.title} – przepis z Książki Kucharskiej`
  const send = async () => {
    try { await navigator.share({ title: r.title, text, url }) } catch { /* zamknięte menu udostępniania */ }
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2500) } catch { setErr('Nie mogę skopiować. Przytrzymaj link poniżej i wybierz „Kopiuj”.') }
  }
  return (
    <div className="modal" onClick={onClose}>
      <div className="sheet sharesheet" onClick={e => e.stopPropagation()}>
        <div className="sheet-h"><h2>Udostępnij przepis</h2><button className="iconbtn" onClick={onClose} aria-label="Zamknij"><X size={20} /></button></div>
        <div className="sharecard">
          <span className="sharecard-img" style={{ backgroundImage: `url(${photo || catImg(r.cat)})` }} />
          <div className="sharecard-body">
            <span className="catlbl">{catLabel(r.cat)}</span>
            <b>{r.title}</b>
            <small>{fmtMin(r.min)} · {DIFF[r.diff]} · {r.ing.length} składników</small>
          </div>
        </div>
        <p className="muted small">Odbiorca zobaczy przepis w takim samym wyglądzie jak w aplikacji – ze zdjęciem, składnikami i krokami. Jeśli ma Książkę Kucharską, doda go do siebie jednym dotknięciem.</p>
        {err ? <><p className="errnote">{err}</p><button className="btn ghost wide" onClick={make}>Spróbuj ponownie</button></>
          : !url ? <div className="loadbox"><Loader2 className="spin" size={22} /><div><b>Przygotowuję link…</b><small>Kilka sekund.</small></div></div>
          : <>
            {'share' in navigator && <button className="btn gold wide" onClick={send}><Send size={18} /> Wyślij</button>}
            <button className="btn ghost wide" onClick={copy}>{copied ? <><Check size={18} /> Skopiowano</> : <><Copy size={18} /> Kopiuj link</>}</button>
            <p className="sharelink">{url}</p>
          </>}
      </div>
    </div>
  )
}
