import { ScoresScreen } from '../scores-screen'

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string; cs?: string; hw?: string }> }) {
  const { slug } = await params
  const { error, ok, cs, hw } = await searchParams
  return <ScoresScreen slug={slug} page="scores" cs={cs} error={error} ok={ok} hw={hw} />
}
