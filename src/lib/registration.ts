// Subject registration rules, shared by the student's own form and the staff's verify screen.
export type Offer = { id: string; subject_id: string; name: string; elective: boolean; group_id: string | null }
export type Group = { id: string; name: string; pick_one: boolean; sort_order: number }
export type Section = { key: string; title: string; pickOne: boolean; items: Offer[] }

// The class's subjects laid out group by group, with ungrouped subjects last.
export function sections(offers: Offer[], groups: Group[]): Section[] {
  const sorted = [...groups].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
  const byName = (a: Offer, b: Offer) => a.name.localeCompare(b.name)
  const out: Section[] = sorted.map((g) => ({ key: g.id, title: g.pick_one ? `${g.name} (choose one)` : g.name, pickOne: g.pick_one, items: offers.filter((o) => o.group_id === g.id).sort(byName) }))
  const known = new Set(groups.map((g) => g.id))
  const rest = offers.filter((o) => !o.group_id || !known.has(o.group_id)).sort(byName)
  if (rest.length) out.push({ key: 'none', title: out.some((s) => s.items.length) ? 'Other subjects' : 'Subjects', pickOne: false, items: rest })
  return out.filter((s) => s.items.length)
}

// A subject every student in the class must take: not marked elective and not in a "choose one" group.
export function isCompulsory(o: Offer, groups: Group[]): boolean {
  return !o.elective && !groups.find((g) => g.id === o.group_id)?.pick_one
}

// Turns what was ticked into the final list: compulsory subjects are always in, each "choose one" group
// needs exactly one, and the total must reach the class's minimum.
export function settle(offers: Offer[], groups: Group[], ticked: string[], min: number | null): { chosen: string[]; error?: string } {
  const valid = new Set(offers.map((o) => o.id))
  const chosen = new Set(ticked.filter((id) => valid.has(id)))
  for (const o of offers) if (isCompulsory(o, groups)) chosen.add(o.id)
  for (const s of sections(offers, groups)) {
    if (!s.pickOne) continue
    const picked = s.items.filter((o) => chosen.has(o.id))
    if (picked.length !== 1) return { chosen: [...chosen], error: `Choose one subject from ${s.title.replace(' (choose one)', '')}.` }
  }
  if (min && chosen.size < min) return { chosen: [...chosen], error: `Choose at least ${min} subjects. ${chosen.size} chosen so far.` }
  return { chosen: [...chosen] }
}

// Reads the ticks from the form: checkboxes are named "sj", each "choose one" group is a radio named "pg:<group>".
export function tickedFrom(fd: FormData): string[] {
  const out = fd.getAll('sj').map(String)
  for (const [k, v] of fd.entries()) if (k.startsWith('pg:') && v) out.push(String(v))
  return out
}
