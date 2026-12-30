import { StaffScreen } from '../staff-screen'

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string }> }) {
  const { slug } = await params
  const { error } = await searchParams
  return <StaffScreen slug={slug} kind="accountant" error={error} />
}
