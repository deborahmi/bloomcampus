'use client'

import { useState } from 'react'

// Shrinks a picture in the browser so a large phone photo uploads quickly and never hits the size limit.
// A PNG stays a PNG (so a logo keeps its see-through background); everything else becomes a JPEG.
export async function shrink(file: File, longest = 1600): Promise<File> {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, longest / Math.max(picture.width, picture.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(picture.width * scale))
  canvas.height = Math.max(1, Math.round(picture.height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no canvas')
  const png = file.type === 'image/png'
  if (!png) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height) }
  ctx.drawImage(picture, 0, 0, canvas.width, canvas.height)
  picture.close()
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, png ? 'image/png' : 'image/jpeg', 0.85))
  if (!blob) throw new Error('no picture')
  return new File([blob], `${file.name.replace(/\.[^.]+$/, '') || 'photo'}.${png ? 'png' : 'jpg'}`, { type: png ? 'image/png' : 'image/jpeg' })
}

const LIMIT = 2 * 1024 * 1024

// One photo: a passport or a logo. On a phone it offers the camera as well as the gallery. The photo is made
// smaller straight away, and if it cannot be used the reason is shown before anything is sent.
export function PhotoInput({ id, name, required, longest = 1000, hint }: { id: string; name: string; required?: boolean; longest?: number; hint?: string }) {
  const [note, setNote] = useState('')
  const [bad, setBad] = useState(false)
  return (
    <>
      <input id={id} name={name} type="file" accept="image/*" required={required} onChange={async (e) => {
        const input = e.currentTarget
        const file = input.files?.[0]
        setBad(false)
        if (!file) { setNote(''); return }
        const refuse = (why: string) => { input.value = ''; setBad(true); setNote(why) }
        if (!file.type.startsWith('image/')) return refuse('That file is not a picture. Choose a photo, or take one with the camera.')
        setNote('Getting the photo ready…')
        try {
          const small = await shrink(file, longest)
          if (small.size > LIMIT) return refuse('This picture is too large even after making it smaller. Choose another one.')
          const bag = new DataTransfer()
          bag.items.add(small)
          input.files = bag.files
          setNote(`Photo ready (${Math.max(1, Math.round(small.size / 1024))} KB). Press the button to save it.`)
        } catch {
          // The phone or browser could not open this picture type (some phones save HEIC photos).
          if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return refuse('Your phone saved this photo in a format the site cannot read. Take the photo again with the camera option here, or choose a JPG or PNG picture.')
          if (file.size > LIMIT) return refuse(`This photo is ${(file.size / 1024 / 1024).toFixed(1)} MB and could not be made smaller on this device. Choose one under 2 MB.`)
          setNote('Photo chosen. Press the button to save it.')
        }
      }} />
      <p className={bad ? 'no' : 'hint'} role={bad ? 'alert' : 'status'} style={{ margin: '4px 0 0', fontWeight: 400 }}>{note || hint || 'Take a photo or choose one. Large photos are made smaller for you.'}</p>
    </>
  )
}

// A "choose pictures" box for an ordinary form. As soon as pictures are chosen it shrinks them, so a
// large phone photo uploads quickly, then the form's own Save button sends them.
export function PictureInput({ name, max, label }: { name: string; max: number; label: string }) {
  const [note, setNote] = useState('')
  if (max <= 0) return <p className="hint">This note has the most pictures it can hold. Remove one to add another.</p>
  return (
    <div>
      <label htmlFor={`pi-${name}`}>{label}</label>
      <input id={`pi-${name}`} name={name} type="file" accept="image/*" multiple onChange={async (e) => {
        const input = e.currentTarget
        const chosen = [...(input.files ?? [])]
        if (!chosen.length) { setNote(''); return }
        if (chosen.length > max) { input.value = ''; setNote(`Choose ${max} picture${max === 1 ? '' : 's'} at most.`); return }
        setNote('Getting the pictures ready…')
        try {
          const bag = new DataTransfer()
          for (const f of chosen) bag.items.add(await shrink(f))
          input.files = bag.files
          setNote(`${chosen.length} picture${chosen.length === 1 ? '' : 's'} ready. Press Save.`)
        } catch {
          // An old browser: the pictures go up as they are, and the server still checks them.
          setNote(`${chosen.length} picture${chosen.length === 1 ? '' : 's'} chosen. Press Save.`)
        }
      }} />
      <p className="hint" role="status" style={{ margin: '4px 0 0' }}>{note || `Optional. Up to ${max} picture${max === 1 ? '' : 's'}: diagrams, maps, worked examples.`}</p>
    </div>
  )
}
