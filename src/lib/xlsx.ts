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
