'use server'

import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'

export async function login(formData: FormData) {
  const email = formData.get('email') as string
  const password = formData.get('password') as string

  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password || email.length > 254 || password.length > 1024) {
    return { error: 'Por favor, ingresa correo y contraseña.' }
  }

  const supabase = await createClient()

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) {
    return { error: 'Credenciales inválidas.' }
  }

  redirect('/dashboard')
}

export async function signup(formData: FormData) {
  const email = formData.get('email') as string
  const password = formData.get('password') as string
  const name = formData.get('name') as string

  if (typeof email !== 'string' || typeof password !== 'string' || typeof name !== 'string' || !email || !password || !name.trim() || name.length > 100 || email.length > 254 || password.length > 1024) {
    return { error: 'Por favor, completa todos los campos.' }
  }

  const supabase = await createClient()

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'

  if (password.length < 12) return { error: 'La contraseña debe tener al menos 12 caracteres.' }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: name,
      },
      emailRedirectTo: `${siteUrl}/auth/callback`,
    },
  })

  if (error) {
    return { error: 'No se pudo completar el registro. Revisa tus datos e inténtalo de nuevo.' }
  }

  if (!data.session) return { success: 'Revisa tu correo para confirmar tu cuenta antes de iniciar sesión.' }

  redirect('/dashboard')
}

export async function requestPasswordReset(formData: FormData) {
  const email = formData.get('email') as string

  if (typeof email !== 'string' || !email || email.length > 254) {
    return { error: 'Por favor, ingresa tu correo electrónico.' }
  }

  const supabase = await createClient()
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl}/auth/callback?next=/auth/reset-password`,
  })

  if (error) {
    return { error: 'No se pudo enviar el correo. Inténtalo de nuevo.' }
  }

  return { success: true }
}

export async function updatePassword(formData: FormData) {
  const password = formData.get('password') as string
  const confirmPassword = formData.get('confirmPassword') as string

  if (typeof password !== 'string' || typeof confirmPassword !== 'string' || !password || !confirmPassword || password.length > 1024) {
    return { error: 'Por favor, completa ambos campos.' }
  }

  if (password.length < 12) {
    return { error: 'La contraseña debe tener al menos 12 caracteres.' }
  }

  if (password !== confirmPassword) {
    return { error: 'Las contraseñas no coinciden.' }
  }

  const supabase = await createClient()

  const { error } = await supabase.auth.updateUser({ password })

  if (error) {
    return { error: 'No se pudo actualizar la contraseña. Inténtalo de nuevo.' }
  }

  redirect('/dashboard')
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
