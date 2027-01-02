import { screenAllowed } from './plan-features'
import menu from './menu.json'
import type { NavGroup } from '@/components/side-nav'

// Screens that exist so far. Everything else in the prototype's menu opens a "being built" page.
const BUILT = new Set(['webcms', 'themes', 'hostels', 'hroll', 'hclear', 'hcheck', 'hroom', 'hexeat', 'hinc', 'hmsg', 'sexeat', 'shmsg', 'stats', 'teach', 'acct', 'admins', 'rooms', 'subj', 'terms', 'profile', 'out', 'platform', 'schools', 'students', 'parents', 'billing', 'spay', 'branches', 'grade', 'scores', 'mysub', 'report', 'bills', 'pay2', 'feestat', 'paylog', 'fees', 'frules', 'onb', 'inv', 'pay', 'srcpt', 'srep', 'tt', 'stt', 'broad', 'promo', 'notice', 'hw', 'shw', 'daily', 'qr', 'notes', 'snotes', 'pnotes', 'news', 'nl', 'exp', 'reset', 'cbt', 'stest', 'subjects', 'reg', 'sreg', 'mypf', 'myp', 'mya', 'mys', 'tcl', 'logins', 'idc', 'bak', 'adm', 'pref', 'rbrand', 'dmgr', 'tdmg', 'hdmg', 'docs'])
const ROLE_KEY: Record<string, string> = { admin: 'admin', principal: 'principal', vice_principal: 'vp', head_teacher: 'headm', accountant: 'accountant', teacher: 'teacher', house_staff: 'house', student: 'student' }
const RENAME: Record<string, string> = { students: 'Students & Pupils' }
type Raw = (string | undefined)[]
const roles = menu.roles as unknown as Record<string, { name: string; ok: string[] | '*' | null; groups: [string, Raw[]][] | null }>
const extra = menu.extra as unknown as Record<string, [string, Raw[]]>

function group(title: string, raw: Raw[], base: string, home: string, plan?: string): NavGroup {
  return { title, items: raw.map(([key, text, tag]) => ({ key: key!, text: `${RENAME[key!] ?? text!}${plan && !screenAllowed(plan, key!) ? ' 🔒' : ''}`, href: key === home ? base : `${base}/${key}`, built: BUILT.has(key!), isNew: tag === 'NEW' })) }
}

// Pages a teacher only gets when they are the class teacher of some class.
const CLASS_TEACHER_ONLY = ['report', 'subjects', 'reg', 'qr', 'students', 'tcl', 'idc']

// `plan` puts a lock beside the screens the school's plan does not include.
export function schoolMenu(slug: string, memberRoles: string[], isOwner: boolean, boardingMode: string, classTeacher = true, plan?: string): NavGroup[] {
  const base = `/school/${slug}`
  const keys = memberRoles.map((r) => ROLE_KEY[r]).filter(Boolean)
  const all = isOwner || keys.some((k) => roles[k]?.ok === '*')
  const allowed = new Set(keys.flatMap((k) => (Array.isArray(roles[k]?.ok) ? (roles[k].ok as string[]) : [])))
  if (!classTeacher) for (const k of CLASS_TEACHER_ONLY) allowed.delete(k)
  const out: NavGroup[] = []
  // A day school has nothing to do with boarding anywhere in the menu.
  const BOARDING_ONLY = ['sexeat', 'shmsg', 'hexeat']
  const fits = ([key]: Raw) => boardingMode !== 'day' || !BOARDING_ONLY.includes(key!)
  for (const k of keys) if (extra[k] && (k !== 'house' || boardingMode !== 'day')) out.push(group(extra[k][0], extra[k][1].filter(fits), base, 'stats', plan))
  for (const [title, raw] of menu.groups as unknown as [string, Raw[]][]) {
    if (title === 'Boarding' && boardingMode === 'day') continue
    const items = raw.filter(([key]) => all || allowed.has(key!)).flatMap((item) => (item[0] === 'billing' && all ? [item, ['branches', 'Branches', 'NEW'] as Raw] : [item]))
    if (items.length) out.push(group(title, items, base, 'stats', plan))
  }
  if (!out.some((g) => g.items.some((i) => i.key === 'out'))) out.push({ title: 'Account', items: [{ key: 'out', text: 'Logout', href: '#', built: true }] })
  return out
}

export function ownerMenu(): NavGroup[] {
  return roles.owner.groups!.map(([title, raw]) => group(title, raw, '/owner', 'platform'))
}

export function pageTitle(key: string) {
  const every = [...(menu.groups as unknown as [string, Raw[]][]), ...Object.values(extra), ...roles.owner.groups!].flatMap(([, raw]) => raw)
  if (key === 'branches') return 'Branches'
  const hit = every.find(([k]) => k === key)
  return hit ? RENAME[key] ?? hit[1]! : null
}
