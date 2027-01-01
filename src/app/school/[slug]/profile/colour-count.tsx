'use client'

import { useState } from 'react'

// Some schools have three or four colours. The extra boxes only show when the school says so.
export function ColourCount({ start, c3, c4 }: { start: number; c3: string; c4: string }) {
  const [n, setN] = useState(start)
  return (
    <div className="row">
      <div>
        <label htmlFor="pc-n">How many school colours</label>
        <select id="pc-n" name="colours" value={n} onChange={(e) => setN(Number(e.target.value))}>
          <option value={2}>Two</option><option value={3}>Three</option><option value={4}>Four</option>
        </select>
      </div>
      {n >= 3 ? <div><label htmlFor="pc-3">Third colour</label><input id="pc-3" name="c3" type="color" defaultValue={c3} /></div> : null}
      {n >= 4 ? <div><label htmlFor="pc-4">Fourth colour</label><input id="pc-4" name="c4" type="color" defaultValue={c4} /></div> : null}
    </div>
  )
}
