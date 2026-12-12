import { useState } from 'react'
import { supabase } from './lib/supabase'
import { useEvent } from './lib/event'
import { useUserId } from './lib/session'
import { deleteError } from './lib/db'
import { deleteImage, uploadFile, useImageUrl } from './lib/images'
import type { AgendaItem, FileRow } from './lib/types'
import { Button, Card, ErrorText, Sheet } from './ui'

const sizeLabel = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

/** Einzelne Datei als Link (signierte URL, da der Speicher privat ist) */
export function FileLink({ file, onEdit }: { file: FileRow; onEdit?: () => void }) {
  const url = useImageUrl(file.storage_path)
  const icon = file.mime === 'application/pdf' ? '📄' : '🖼️'
  return (
    <div className="flex items-center gap-2 py-2">
      <a href={url ?? undefined} target="_blank" rel="noreferrer" onClick={(e) => { e.stopPropagation(); if (!url) e.preventDefault() }}
        className="flex min-w-0 flex-1 items-center gap-2 text-baby-800">
        <span className="text-xl">{icon}</span>
        <span className="min-w-0">
          <span className="block truncate font-medium underline">{file.name}</span>
          <span className="text-xs text-gray-500">{sizeLabel(file.size)}</span>
        </span>
      </a>
      {onEdit && <button onClick={(e) => { e.stopPropagation(); onEdit() }} className="shrink-0 px-1 text-gray-500" aria-label={`${file.name} bearbeiten`}>✏️</button>}
    </div>
  )
}

/** Ablage für Tickets, Buchungsbestätigungen & Co. (oben auf der Ablauf-Seite) */
export function FilesSection({ files, agenda, onChange }: { files: FileRow[]; agenda: AgendaItem[]; onChange: () => void }) {
  const [open, setOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [editing, setEditing] = useState<FileRow | null>(null)
  const [error, setError] = useState('')
  const { event } = useEvent()
  const general = files.filter((f) => !f.agenda_id)

  async function add(list: FileList | null) {
    if (!list?.length) return
    setUploading(true); setError('')
    for (const file of Array.from(list)) {
      try {
        const up = await uploadFile(event.id, file)
        const { error } = await supabase.from('files').insert({
          event_id: event.id, storage_path: up.path, name: file.name.replace(/\.(heic|heif|png|webp)$/i, '.jpg').slice(0, 200) || 'Datei',
          mime: up.mime, size: up.size,
        })
        if (error) { await deleteImage(up.path); throw new Error(error.message) }
      } catch (e) {
        setError(`${file.name}: ${(e as Error).message}`)
      }
    }
    setUploading(false)
    setOpen(true)
    onChange()
  }

  return (
    <Card className="mb-4">
      <button className="flex w-full items-center justify-between text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="font-semibold">📎 Tickets & Dateien</span>
        <span className="text-sm text-baby-700">{files.length ? `${files.length} ${files.length === 1 ? 'Datei' : 'Dateien'}` : 'leer'} {open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div className="mt-2">
          {files.length === 0 && <p className="text-sm text-gray-600">Buchungsbestätigungen, Tickets, Reservierungen – alles an einem Ort. Fotos oder PDFs bis 10 MB.</p>}
          <div className="divide-y divide-baby-50">
            {general.map((f) => <FileLink key={f.id} file={f} onEdit={() => setEditing(f)} />)}
          </div>
          {files.length > general.length && (
            <p className="mt-1 text-xs text-gray-500">{files.length - general.length} weitere {files.length - general.length === 1 ? 'Datei hängt' : 'Dateien hängen'} direkt an Programmpunkten.</p>
          )}
        </div>
      )}
      <label className={`mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-baby-50 py-2.5 text-sm font-medium text-baby-800 ring-1 ring-baby-200 ${uploading ? 'opacity-50' : ''}`}>
        {uploading ? 'Lädt hoch …' : '+ Datei hinzufügen'}
        <input type="file" multiple accept="image/*,application/pdf,.pdf" className="hidden" disabled={uploading}
          onChange={(e) => { add(e.target.files); e.target.value = '' }} />
      </label>
      <ErrorText>{error}</ErrorText>
      {editing && <FileSheet file={editing} agenda={agenda} onClose={() => setEditing(null)} onChange={onChange} />}
    </Card>
  )
}

/** Datei umbenennen, einem Programmpunkt zuordnen oder löschen */
export function FileSheet({ file, agenda, onClose, onChange }: { file: FileRow; agenda: AgendaItem[]; onClose: () => void; onChange: () => void }) {
  const { isOrganizer, name } = useEvent()
  const userId = useUserId()
  const [title, setTitle] = useState(file.name)
  const [agendaId, setAgendaId] = useState(file.agenda_id ?? '')
  const [error, setError] = useState('')
  const canEdit = file.created_by === userId || isOrganizer

  async function save() {
    const { data, error } = await supabase.from('files').update({ name: title.trim() || file.name, agenda_id: agendaId || null }).eq('id', file.id).select('id')
    if (error) { setError(error.message); return }
    if (!data?.length) { setError('Ändern darf nur, wer die Datei hochgeladen hat, oder die Orga.'); return }
    onChange(); onClose()
  }
  async function del() {
    if (!confirm(`„${file.name}“ löschen?`)) return
    const err = deleteError(await supabase.from('files').delete().eq('id', file.id).select('id'))
    if (err) { setError(err); return }
    await deleteImage(file.storage_path)
    onChange(); onClose()
  }

  return (
    <Sheet open onClose={onClose} title="Datei">
      <div className="space-y-3">
        <FileLink file={file} />
        <p className="text-xs text-gray-500">Hochgeladen von {name(file.created_by)}</p>
        {canEdit ? (
          <>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-gray-700">Name</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200}
                className="w-full rounded-xl border border-baby-200 bg-white px-3 py-2.5 text-base outline-none focus:border-baby-500" />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-gray-700">Gehört zu</span>
              <select value={agendaId} onChange={(e) => setAgendaId(e.target.value)} className="w-full rounded-xl border border-baby-200 bg-white px-3 py-2.5 text-base">
                <option value="">Allgemein</option>
                {agenda.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
              </select>
            </label>
            <Button className="w-full" onClick={save}>Speichern</Button>
            <Button variant="danger" className="w-full" onClick={del}>Löschen</Button>
          </>
        ) : <p className="text-sm text-gray-600">Ändern kann nur, wer die Datei hochgeladen hat, oder die Orga.</p>}
        <ErrorText>{error}</ErrorText>
      </div>
    </Sheet>
  )
}
