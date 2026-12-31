'use client'

import { useActionState, useState } from 'react'
import { Loader } from '@/components/loader'
import { importSheet, type ImportState } from './actions'

type Sheet = { key: string; title: string; help: string; needsTerm: boolean; columns: string[] }

export function ImportForm({ slug, sheets, terms }: { slug: string; sheets: Sheet[]; terms: { id: string; name: string; current: boolean }[] }) {
  const [state, action, pending] = useActionState<ImportState, FormData>(importSheet, null)
  const [type, setType] = useState(sheets[0]?.key ?? '')
  const sheet = sheets.find((s) => s.key === type)
  return (
    <form action={action} data-stay className="card">
      <input type="hidden" name="slug" value={slug} />
      <div className="row">
        <div>
          <label htmlFor="ot">What are you bringing in?</label>
          <select id="ot" name="type" value={type} onChange={(e) => setType(e.target.value)}>
            {sheets.map((s, i) => <option key={s.key} value={s.key}>{i + 1}. {s.title}</option>)}
          </select>
        </div>
        {sheet?.needsTerm ? (
          <div>
            <label htmlFor="om">Which term is it for?</label>
            <select id="om" name="term_id" defaultValue={terms.find((t) => t.current)?.id ?? terms[0]?.id}>
              {terms.map((t) => <option key={t.id} value={t.id}>{t.name}{t.current ? ' (current)' : ''}</option>)}
            </select>
          </div>
        ) : null}
      </div>
      {sheet ? (
        <>
          <p className="hint" style={{ margin: '10px 0 4px' }}>{sheet.help}</p>
          <p className="hint" style={{ margin: 0 }}>Columns: <b>{sheet.columns.join(' · ')}</b></p>
          <p style={{ margin: '8px 0' }}><a href={`/school/${slug}/onb/template?type=${sheet.key}`} download>⬇ Download the template for this sheet</a></p>
        </>
      ) : null}
      <label htmlFor="of">Your file (Excel .xlsx or CSV)</label>
      <input id="of" name="file" type="file" accept=".xlsx,.csv" required style={{ padding: 8, border: '1px solid var(--ln)', borderRadius: 8, width: '100%' }} />
      {pending ? <Loader label="Checking and saving…" over /> : null}
      <p style={{ margin: '12px 0 0' }}><button className="btn" disabled={pending}>{pending ? 'Checking and saving…' : 'Check and bring in'}</button></p>
      <div aria-live="polite">
        {state?.ok ? <p className="ok" style={{ margin: '12px 0 0' }}>✓ {state.ok}</p> : null}
        {state?.errors ? (
          <div className="no" role="alert" style={{ margin: '12px 0 0', fontWeight: 400 }}>
            <b>The sheet needs fixing:</b>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18, listStyle: 'disc' }}>
              {state.errors.map((e, i) => <li key={i}>{e}</li>)}
            </ul>
          </div>
        ) : null}
      </div>
    </form>
  )
}
