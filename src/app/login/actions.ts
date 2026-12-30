'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { studentLoginEmail } from '@/lib/students'

export type LoginState = { error: string } | null

export async function signIn(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  if (!email || !password) return { error: 'Enter your email and password.' }
  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) return { error: 'Wrong email or password. Please try again.' }
  redirect('/dashboard')
}

export async function signInStudent(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const school = String(formData.get('school') ?? '').trim()
  const admissionNo = String(formData.get('admission_no') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  if (!school || !admissionNo || !password) return { error: 'Enter your school code, admission number and password.' }
  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email: studentLoginEmail(school, admissionNo), password })
  if (error) return { error: 'Those details do not match. Check them, or ask your school for help.' }
  redirect('/dashboard')
}

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
