// Only the cloud build uses Cognito. No password or client secret belongs in this app.
export const cloud = import.meta.env.MODE === 'cloud'
export const registration = import.meta.env.VITE_REGISTRATION === 'email'
export const apiBase = cloud ? import.meta.env.VITE_API_URL : ''
const auth = import.meta.env.VITE_AUTH_URL
const client = import.meta.env.VITE_CLIENT_ID
const redirect = window.location.origin + '/'
const prefix = 'warmconnect.auth.' + client
const pending = prefix + '.pending'
const tokenKey = prefix + '.session'

const base64url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)))

// Cognito hosts both forms. Each redirect gets a new state and PKCE challenge.
export async function signIn(intent = 'login') {
  const path = registration && intent === 'signup' ? '/signup' : '/oauth2/authorize'
  const verifier = random()
  const state = random()
  const challenge = base64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))
  sessionStorage.setItem(pending, JSON.stringify({ verifier, state, started: Date.now() }))
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: client,
    redirect_uri: redirect,
    scope: 'openid',
    state,
    code_challenge_method: 'S256',
    code_challenge: challenge,
  })
  location.assign(auth + path + '?' + params)
}

export function signOut() {
  sessionStorage.removeItem(tokenKey)
  sessionStorage.removeItem(pending)
  const params = new URLSearchParams({ client_id: client, logout_uri: redirect })
  location.replace(auth + '/logout?' + params)
}

export async function session() {
  const params = new URLSearchParams(location.search)
  const code = params.get('code')
  if (params.has('error') || params.has('code')) {
    history.replaceState(null, '', '/')
    const prior = JSON.parse(sessionStorage.getItem(pending) || 'null')
    sessionStorage.removeItem(pending)
    sessionStorage.removeItem(tokenKey)
    if (!code || !prior || prior.state !== params.get('state') || Date.now() - prior.started > 900000)
      throw Error('That link expired or was invalid. If you already verified your email, choose Sign in.')
    const res = await fetch(auth + '/oauth2/token', {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: client,
        code,
        redirect_uri: redirect,
        code_verifier: prior.verifier,
      }),
      signal: AbortSignal.timeout(12000),
    })
    if (!res.ok) throw Error('Cognito returned HTTP ' + res.status + '. Please sign in again.')
    const { access_token, expires_in } = await res.json()
    if (!access_token || !Number.isFinite(expires_in)) throw Error('Invalid sign-in response.')
    // Keep only this tab’s short-lived access token. Discard the refresh token.
    sessionStorage.setItem(
      tokenKey,
      JSON.stringify({ access: access_token, end: Date.now() + expires_in * 1000 }),
    )
  }
  const saved = JSON.parse(sessionStorage.getItem(tokenKey) || 'null')
  if (saved && saved.end > Date.now() + 5000) return saved
  sessionStorage.removeItem(tokenKey)
  return null
}

export function expire(status) {
  sessionStorage.removeItem(tokenKey)
  window.dispatchEvent(new CustomEvent('warmconnect-expired', { detail: status }))
}

export function headers(profile) {
  if (!cloud) return { 'X-Profile': profile }
  const saved = JSON.parse(sessionStorage.getItem(tokenKey) || 'null')
  if (!saved || saved.end <= Date.now()) {
    expire()
    throw Error('Sign in again.')
  }
  return { Authorization: 'Bearer ' + saved.access }
}
