import { useState } from 'react'
import { Download, Film, Loader2, PlayCircle } from 'lucide-react'
import { clearVideoJob, deleteVideo, fmtMB, startVideo, useVideoJob, useVideoUrl, useWirToken, wirConnect } from '../lib/video'

const STAGE: Record<string, string> = {
  start: 'Zlecam pobranie…', kolejka: 'Czekam w kolejce Wiru…', pobieranie: 'Wir pobiera film…', obrobka: 'Przerabiam film dla telefonu…', przesyl: 'Zapisuję film w telefonie…',
}

/** Film przepisu: odtwarzacz, gdy film jest w telefonie; inaczej „Obejrzyj film” (link) i „Pobierz do aplikacji” (przez Wir). */
export function VideoPanel({ rid, src, poster }: { rid: string; src: string; poster?: string | null }) {
  const { url, meta } = useVideoUrl(rid)
  const job = useVideoJob(rid)
  const token = useWirToken()
  const [ask, setAsk] = useState(false)
  const [pass, setPass] = useState('')
  const [connErr, setConnErr] = useState('')
  const [connecting, setConnecting] = useState(false)
  const needAuth = ask || job?.size === -1

  const download = () => { if (!token) { setAsk(true); return } clearVideoJob(rid); startVideo(rid, src) }
  const connect = async () => {
    setConnErr(''); setConnecting(true)
    try { await wirConnect(pass); setPass(''); setAsk(false); clearVideoJob(rid); startVideo(rid, src) } catch (e: any) { setConnErr(e.message || 'Nie udało się połączyć.') }
    setConnecting(false)
  }

  if (meta) return (
    <div className="vidbox">
      {url ? <video src={url} controls playsInline preload="metadata" poster={poster ?? undefined} /> : <div className="vidph"><Loader2 className="spin" size={22} /></div>}
      <div className="vidrow">
        <span><Film size={15} /> Film w telefonie · {fmtMB(meta.size)}</span>
        <button className="link" onClick={() => { if (confirm('Usunąć film z telefonu? Przepis zostaje, film możesz pobrać ponownie.')) deleteVideo(rid) }}>Usuń film</button>
      </div>
    </div>
  )
  if (job && job.stage !== 'blad') return (
    <div className="loadbox vidload">
      <Loader2 className="spin" size={22} />
      <div><b>{STAGE[job.stage]}{job.pct > 0 && job.stage !== 'obrobka' ? ` ${job.pct}%` : ''}</b>
        <small>{job.stage === 'przesyl' && job.size ? `Rozmiar: ${fmtMB(job.size)}. ` : ''}Możesz w tym czasie korzystać z aplikacji.</small>
        <div className="progress"><div style={{ width: `${job.stage === 'przesyl' ? job.pct : job.stage === 'obrobka' ? 100 : job.pct}%` }} /></div>
      </div>
    </div>
  )
  return (
    <div className="vidactions">
      <div className="row2">
        <a className="btn ghost" href={src} target="_blank" rel="noreferrer"><PlayCircle size={17} /> Obejrzyj film</a>
        <button className="btn gold" onClick={download}><Download size={17} /> Pobierz film</button>
      </div>
      {job?.stage === 'blad' && !needAuth && <p className="errnote">{job.err}</p>}
      {needAuth && (
        <div className="wirbox">
          <p><b>Filmy pobiera Twój Wir.</b> Wpisz hasło do Wiru – raz na tym urządzeniu. Film zapisze się w telefonie, a z serwera od razu zniknie.</p>
          <input className="urlin" type="password" placeholder="Hasło do Wiru" value={pass} onChange={e => setPass(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && pass) connect() }} autoComplete="current-password" />
          {connErr && <p className="errnote">{connErr}</p>}
          <button className="btn gold wide" disabled={!pass || connecting} onClick={connect}>{connecting ? <Loader2 className="spin" size={18} /> : <Download size={18} />} Połącz i pobierz film</button>
        </div>
      )}
    </div>
  )
}
