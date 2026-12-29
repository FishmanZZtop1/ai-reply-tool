// Companion-only replacement for apiClient's ./supabaseClient import. The website
// owns token refresh, session persistence and OAuth callback processing.
const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export function assertSupabaseConfigured() {
    if (!url || !anonKey || new URL(url).protocol !== 'https:') throw new Error('Supabase is unavailable.')
}

function siteToken() {
    // Same default storage key as the installed SupabaseClient. Do not enumerate localStorage.
    const key = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`
    const token = JSON.parse(localStorage.getItem(key))?.access_token
    return typeof token === 'string' && token ? token : null
}

export const supabase = {
    auth: {
        getSession() {
            return { data: { session: { access_token: siteToken() } } }
        },
    },
}

export async function verifySession() {
    assertSupabaseConfigured()
    const token = siteToken()
    if (!token) return null

    // Supabase Auth getUser(jwt) REST endpoint. Never trust the local session's user.id.
    const response = await fetch(new URL('/auth/v1/user', url), {
        headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
        credentials: 'omit',
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
    })
    if ([401, 403].includes(response.status)) return null
    if (!response.ok) throw new Error('Account verification failed.')
    const { id } = await response.json()
    if (typeof id !== 'string' || !id) return null
    return { id, isCurrent: () => token === siteToken() }
}
