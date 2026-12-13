import { useState } from 'react'
import { Film, Loader2, Trash2 } from 'lucide-react'
import { deleteAllVideos, fmtMB, useVideoUsage, useWirToken, wirConnect, wirDisconnect } from '../lib/video'

/** Profil → Filmy z przepisów: połączenie z Wirem (raz na urządzeniu) i miejsce zajęte przez filmy w telefonie. */
export function VideoSettings() {
  const token = useWirToken()
  const use = useVideoUsage()
  const [pass, setPass] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const connect = async () => {
    setBusy(true); setMsg('')
    try { await wirConnect(pass); setPass(''); setMsg('Połączono z Wirem.') } catch (e: any) { setMsg(e.message || 'Nie udało się połączyć.') }
    setBusy(false)
  }
  return (
    <section className="section"><div className="section-h"><h2>Filmy z przepisów</h2></div>
      <p className="muted small">Przepisy dodane z filmu (YouTube, Instagram, TikTok, Facebook) mają przycisk „Pobierz do aplikacji”. Film pobiera Twój Wir w jakości 720p, zapisuje się tylko w tym telefonie i od razu znika z serwera. Filmy nie idą do synchronizacji ani do kopii zapasowej.</p>
      {token ? (
        <div className="verline"><span><Film size={15} /> Wir</span><b>połączony</b></div>
      ) : (
        <>
          <input className="urlin" type="password" placeholder="Hasło do Wiru" value={pass} onChange={e => setPass(e.target.value)} autoComplete="current-password" />
          <button className="btn gold wide" disabled={!pass || busy} onClick={connect}>{busy ? <Loader2 className="spin" size={18} /> : <Film size={18} />} Połącz z Wirem</button>
        </>
      )}
      <div className="verline"><span>Filmy w telefonie</span><b>{use ? (use.n ? `${use.n} · ${fmtMB(use.b)}` : 'brak') : '…'}</b></div>
      {!!use?.n && <button className="btn ghost wide" onClick={async () => { if (confirm(`Usunąć wszystkie filmy z telefonu (${fmtMB(use.b)})? Przepisy zostają, filmy można pobrać ponownie.`)) { await deleteAllVideos(); setMsg('Filmy usunięte.') } }}><Trash2 size={16} /> Usuń wszystkie filmy z telefonu</button>}
      {token && <button className="link" onClick={async () => { await wirDisconnect(); setMsg('Rozłączono z Wirem.') }}>Rozłącz z Wirem</button>}
      {msg && <p className="muted">{msg}</p>}
    </section>
  )
}
