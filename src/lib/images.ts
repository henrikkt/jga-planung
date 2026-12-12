import { useEffect, useState } from 'react'
import { supabase } from './supabase'

const BUCKET = 'event-files'

/** Bild verkleinern (max. 1600 px, JPEG), damit der Speicher nicht vollläuft */
async function compress(file: File, maxSize = 1600, quality = 0.8): Promise<Blob> {
  // Über <img> statt createImageBitmap: berücksichtigt auf dem iPhone die Drehung (EXIF)
  // und funktioniert auch auf älteren iOS-Versionen
  const src = URL.createObjectURL(file)
  try {
    const img = new Image()
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('Bild konnte nicht gelesen werden – bitte ein JPG- oder PNG-Foto wählen.'))
      img.src = src
    })
    const w = img.naturalWidth, h = img.naturalHeight
    if (!w || !h) throw new Error('Bild konnte nicht gelesen werden.')
    const scale = Math.min(1, maxSize / Math.max(w, h))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(w * scale)
    canvas.height = Math.round(h * scale)
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff' // transparente PNGs sonst schwarz im JPEG
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Bild konnte nicht verarbeitet werden'))), 'image/jpeg', quality))
  } finally {
    URL.revokeObjectURL(src)
  }
}

export async function uploadImage(eventId: string, file: File) {
  const blob = await compress(file)
  const path = `${eventId}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' })
  if (error) throw new Error(error.message)
  return path
}

export async function deleteImage(path: string) {
  await supabase.storage.from(BUCKET).remove([path])
}

const cache = new Map<string, { url: string; until: number }>()

/** Zeitlich begrenzte Bild-URL (Bucket ist privat) */
export function useImageUrl(path: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(() => (path && cache.get(path)?.url) || null)
  useEffect(() => {
    if (!path) { setUrl(null); return }
    const hit = cache.get(path)
    if (hit && hit.until > Date.now()) { setUrl(hit.url); return }
    setUrl(null) // kein altes Bild zeigen, solange das neue lädt
    let cancelled = false
    supabase.storage.from(BUCKET).createSignedUrl(path, 3600).then(({ data }) => {
      if (cancelled || !data) return
      cache.set(path, { url: data.signedUrl, until: Date.now() + 50 * 60 * 1000 })
      setUrl(data.signedUrl)
    })
    return () => { cancelled = true }
  }, [path])
  return url
}

const MAX_FILE = 10 * 1024 * 1024

/** Datei/Ticket hochladen: Bilder werden verkleinert, PDFs bleiben wie sie sind */
export async function uploadFile(eventId: string, file: File) {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  if (!isPdf && !file.type.startsWith('image/')) throw new Error('Bitte ein Foto oder eine PDF-Datei auswählen.')
  let blob: Blob = file
  const mime = isPdf ? 'application/pdf' : 'image/jpeg'
  if (!isPdf) {
    blob = await compress(file, 2400, 0.85)
  }
  if (blob.size > MAX_FILE) throw new Error('Die Datei ist größer als 10 MB.')
  const ext = isPdf ? 'pdf' : 'jpg'
  const path = `${eventId}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: mime })
  if (error) throw new Error(error.message)
  return { path, mime, size: blob.size }
}
