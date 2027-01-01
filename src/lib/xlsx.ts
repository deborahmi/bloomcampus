import 'server-only'
import writeXlsxFile from 'write-excel-file/node'

// Builds a real Excel file: a bold heading row, then the rows. Numbers stay numbers so they can be summed.
export async function excel(headers: string[], rows: (string | number | null | undefined)[][]): Promise<Buffer> {
  const data = [
    headers.map((value) => ({ value, fontWeight: 'bold' as const })),
    ...rows.map((row) => row.map((value) => (typeof value === 'number' ? { value, type: Number } : { value: value === null || value === undefined ? '' : String(value), type: String }))),
  ]
  const file = await writeXlsxFile(data, { columns: headers.map((h, i) => ({ width: Math.min(40, Math.max(h.length + 2, ...rows.slice(0, 200).map((r) => String(r[i] ?? '').length + 2))) })) })
  return file.toBuffer()
}

// One Excel file with several sheets, for the school's full backup. Every value is written as text or a number.
export async function workbook(sheets: { name: string; headers: string[]; rows: unknown[][] }[]): Promise<Buffer> {
  const cell = (value: unknown) => (typeof value === 'number' ? { value, type: Number } : { value: value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value), type: String })
  const file = await writeXlsxFile(sheets.map((s) => ({
    sheet: s.name.slice(0, 31),
    data: [s.headers.map((value) => ({ value, fontWeight: 'bold' as const })), ...s.rows.map((row) => row.map(cell))],
    columns: s.headers.map((h) => ({ width: Math.min(40, Math.max(12, h.length + 2)) })),
  })))
  return file.toBuffer()
}
