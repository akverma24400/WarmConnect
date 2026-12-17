import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ChevronDown, CircleCheck, Heart, LoaderCircle, RotateCw } from 'lucide-react'
import { useDrive } from './useDrive'
import { Board, Activity, Shelters, defaultFilters, city } from './Board'
import { Dialogs } from './Dialogs'
import './styles.css'

const pages = ['Pickup board', 'My activity', 'Shelters']
const notices = {
  save: 'Saved to My activity',
  unsave: 'Removed from saved',
  post: 'Donation posted',
  handoff: 'Code verified. Pickup is in transit.',
  deliver: 'Delivery confirmed. Shelter totals updated.',
  remove: 'Donation removed',
  release: 'Pickup released',
}

function App({ profile, setProfile }) {
  const drive = useDrive(profile)
  const { data, busy, offline, refresh, error, clearError, act } = drive
  const [page, setPage] = useState(pages[0])
  const [tab, setTab] = useState('My pickups')
  const [filters, setFilters] = useState(defaultFilters)
  const [modal, setModal] = useState(null)
  const [toast, setToast] = useState(null)

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 2800)
    return () => clearTimeout(timer)
  }, [toast])

  function open(type, id) {
    clearError()
    setToast(null)
    setModal({ type, id })
  }
  function close() {
    clearError()
    setModal(null)
  }
  function navigate(target) {
    setPage(target)
    setFilters(defaultFilters)
    window.scrollTo(0, 0)
    refresh()
  }
  function switchUser(id) {
    close()
    sessionStorage.setItem('warmconnect.profile', id)
    setProfile(id)
  }
  async function submit(action, id, body) {
    const result = await act(action, id, body)
    if (!result) return
    close()
    if (action === 'reserve') {
      setPage('My activity')
      setTab('My pickups')
      window.scrollTo(0, 0)
      open('code', id)
    } else {
      if (action === 'post') {
        setPage('My activity')
        setTab('My donations')
        window.scrollTo(0, 0)
      }
      setToast({ message: notices[action] })
    }
  }

  if (!data)
    return (
      <main className="loading" role="status">
        {offline ? (
          <>
            <h2>Couldn’t reach the pickup board</h2>
            <p>Start the local server and try again.</p>
            <button className="primary" onClick={refresh}>
              <RotateCw size={18} />
              Try again
            </button>
          </>
        ) : (
          <>
            <LoaderCircle className="animate-spin" />
            Loading WarmConnect…
          </>
        )}
      </main>
    )

  const person = data.people.find((p) => p.id === profile)
  const context = { ...drive, profile, submit }
  return (
    <>
      <header className="topbar">
        <div className="wrap header-inner">
          <button className="logo" onClick={() => navigate('Pickup board')} aria-label="WarmConnect home">
            <img src="/logo.svg" alt="" />
            WarmConnect
          </button>
          <nav aria-label="Main">
            {pages.map((name) => (
              <button
                key={name}
                aria-current={page === name ? 'page' : undefined}
                onClick={() => navigate(name)}
              >
                {name}
              </button>
            ))}
          </nav>
          <button
            className="profile"
            title="Switch demo profile"
            aria-label={'Switch demo profile, ' + person.name}
            onClick={() => open('profiles')}
            disabled={busy}
          >
            <span className={'avatar ' + profile}>
              {person.name
                .split(' ')
                .map((n) => n[0])
                .join('')}
            </span>
            <span className="profile-label">{person.name}</span>
            <ChevronDown size={16} />
          </button>
        </div>
      </header>
      <main className="wrap">
        {(offline || (error && !modal)) && (
          <div className="error flex flex-wrap items-center gap-3" role="alert">
            {offline ? 'Connection lost. Showing the last available board.' : error}
            <button
              className="underline"
              onClick={() => {
                clearError()
                refresh()
              }}
            >
              Refresh
            </button>
          </div>
        )}
        {page === 'Pickup board' && <Board drive={context} {...{ open, filters, setFilters }} />}
        {page === 'My activity' && <Activity drive={context} {...{ open, tab, setTab, navigate }} />}
        {page === 'Shelters' && (
          <Shelters
            data={data}
            find={(shelter) => {
              navigate('Pickup board')
              setFilters({ ...defaultFilters, shelter })
            }}
          />
        )}
      </main>
      <footer className="wrap">
        <span>
          <Heart size={15} fill="currentColor" />
          WarmConnect · {city}
        </span>
        <button onClick={() => open('profiles')}>Local demo · Switch profile</button>
      </footer>
      {modal && (
        <Dialogs
          key={modal.type}
          drive={context}
          {...{ modal, filters, setFilters, close, open, switchUser }}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          <CircleCheck size={19} />
          {toast.message}
        </div>
      )}
    </>
  )
}

function Root() {
  const [profile, setProfile] = useState(() => sessionStorage.getItem('warmconnect.profile') || 'ravi')
  return <App key={profile} profile={profile} setProfile={setProfile} />
}
createRoot(document.getElementById('root')).render(<Root />)
