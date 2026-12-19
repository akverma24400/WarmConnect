import { useEffect, useState } from 'react'
import { ArrowRight, ShieldCheck, Snowflake, LoaderCircle, MailCheck, HandHeart, MapPin, PackageCheck } from 'lucide-react'
import { session, signIn, expire, registration } from './cloud'
import { city } from './Board'

export function SignIn({ children }) {
  const [phase, setPhase] = useState('loading')
  const [error, setError] = useState('')
  useEffect(() => {
    let timer
    let active = true
    function ended(event) {
      setPhase('login')
      setError(event.detail === 401 ? 'The API returned HTTP 401. Please sign in again.' : 'Your session ended. Please sign in again.')
    }
    window.addEventListener('warmconnect-expired', ended)
    session()
      .then((current) => {
        if (!active) return
        setPhase(current ? 'ready' : 'login')
        if (current) timer = setTimeout(expire, Math.max(1, current.end - Date.now() - 4000))
      })
      .catch((e) => {
        if (active) {
          setPhase('login')
          setError(e.message || 'Could not complete sign-in.')
        }
      })
    return () => {
      active = false
      clearTimeout(timer)
      window.removeEventListener('warmconnect-expired', ended)
    }
  }, [])
  function begin(intent) {
    setError('')
    signIn(intent).catch(() => {
      setError('Please allow session storage in your browser and try again.')
    })
  }

  if (phase === 'ready') return children
  if (phase === 'loading')
    return (
      <main className="loading" role="status">
        <LoaderCircle className="animate-spin" />
        Checking your session…
      </main>
    )
  return (
    <main className="wrap welcome">
      <div className="logo flex items-center">
        <img src="/logo.svg" alt="" />
        WarmConnect
      </div>
      <section className="hero">
        <p className="eyebrow">
          <Snowflake size={16} />
          {city} winter drive
        </p>
        <h1>
          Share the <em>warmth.</em>
        </h1>
        <p className="hero-copy">Donate winter essentials or pick up a bundle for a nearby shelter.</p>
        <div className="welcome-actions">
          {registration && (
            <button type="button" className="primary" onClick={() => begin('signup')}>
              Create account <ArrowRight size={17} aria-hidden="true" />
            </button>
          )}
          <button type="button" className={registration ? 'outline-btn' : 'primary'} onClick={() => begin('login')}>
            Sign in
          </button>
        </div>
        {registration && (
          <p className="verify-email">
            <MailCheck size={16} aria-hidden="true" />
            We’ll email you a code to verify your account.
          </p>
        )}
      </section>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <section className="welcome-steps" aria-labelledby="drive-steps">
        <h2 id="drive-steps">How the drive works</h2>
        <ol>
          <li>
            <span className="step-icon"><HandHeart size={24} /></span>
            <div>
              <h3>Offer a bundle</h3>
              <p>List blankets, jackets or winter kits and choose a shelter that can use them.</p>
            </div>
          </li>
          <li>
            <span className="step-icon"><MapPin size={23} /></span>
            <div>
              <h3>Pick it up</h3>
              <p>Reserve a nearby bundle for 15 minutes and show the donor your pickup code.</p>
            </div>
          </li>
          <li>
            <span className="step-icon"><PackageCheck size={23} /></span>
            <div>
              <h3>Deliver to a shelter</h3>
              <p>Bring the bundle to the shelter. The donor marks it delivered once the shelter confirms.</p>
            </div>
          </li>
        </ol>
      </section>
      <div className="signin-note">
        <ShieldCheck size={19} aria-hidden="true" />
        <p>All members can see pickup locations and notes. Meet in public and keep personal details private.</p>
      </div>
    </main>
  )
}
