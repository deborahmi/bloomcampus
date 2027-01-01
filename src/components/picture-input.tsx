'use client'

import { useState } from 'react'

// Shrinks a photo in the browser to at most 1600 pixels on its longer side and saves it as a JPEG.
async function shrink(file: File): Promise<File> {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, 1600 / Math.max(picture.width, picture.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(picture.width * scale)
  canvas.height = Math.round(picture.height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no canvas')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(picture, 0, 0, canvas.width, canvas.height)
  picture.close()
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.8))
  if (!blob) throw new Error('no picture')
  return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' })
}

// A "choose pictures" box for an ordinary form. As soon as pictures are chosen it shrinks them, so a
// large phone photo uploads quickly, then the form's own Save button sends them.
export function PictureInput({ name, max, label }: { name: string; max: number; label: string }) {
  const [note, setNote] = useState('')
  if (max <= 0) return <p className="hint">This note has the most pictures it can hold. Remove one to add another.</p>
  return (
    <div>
      <label htmlFor={`pi-${name}`}>{label}</label>
      <input id={`pi-${name}`} name={name} type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={async (e) => {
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
