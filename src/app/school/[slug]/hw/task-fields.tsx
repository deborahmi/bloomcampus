'use client'

import { useState } from 'react'

// The homework's tasks: add as many as needed, each with its marks. The total is shown as you go.
export function TaskFields({ start }: { start?: { text: string; marks: number }[] }) {
  const [tasks, setTasks] = useState<{ id: number; marks: number; text?: string }[]>(start?.length ? start.map((x, i) => ({ id: i + 1, marks: Number(x.marks) || 0, text: x.text })) : [{ id: 1, marks: 5 }])
  const total = tasks.reduce((n, x) => n + x.marks, 0)
  return (
    <>
      {tasks.map((task, i) => (
        <div key={task.id} style={{ display: 'grid', gridTemplateColumns: '24px 1fr 80px 30px', gap: 8, alignItems: 'start', marginTop: 8 }}>
          <b style={{ paddingTop: 8 }}>{i + 1}.</b>
          <textarea name="task" rows={2} aria-label={`Task ${i + 1}`} defaultValue={task.text ?? ''} required={i === 0} />
          <input name="marks" type="number" min={0} value={task.marks} aria-label={`Marks for task ${i + 1}`} onChange={(e) => setTasks(tasks.map((x) => (x.id === task.id ? { ...x, marks: Math.max(0, Number(e.target.value) || 0) } : x)))} />
          {tasks.length > 1 ? <button type="button" className="lnk" aria-label={`Remove task ${i + 1}`} style={{ paddingTop: 8 }} onClick={() => setTasks(tasks.filter((x) => x.id !== task.id))}>✕</button> : <span />}
        </div>
      ))}
      <p style={{ margin: '10px 0 0' }}>
        <button type="button" className="btn g" onClick={() => setTasks([...tasks, { id: Math.max(...tasks.map((x) => x.id)) + 1, marks: 5 }])}>+ Add task</button>
        <span className="hint" aria-live="polite"> Total marks: <b>{total}</b></span>
      </p>
    </>
  )
}
