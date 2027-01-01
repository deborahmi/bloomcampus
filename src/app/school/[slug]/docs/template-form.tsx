'use client'

import { useRef, useState } from 'react'
import { removeTemplate, saveTemplate } from '../letters'

// The wording of a letter, with buttons that drop a {{tag}} or bold/underline marks where the cursor is.
export function TemplateForm({ slug, id, title, body, tags, audience, isNew, standard, edited }: { slug: string; id: string; title: string; body: string; tags: Record<string, string[]>; audience: string; isNew?: boolean; standard?: boolean; edited?: boolean }) {
  const box = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState(body)
  const [who, setWho] = useState(audience)
  const put = (before: string, after = '') => {
    const el = box.current
    if (!el) return
    const a = el.selectionStart ?? text.length
    const b = el.selectionEnd ?? a
    const picked = text.slice(a, b)
    setText(text.slice(0, a) + before + picked + after + text.slice(b))
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + before.length, a + before.length + picked.length) })
  }
  return (
    <form action={saveTemplate}>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="id" value={id} />
      <label htmlFor={`tt-${id}`}>Title</label>
      <input id={`tt-${id}`} name="title" type="text" maxLength={120} defaultValue={title} required />
      {isNew ? (
        <>
          <label htmlFor={`ta-${id}`}>Who is it for?</label>
          <select id={`ta-${id}`} name="audience" value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="staff">Staff members</option>
            <option value="student">Students and pupils</option>
          </select>
        </>
      ) : null}
      <p className="hint" style={{ margin: '10px 0 4px' }}>Press a tag to put it where your cursor is. It is replaced with the real details when the document is issued. Your letterhead (logo, name and address) is added at the top by itself.</p>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
        <button type="button" className="btn g" onClick={() => put('**', '**')} aria-label="Bold"><b>B</b></button>
        <button type="button" className="btn g" onClick={() => put('__', '__')} aria-label="Underline"><u>U</u></button>
        <button type="button" className="btn g" onClick={() => put('# ')}>Heading</button>
        {(tags[who] ?? []).map((tag) => <button key={tag} type="button" className="btn g" style={{ padding: '4px 8px', fontSize: 13 }} onClick={() => put(`{{${tag}}}`)}>{`{{${tag}}}`}</button>)}
      </div>
      <textarea ref={box} name="body" value={text} onChange={(e) => setText(e.target.value)} rows={18} maxLength={12000} aria-label="Wording" style={{ minHeight: 360, fontFamily: 'inherit', lineHeight: 1.5 }} required />
      <p style={{ margin: '12px 0 0', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn">{isNew ? 'Create document' : 'Save template'}</button>
        {standard && edited ? <button className="btn g" formAction={removeTemplate} formNoValidate>Reset to original</button> : null}
        {!standard && !isNew ? <button className="btn g" formAction={removeTemplate} formNoValidate>Delete this document</button> : null}
      </p>
    </form>
  )
}
