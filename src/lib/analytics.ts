import posthog from 'posthog-js'

export const track = (event: string, properties?: Record<string, unknown>) => {
  posthog.capture(event, properties)
}

// Identifies a signed-in user to PostHog by account id only. Never pass an email, a
// name or answers: PostHog is a third party in the US.
export const identifyUser = (userId: string) => {
  posthog.identify(userId)
}

// Forgets the signed-in user on this device, so the next person isn't merged with them.
export const resetAnalyticsUser = () => {
  posthog.reset()
}

export const EVENTS = {
  TEST_STARTED: 'test_started',
  TEST_COMPLETED: 'test_completed',
  SCORE_CARD_SHARED: 'score_card_shared',
  SIGNUP_COMPLETED: 'signup_completed',
  PAYMENT_COMPLETED: 'payment_completed',
  JOURNEY_ONBOARDING_STARTED: 'journey_onboarding_started',
  JOURNEY_ONBOARDING_COMPLETED: 'journey_onboarding_completed',
  SESSION_STARTED: 'session_started',
  SESSION_COMPLETED: 'session_completed',
  SESSION_ABANDONED: 'session_abandoned',
  AB_VARIANT_SEEN: 'ab_variant_seen',
} as const
