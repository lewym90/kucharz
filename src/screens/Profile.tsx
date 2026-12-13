import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Upload, ChevronRight, Info, FileText } from 'lucide-react'
import { exportBackup, importBackup, getSetting, setSetting } from '../lib/db'
import { todayLocal } from '../lib/format'
import { DEFAULT_IMPORT_URL, pingServer } from '../lib/mine'
import { SyncPanel } from '../components/SyncPanel'
import { VideoSettings } from '../components/VideoSettings'
import { PageHero, UI } from '../components/Gold'

export default function Profile() {
  const file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')
  const [srv, setSrv] = useState(DEFAULT_IMPORT_URL)
  const [srvMsg, setSrvMsg] = useState('')
  useEffect(() => { getSetting('importUrl', DEFAULT_IMPORT_URL).then(setSrv) }, [])
  const testSrv = async () => { setSrvMsg('Sprawdzam…'); await setSetting('importUrl', srv.trim() || DEFAULT_IMPORT_URL); setSrvMsg((await pingServer()).msg) }
  const doExport = async () => {
    const name = `ksiazka-kucharska-kopia-${todayLocal()}.json`
    const blob = new Blob([await exportBackup()], { type: 'application/json' })
    // na iPhonie najpewniej działa arkusz „Udostępnij” (Zachowaj w Plikach, AirDrop, Mail); pobieranie pliku jako zapas
    const file = new File([blob], name, { type: 'application/json' })
    if ((navigator as any).canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Kopia Książki Kucharskiej' }); setMsg('Kopia gotowa.'); return } catch (e: any) { if (e?.name === 'AbortError') return }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob)
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    setMsg('Kopia zapisana.')
  }
  const doImport = async (f?: File) => {
    if (!f) return
    try { await importBackup(await f.text()); setMsg('Kopia wczytana i dołożona do danych na tym urządzeniu.') } catch (e: any) { setMsg('Błąd: ' + e.message) }
  }
  return (
    <div className="page">
      <PageHero title={<>Pro<em>fil</em></>} sub="Ustawienia, synchronizacja i kopie zapasowe." img={UI('h-profil.webp')} />
      <div className="list">
        <Link className="row" to="/plan"><span>Planer posiłków</span><ChevronRight size={18} /></Link>
        <Link className="row" to="/zakupy"><span>Lista zakupów</span><ChevronRight size={18} /></Link>
        <Link className="row" to="/zrodla"><span><FileText size={16} /> Źródła i licencje</span><ChevronRight size={18} /></Link>
      </div>
      <SyncPanel />
      <VideoSettings />
      <section className="section"><div className="section-h"><h2>Kopia zapasowa</h2></div>
        <p className="muted">Kopia do pliku: przepisy, zdjęcia, ulubione, oceny, notatki, plan, lista zakupów i lodówka. Wczytanie kopii dokłada jej zawartość do tego, co jest na urządzeniu – niczego nie kasuje.</p>
        <div className="actions"><button className="btn gold" onClick={doExport}><Download size={16} /> Eksportuj</button>
          <button className="btn ghost" onClick={() => file.current?.click()}><Upload size={16} /> Importuj</button></div>
        <input ref={file} type="file" accept="application/json" hidden onChange={e => doImport(e.target.files?.[0])} />
        {msg && <p className="muted">{msg}</p>}
      </section>
      <section className="section"><div className="section-h"><h2>Import przepisów z linku</h2></div>
        <p className="muted small">Adres serwera, który czyta linki (strony, Instagram, TikTok, Facebook, YouTube). Zmieniaj tylko po przeprowadzce serwera.</p>
        <input className="urlin" value={srv} onChange={e => setSrv(e.target.value)} autoCapitalize="none" autoCorrect="off" />
        <button className="btn ghost wide" onClick={testSrv}>Zapisz i sprawdź połączenie</button>
        {srvMsg && <p className="muted">{srvMsg}</p>}</section>
      <section className="section"><div className="section-h"><h2>O aplikacji</h2></div>
        <div className="verline"><span>Wersja</span><b>{__APP_VERSION__}</b></div>
        <button className="btn ghost" style={{ marginTop: 8 }} onClick={async () => {
          try { const regs = await navigator.serviceWorker?.getRegistrations(); for (const r of regs ?? []) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k) } catch {}
          location.reload()
        }}>Wymuś aktualizację aplikacji</button>
        <div className="verline"><span>Zbudowana</span><b>{__BUILD__}</b></div>
        <p className="muted"><Info size={14} /> Książka Kucharska działa offline, bez kont, bez reklam i bez sztucznej inteligencji w czasie działania. Dane są na Twoim urządzeniu, a jeśli włączysz synchronizację – także na Twoim serwerze, wspólne dla połączonych urządzeń.</p></section>
    </div>
  )
}
