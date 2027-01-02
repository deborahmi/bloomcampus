import { StaffScreen } from '../staff-screen'

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; app?: string }> }) {
  const { slug } = await params
  const { error, app } = await searchParams
  return <StaffScreen slug={slug} kind="accountant" error={error} app={app} />
}
