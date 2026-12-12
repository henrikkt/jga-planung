import { useEffect, useState } from 'react'
import { supabase } from './supabase'

const BUCKET = 'event-files'

/** Bild verkleinern (max. 1600 px, JPEG), damit der Speicher nicht vollläuft */
async function compress(file: File, maxSize = 1600, quality = 0.8): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Bild konnte nicht verarbeitet werden'))), 'image/jpeg', quality))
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
