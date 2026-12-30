import { NextResponse, type NextRequest } from 'next/server'
import { SHEETS, template } from '@/lib/onboarding'

// A starter sheet with the right headings and one example row. It opens in Excel.
export async function GET(request: NextRequest) {
  const type = request.nextUrl.searchParams.get('type') ?? ''
  if (!SHEETS[type]) return new NextResponse('Unknown sheet', { status: 404 })
  return new NextResponse(`\uFEFF${template(type)}`, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="bloom-campus-${type}-template.csv"` },
  })
}
