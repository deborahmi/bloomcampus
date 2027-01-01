'use client'

import { useState } from 'react'
import type { ReceiptDesign } from '@/lib/logo'
import { ReceiptView, type ReceiptData } from '@/components/receipt-view'
import { resetReceiptDesign, saveReceiptDesign } from '../branding'

// The boxes on the left change the sample receipt on the right as you type.
export function DesignForm({ slug, start, sample, canEdit, hasLogo }: { slug: string; start: ReceiptDesign; sample: ReceiptData; canEdit: boolean; hasLogo: boolean }) {
  const [d, setD] = useState(start)
  const set = <K extends keyof ReceiptDesign>(k: K, v: ReceiptDesign[K]) => setD({ ...d, [k]: v })
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16, alignItems: 'start' }}>
      <form action={saveReceiptDesign} className="card">
        <input type="hidden" name="slug" value={slug} />
        <fieldset disabled={!canEdit} style={{ border: 0, padding: 0, margin: 0 }}>
          <div className="row">
            <div><label htmlFor="rd-a">Accent colour</label><input id="rd-a" name="accent" type="color" value={d.accent} onChange={(e) => set('accent', e.target.value)} style={{ height: 42, padding: 4 }} /></div>
            <div>
              <label htmlFor="rd-s">Style</label>
              <select id="rd-s" name="style" value={d.style} onChange={(e) => set('style', e.target.value === 'classic' ? 'classic' : 'modern')}>
                <option value="modern">Modern (colour header)</option>
                <option value="classic">Classic (framed)</option>
              </select>
            </div>
          </div>
          <label htmlFor="rd-t">Header title (blank uses the school name)</label>
          <input id="rd-t" name="title" type="text" maxLength={80} value={d.title} onChange={(e) => set('title', e.target.value)} />
          <label htmlFor="rd-d">Address line (blank uses the school address)</label>
          <input id="rd-d" name="address" type="text" maxLength={160} value={d.address} onChange={(e) => set('address', e.target.value)} />
          <label htmlFor="rd-f">Footer message</label>
          <input id="rd-f" name="footer" type="text" maxLength={120} value={d.footer} onChange={(e) => set('footer', e.target.value)} />
          <label htmlFor="rd-g">Signature name (blank for no signature line)</label>
          <input id="rd-g" name="signer" type="text" maxLength={60} value={d.signer} onChange={(e) => set('signer', e.target.value)} placeholder="The Bursar" />
          <label className="chk"><input type="checkbox" name="logo" checked={d.logo} onChange={(e) => set('logo', e.target.checked)} /> Show the school logo {hasLogo ? null : <span className="hint">(add one on the School Profile first)</span>}</label>
          <label className="chk"><input type="checkbox" name="stamp" checked={d.stamp} onChange={(e) => set('stamp', e.target.checked)} /> Show the PAID stamp</label>
          {canEdit ? (
            <p style={{ margin: '12px 0 0', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn">Save design</button>
              <button className="btn g" formAction={resetReceiptDesign}>Put back the standard design</button>
            </p>
          ) : <p className="hint" style={{ margin: '12px 0 0' }}>Only the school admin can change the receipt design.</p>}
        </fieldset>
      </form>
      <div aria-label="Sample receipt"><ReceiptView d={d} r={sample} /></div>
    </div>
  )
}
