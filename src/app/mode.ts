// Explicit demo mode remains available even when local live configuration exists.
const requested = import.meta.env.VITE_APP_MODE
if (requested && !['demo', 'live'].includes(requested)) throw new Error('Invalid application mode')
export const liveMode = requested === 'live' || (!requested &&
  !!(import.meta.env.VITE_SUPABASE_URL || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY))
