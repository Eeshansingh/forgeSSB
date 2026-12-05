import { createClient } from '@supabase/supabase-js'
import { identifyUser, resetAnalyticsUser } from './analytics'
import { adoptAnonymousAnswers, clearAllAnswers } from './saved-answers'
import { accountHasConfirmedAge, ageConfirmedHere, forgetAgeHere } from './age-gate'
import type { SessionType } from './journey-content'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

supabase.auth.onAuthStateChange((event, session) => {
  // Covers expired sessions and sign-outs in another tab, not just signOut().
  if (event === 'SIGNED_OUT') resetAnalyticsUser()
  if (event === 'SIGNED_IN' && session?.user) {
    identifyUser(session.user.id)
    adoptAnonymousAnswers(session.user.id)
    // The candidate confirmed 18+ before signing in: save it on the account.
    if (!accountHasConfirmedAge(session.user) && ageConfirmedHere()) {
      setTimeout(async () => {
        const { error } = await supabase.auth.updateUser({ data: { age_confirmed_at: new Date().toISOString() } })
        if (error) console.error('[age_confirmed_at] failed', error)
      }, 0)
    }
    const anonymousId = localStorage.getItem('forgessb_anonymous_id')
    if (anonymousId) {
      // Deferred: calling supabase inside the auth callback can deadlock.
      // rpc() builders are lazy: the request is only sent once awaited.
      setTimeout(async () => {
        const { error } = await supabase.rpc('claim_anon_attempts', { p_anonymous_id: anonymousId })
        if (error) console.error('[claim_anon_attempts] failed', error)
      }, 0)
    }
  }
})

// "Arjun Mehta" → "Arjun M."
export function formatDisplayName(fullName: string): string {
  const parts = fullName.trim().split(' ').filter(Boolean);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

export type User = {
  id: string
  email: string
  name: string
  avatar_url: string
}

// Sends the candidate to /sign-in to confirm they're 18 or older first, unless they
// already have on this device. After Google they land on the home page, as before:
// returning to a results page would run (and pay for) its analysis again.
export async function signInWithGoogle() {
  if (!ageConfirmedHere()) {
    window.location.assign('/sign-in')
    return
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin
    }
  })
  if (error) throw error
}

export async function signOut() {
  clearAllAnswers()
  forgetAgeHere()
  resetAnalyticsUser()
  await supabase.auth.signOut()
}

export async function getCurrentUser() {
  const { data: { user } } = await supabase.auth.getUser()
  return user
}

export async function getTestAttempts(userId?: string, anonymousId?: string) {
  if (userId) {
    const { data } = await supabase
      .from('test_attempts')
      .select('*')
      .eq('user_id', userId)
      .not('test_type', 'like', 'interview%')
    return data?.length ?? 0
  }
  if (anonymousId) {
    const { data } = await supabase
      .from('test_attempts')
      .select('*')
      .eq('anonymous_id', anonymousId)
    return data?.length ?? 0
  }
  return 0
}

export async function getInterviewAttemptCount(userId: string) {
  const { count } = await supabase
    .from('test_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .like('test_type', 'interview%')
  return count ?? 0
}

export async function recordTestAttempt(
  userId?: string,
  anonymousId?: string,
  testType: string = 'full',
  responses?: { word: string; response: string }[],
  analysis?: object,
  wordCount?: number,
  email?: string
) {
  // Client-generated id and no .select(): anonymous rows can't be read back
  // under RLS, and RETURNING would make the whole insert fail.
  const id = crypto.randomUUID()
  const { error } = await supabase
    .from('test_attempts')
    .insert({
      id,
      user_id: userId || null,
      anonymous_id: anonymousId || null,
      test_type: testType,
      responses: responses || null,
      analysis: analysis || null,
      word_count: wordCount || null,
      email: email || null
    })

  if (error) throw error
  return id as string | undefined
}

export async function updateTestAttempt(
  id: string,
  responses?: { word: string; response: string }[],
  analysis?: object,
  wordCount?: number,
  score?: number,
  displayName?: string
) {
  if (!id) {
    console.log('[updateTestAttempt] Missing attempt id')
    throw new Error('Missing attempt id')
  }

  console.log('[updateTestAttempt] Updating attempt', { id, wordCount })

  const { error } = await supabase.rpc('update_test_attempt', {
    p_id: id,
    p_anonymous_id: localStorage.getItem('forgessb_anonymous_id'),
    p_responses: responses || null,
    p_analysis: analysis || null,
    p_word_count: wordCount || null,
    p_score: score ?? null,
    p_display_name: displayName ?? null,
  })

  if (error) {
    console.log('[updateTestAttempt] Update failed', { id, error })
    throw error
  }

  console.log('[updateTestAttempt] Update success', { id })
  return { id }
}

// JOURNEY PROFILES

export async function createJourneyProfile(data: {
  user_id: string
  exam_type: 'nda' | 'cds' | 'afcat' | 'ta'
  attempt_number: number
  failure_reason?: 'psych' | 'gto' | 'interview' | 'dont_know' | 'everywhere' | null
  board_date?: string | null
}) {
  const { data: profile, error } = await supabase
    .from('journey_profiles')
    .upsert(data, { onConflict: 'user_id' })
    .select()
    .single()
  if (error) throw error
  return profile
}

export async function getJourneyProfile(user_id: string) {
  const { data, error } = await supabase
    .from('journey_profiles')
    .select('*')
    .eq('user_id', user_id)
    .single()
  if (error && error.code !== 'PGRST116') throw error
  return data
}

// SESSIONS

type SessionStatus = 'not_started' | 'insight_complete' | 'practice_complete' | 'reflection_complete' | 'complete'

export type SessionRow = {
  id: string
  user_id: string
  session_number: number
  cluster: string
  olq_focus: string
  session_type: SessionType
  status: SessionStatus
  practice_scores: Record<string, unknown> | null
  ai_observation: string | null
  completed_at: string | null
}

export async function createSession(data: {
  user_id: string
  session_number: number
  cluster: string
  olq_focus: string
  session_type: SessionType
}) {
  const { data: session, error } = await supabase
    .from('sessions')
    .upsert(data, { onConflict: 'user_id,session_number' })
    .select()
    .single()
  if (error) throw error
  return session as SessionRow
}

export async function updateSessionStatus(
  user_id: string,
  session_number: number,
  status: SessionStatus,
  extras?: {
    session_type?: SessionType
    ai_observation?: string
    completed_at?: string
  }
) {
  const { data, error } = await supabase
    .from('sessions')
    .update({ status, ...extras })
    .eq('user_id', user_id)
    .eq('session_number', session_number)
    .select()
    .single()
  if (error) throw error
  return data as SessionRow
}

export async function getSession(user_id: string, session_number: number): Promise<SessionRow | null> {
  const { data, error } = await supabase
    .from('sessions')
    .select('*')
    .eq('user_id', user_id)
    .eq('session_number', session_number)
    .single()
  if (error && error.code !== 'PGRST116') throw error
  return data as SessionRow | null
}

export async function getAllSessions(user_id: string): Promise<SessionRow[]> {
  const { data, error } = await supabase
    .from('sessions')
    .select('*')
    .eq('user_id', user_id)
    .order('session_number', { ascending: true })
  if (error) throw error
  return (data ?? []) as SessionRow[]
}

// WEAK FLAGGED ITEMS

export async function getWeakFlaggedItems(user_id: string, test_type: string) {
  const { data, error } = await supabase
    .from('test_attempts')
    .select('responses, cluster, difficulty_tier')
    .eq('user_id', user_id)
    .eq('test_type', test_type)
    .eq('weak_flag', true)
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw error
  return data ?? []
}

// REFLECTIONS

export async function saveReflection(data: {
  user_id: string
  session_number: number
  prompt: string
  response: string
  word_count: number
}) {
  const { data: reflection, error } = await supabase
    .from('reflections')
    .upsert(data, { onConflict: 'user_id,session_number' })
    .select()
    .single()
  if (error) throw error
  return reflection
}

export async function getReflections(user_id: string) {
  const { data, error } = await supabase
    .from('reflections')
    .select('*')
    .eq('user_id', user_id)
    .order('session_number', { ascending: true })
  if (error) throw error
  return data ?? []
}

// TRANSFER CHECKINS

export async function saveTransferCheckin(data: {
  user_id: string
  session_number: 10 | 25
  answers: Record<string, unknown>
  ai_feedback?: string
}) {
  const { data: checkin, error } = await supabase
    .from('transfer_checkins')
    .upsert(data, { onConflict: 'user_id,session_number' })
    .select()
    .single()
  if (error) throw error
  return checkin
}

// BASELINE SCORES (session 1 practice_scores = { [olq_name]: number })

export async function getBaselineScores(user_id: string): Promise<Record<string, number> | null> {
  const { data, error } = await supabase
    .from('sessions')
    .select('practice_scores')
    .eq('user_id', user_id)
    .eq('session_number', 1)
    .single()
  if (error && error.code !== 'PGRST116') throw error
  const ps = data?.practice_scores
  if (!ps || typeof ps !== 'object' || Array.isArray(ps)) return null
  return ps as Record<string, number>
}

// LEADERBOARD RANK

export async function getUserRank(user_id: string): Promise<{ rank: number; total: number } | null> {
  const { data, error } = await supabase
    .rpc('get_user_rank', { p_user_id: user_id })
  if (error) {
    console.warn('[getUserRank]', error.message)
    return null
  }
  if (!data || data.length === 0) return null
  const row = data[0] as { rank: bigint | number | null; total: bigint | number | null }
  if (row.rank == null || row.total == null) return null
  return { rank: Number(row.rank), total: Number(row.total) }
}

// PURCHASES

export type PurchasePlan = 'practice' | 'journey'

export async function getUserPurchase(user_id: string): Promise<PurchasePlan | null> {
  const { data, error } = await supabase
    .from('purchases')
    .select('plan')
    .eq('user_id', user_id)
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) {
    console.warn('[getUserPurchase]', error.message)
    return null
  }
  return (data?.plan as PurchasePlan) ?? null
}

// Convenience: does user have access to the 30-day journey?
export async function hasJourneyAccess(user_id: string): Promise<boolean> {
  const plan = await getUserPurchase(user_id)
  return plan === 'journey'
}

// Convenience: does user have access to the dashboard shell at all?
// (Any paid plan — Practice Pass or Journey. Free/no-purchase users get none.)
export async function hasDashboardAccess(user_id: string): Promise<boolean> {
  const plan = await getUserPurchase(user_id)
  return plan === 'practice' || plan === 'journey'
}

export type DashboardTabAccess = {
  home: boolean
  progress: boolean
  insights: boolean
  practice: boolean
}

// Practice Pass unlocks Practice + Insights (built from the user's own test/practice
// history, which Practice Pass already promises). Home + Progress are tied to the
// 30-day curriculum, which only the Journey plan purchases.
export function dashboardTabAccess(plan: PurchasePlan | null): DashboardTabAccess {
  const journey = plan === 'journey'
  const anyPaid = plan === 'practice' || journey
  return {
    home: journey,
    progress: journey,
    insights: anyPaid,
    practice: anyPaid,
  }
}

// Write a purchase row after successful Razorpay payment
export async function recordPurchase(data: {
  user_id: string
  plan: PurchasePlan
  amount_paise: number
  razorpay_order_id: string
  razorpay_payment_id: string
}) {
  const { error } = await supabase
    .from('purchases')
    .insert({ ...data, status: 'active' })
  if (error) throw error
}

// SSB OUTCOMES

export async function saveSSBOutcome(data: {
  user_id: string
  board_date?: string
  outcome: 'recommended' | 'not_recommended' | 'pending'
  failure_reason?: 'psych' | 'gto' | 'interview' | 'dont_know' | 'everywhere' | null
}) {
  const { data: outcome, error } = await supabase
    .from('ssb_outcomes')
    .insert(data)
    .select()
    .single()
  if (error) throw error
  return outcome
}
