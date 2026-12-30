// Online tests: multiple-choice questions with one right answer each.
export type Question = { q: string; options: string[]; answer: number; marks: number }
export type AskedQuestion = { q: string; options: string[]; marks: number }

// Reads questions from a form. Returns a message when one of them is not complete.
export function readQuestions(raw: unknown): { questions: Question[]; error?: string } {
  if (!Array.isArray(raw)) return { questions: [], error: 'Add at least one question.' }
  const questions: Question[] = []
  for (const [i, item] of raw.entries()) {
    const r = (item ?? {}) as Record<string, unknown>
    const q = String(r.q ?? '').trim()
    const options = (Array.isArray(r.options) ? r.options : []).map((o) => String(o ?? '').trim())
    if (!q && options.every((o) => !o)) continue // an empty box left at the end
    const filled = options.map((o, at) => ({ o, at })).filter((x) => x.o)
    const answer = Number(r.answer)
    if (!q) return { questions: [], error: `Question ${i + 1} has no question text.` }
    if (filled.length < 2) return { questions: [], error: `Question ${i + 1} needs at least two answers to choose from.` }
    if (!Number.isInteger(answer) || !options[answer]) return { questions: [], error: `Tick the correct answer for question ${i + 1}.` }
    const marks = Math.round(Number(r.marks) * 100) / 100
    if (!(marks > 0)) return { questions: [], error: `Question ${i + 1} needs its marks.` }
    questions.push({ q, options: filled.map((x) => x.o), answer: filled.findIndex((x) => x.at === answer), marks })
  }
  if (!questions.length) return { questions: [], error: 'Add at least one question.' }
  if (questions.length > 200) return { questions: [], error: 'A test can have at most 200 questions.' }
  return { questions }
}

// What a student is sent: the same questions with the right answers taken out.
export const forStudent = (questions: Question[]): AskedQuestion[] => questions.map(({ q, options, marks }) => ({ q, options, marks }))

export function mark(questions: Question[], answers: unknown): { score: number; total: number; picked: (number | null)[] } {
  const given = Array.isArray(answers) ? answers : []
  const picked = questions.map((_, i) => (Number.isInteger(given[i]) ? (given[i] as number) : null))
  const total = questions.reduce((n, x) => n + x.marks, 0)
  const score = questions.reduce((n, x, i) => n + (picked[i] === x.answer ? x.marks : 0), 0)
  return { score: Math.round(score * 100) / 100, total: Math.round(total * 100) / 100, picked }
}

// A test score turned into continuous assessment: the same share of the CA marks, to one decimal place.
export const caFrom = (score: number, total: number, caMax: number) => (total > 0 ? Math.round((score / total) * caMax * 10) / 10 : 0)
