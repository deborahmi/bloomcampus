'use client'

import { useRef, useState } from 'react'
import { addGalleryPictures } from '../branding'

// Shrinks a photo in the browser to at most 1600 pixels on its longer side and saves it as a JPEG, so a
// 5 MB phone picture goes up as a few hundred KB and the public page stays quick to open.
async function shrink(file: File): Promise<File> {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, 1600 / Math.max(picture.width, picture.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(picture.width * scale)
  canvas.height = Math.round(picture.height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no canvas')
  ctx.fillStyle = '#fff' // a see-through PNG gets a white background instead of black
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(picture, 0, 0, canvas.width, canvas.height)
  picture.close()
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.82))
  if (!blob) throw new Error('no picture')
  return new File([blob], 'picture.jpg', { type: 'image/jpeg' })
}

export function GalleryUpload({ slug, room }: { slug: string; room: number }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok?: string; error?: string }>({})
  const send = async () => {
    const chosen = [...(input.current?.files ?? [])]
    if (!chosen.length) { setMessage({ error: 'Choose at least one picture.' }); return }
    if (chosen.length > room) { setMessage({ error: `You can add ${room} more picture${room === 1 ? '' : 's'}. Choose fewer.` }); return }
    setBusy(true)
    setMessage({})
    try {
      const fd = new FormData()
      fd.set('slug', slug)
      for (const file of chosen) fd.append('pictures', await shrink(file))
      const result = await addGalleryPictures(fd)
      setMessage(result)
      if (result.ok && input.current) input.current.value = ''
    } catch {
      setMessage({ error: 'One of those files could not be read as a picture. Choose JPG or PNG photos.' })
    }
    setBusy(false)
  }
  if (room <= 0) return <p className="hint">You have the most pictures the page can show. Remove one to add another.</p>
  return (
    <div>
      <label htmlFor="gal-f">Add pictures</label>
      <input id="gal-f" ref={input} type="file" accept="image/*" multiple disabled={busy} />
      <p className="hint" style={{ margin: '4px 0 8px' }}>Choose one or several photos: the school gate, classrooms, the lab, sports day. Large photos are made smaller for you. You can add {room} more.</p>
      <button type="button" className={busy ? 'btn bc-wait' : 'btn'} onClick={send} disabled={busy} aria-busy={busy}>{busy ? 'Adding…' : 'Add to the public page'}</button>
      <p aria-live="polite" style={{ margin: '8px 0 0' }}>{message.error ? <span className="no">{message.error}</span> : message.ok ? <span className="ok">{message.ok}</span> : null}</p>
    </div>
  )
}
