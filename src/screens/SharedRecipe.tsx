import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, BookmarkPlus, Check, Clock, Copy, ExternalLink, Gauge, Lightbulb, Loader2, Minus, Plus, Users } from 'lucide-react'
import { DIFF, catLabel } from '../lib/types'
import { db } from '../lib/db'
import { fmtIng, fmtMin } from '../lib/format'
import { Shared, fetchShared, isIOS, isStandalone, saveShared, sharedMineId } from '../lib/share'
import { catImg } from '../components/RecipeCard'

/** Przepis otrzymany od kogoś: wygląda jak każdy przepis w aplikacji, plus przycisk „Dodaj do moich przepisów”. */
export default function SharedRecipe() {
  const { sid = '' } = useParams()
  const nav = useNavigate()
  const [data, setData] = useState<{ recipe: Shared; photo: string | null } | null>(null)
  const [err, setErr] = useState('')
  const [serv, setServ] = useState(2)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const mineId = sharedMineId(sid)
  const have = useLiveQuery(() => db.mine.get(mineId), [mineId])
  useEffect(() => {
    fetchShared(sid).then(d => { setData(d); setServ(d.recipe.serv || 2) }).catch(e => setErr(e.message || 'Nie udało się otworzyć przepisu.'))
  }, [sid])
  // iPhone: link otwiera się w Safari, a aplikacja z ekranu głównego ma osobną pamięć – tam trzeba wkleić link
  const safariOnIphone = isIOS() && !isStandalone()
  const add = async () => {
    if (!data) return
    setBusy(true)
    try { const id = await saveShared(sid, data.recipe, data.photo); nav(`/przepis/${encodeURIComponent(id)}`, { replace: true }) } catch (e: any) { setErr(e.message || 'Nie udało się zapisać przepisu.') }
    setBusy(false)
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(location.href); setCopied(true) } catch { /* */ }
  }
  const back = () => (window.history.length > 1 ? nav(-1) : nav('/'))
  if (err && !data) return (
    <div className="page"><button className="iconbtn glass" onClick={back} aria-label="Wróć"><ArrowLeft size={20} /></button>
      <p className="errnote">{err}</p><Link className="btn ghost wide" to="/">Przejdź do aplikacji</Link></div>
  )
  if (!data) return <div className="page"><div className="loadbox"><Loader2 className="spin" size={22} /><div><b>Otwieram przepis…</b></div></div></div>
  const r = data.recipe
  const f = serv / (r.serv || 1)
  return (
    <div className="page recipe">
      <div className={'rhead withphoto' + (data.photo ? '' : ' catph')}>
        <span className="rhead-img" style={{ backgroundImage: `url(${data.photo || catImg(r.cat)})` }} />
        <div className="rtop"><button className="iconbtn glass" onClick={back} aria-label="Wróć"><ArrowLeft size={20} /></button></div>
        <div className="rtitle">
          <span className="sharedlbl">Przepis udostępniony</span>
          <h1>{r.title}</h1>
          <div className="meta big">
            <span><Clock size={15} /> {fmtMin(r.min)}</span>
            {r.rest > 0 && <span>+ {fmtMin(r.rest)} odpoczynku</span>}
            <span><Gauge size={15} /> {DIFF[r.diff]}</span>
            <span>{catLabel(r.cat)}{r.cuisine ? ' · ' + r.cuisine : ''}</span>
          </div>
        </div>
      </div>
      {r.sum && <p className="lead">{r.sum}</p>}
      {r.tags.length > 0 && <div className="tags">{r.tags.map(t => <span key={t}>{t}</span>)}</div>}

      {have ? (
        <div className="sharedbox">
          <p><Check size={17} /> Ten przepis jest już w Twoich przepisach.</p>
          <Link className="btn gold wide" to={`/przepis/${encodeURIComponent(mineId)}`}>Otwórz w moich przepisach</Link>
        </div>
      ) : safariOnIphone ? (
        <div className="sharedbox">
          <p><b>Masz Książkę Kucharską na ekranie głównym?</b> Skopiuj link, otwórz aplikację i dodaj przepis: złoty przycisk na dole → „Z linku” → „Wklej ze schowka” → „Pobierz przepis”.</p>
          <button className="btn gold wide" onClick={copy}>{copied ? <><Check size={18} /> Skopiowano – otwórz aplikację</> : <><Copy size={18} /> Kopiuj link do aplikacji</>}</button>
          <button className="link" onClick={add} disabled={busy}>Nie mam aplikacji – zapisz przepis w tej przeglądarce</button>
        </div>
      ) : (
        <button className="btn gold wide" onClick={add} disabled={busy}>{busy ? <Loader2 className="spin" size={18} /> : <BookmarkPlus size={18} />} Dodaj do moich przepisów</button>
      )}
      {err && <p className="errnote">{err}</p>}

      <section className="section">
        <div className="section-h"><h2>Składniki</h2>
          <div className="stepper"><Users size={16} /><button onClick={() => setServ(s => Math.max(1, s - 1))} aria-label="Mniej porcji"><Minus size={16} /></button><b>{serv}</b><button onClick={() => setServ(s => s + 1)} aria-label="Więcej porcji"><Plus size={16} /></button></div>
        </div>
        <ul className="ings">{r.ing.map((i, ix) => (
          <li key={ix}><label><input type="checkbox" /><span className="in">{i.n}</span><span className="iq">{i.u === 'do smaku' || i.u === 'do podania' ? i.u : fmtIng(i.q, i.u, f)}</span></label></li>
        ))}</ul>
      </section>
      {r.steps.length > 0 && (
        <section className="section">
          <div className="section-h"><h2>Przygotowanie</h2></div>
          <ol className="steps">{r.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          {r.tip && <div className="tip"><Lightbulb size={18} /><p>{r.tip}</p></div>}
        </section>
      )}
      {/^https?:\/\//.test(r.src) && <p className="muted small"><a className="srclink" href={r.src} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Źródło przepisu</a></p>}
      {!have && !safariOnIphone && <button className="btn gold wide" onClick={add} disabled={busy}><BookmarkPlus size={18} /> Dodaj do moich przepisów</button>}
    </div>
  )
}
