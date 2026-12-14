import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, 'Content-Type': 'application/json' },
})

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const authHeader = request.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401)

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  })
  const { data: { user }, error: userError } = await callerClient.auth.getUser()
  if (userError || !user) return json({ error: 'Unauthorized' }, 401)

  const adminClient = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })
  const { data: callerProfile } = await adminClient.from('profiles')
    .select('role').eq('user_id', user.id).single()
  if (callerProfile?.role !== 'admin') return json({ error: 'Forbidden' }, 403)

  let body: { email?: string; display_name?: string; plan?: string }
  try { body = await request.json() } catch { return json({ error: 'Invalid JSON' }, 400) }
  const email = body.email?.trim().toLowerCase()
  const displayName = body.display_name?.trim()
  const plan = body.plan === 'pro' ? 'pro' : body.plan === 'normal' ? 'normal' : null
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !displayName || displayName.length > 100 || !plan) {
    return json({ error: 'Provide a valid email, display name and plan.' }, 400)
  }

  const { data, error } = await adminClient.auth.admin.inviteUserByEmail(email, {
    data: { display_name: displayName },
  })
  if (error || !data.user) return json({ error: error?.message || 'Could not invite user.' }, 400)

  const { error: profileError } = await adminClient.from('profiles')
    .update({ display_name: displayName, plan }).eq('user_id', data.user.id)
  if (profileError) return json({ error: 'User invited but profile update failed.' }, 500)

  return json({ user_id: data.user.id, email, plan }, 201)
})
