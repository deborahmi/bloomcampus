'use client'

import { useSyncExternalStore } from 'react'

const THEMES = ['Violet & Coral', 'Emerald & Gold', 'Ocean', 'Sunset', 'Slate & Sky']
const save = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* private browsing: the choice lasts for this visit only */ } }

// The theme lives on the <html> element, so every part of the page follows it at once.
function watch(changed: () => void) {
  const observer = new MutationObserver(changed)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ct', 'data-mode'] })
  return () => observer.disconnect()
}
const now = () => `${document.documentElement.dataset.ct ?? '2'}|${document.documentElement.dataset.mode ?? 'light'}`

// The prototype's five colour themes, plus light or dark. The choice is remembered on this device.
export function ThemePicker() {
  const [theme, mode] = useSyncExternalStore(watch, now, () => '2|light').split('|')
  const dark = mode === 'dark'
  return (
    <>
      <select aria-label="Colour theme" value={theme} className="tab" style={{ width: 'auto', padding: '6px 9px' }} onChange={(e) => { document.documentElement.dataset.ct = e.target.value; save('bc-theme', e.target.value) }}>
        {THEMES.map((name, i) => <option key={name} value={i}>{name}</option>)}
      </select>
      <button type="button" className="tab" aria-pressed={dark} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => { const next = dark ? 'light' : 'dark'; document.documentElement.dataset.mode = next; save('bc-mode', next) }}>
        {dark ? '☀ Light' : '🌙 Dark'}
      </button>
    </>
  )
}
