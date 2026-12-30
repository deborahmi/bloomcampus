'use client'

import { useState } from 'react'

// The new password is typed in the open so the admin can read it out, and 🔑 makes a random one.
export function PasswordBox() {
  const [value, setValue] = useState('')
  const make = () => {
    const letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    const pick = new Uint32Array(12)
    crypto.getRandomValues(pick)
    setValue(Array.from(pick, (n) => letters[n % letters.length]).join(''))
  }
  return (
    <div style={{ display: 'flex', gap: 8 }}>
      <input id="rp-new" name="password" type="text" value={value} onChange={(e) => setValue(e.target.value)} minLength={8} autoComplete="off" spellCheck={false} required style={{ flex: 1 }} />
      <button type="button" className="btn g" onClick={make} aria-label="Make a random password">🔑</button>
    </div>
  )
}
