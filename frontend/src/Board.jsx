import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Bookmark,
  Building2,
  CircleHelp,
  Clock3,
  Flame,
  HandHeart,
  HeartHandshake,
  House,
  MapPin,
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  Snowflake,
  X,
} from 'lucide-react'

const art = {
  Blankets: ['blankets.webp', 'oat'],
  Jackets: ['jackets.svg', 'mint'],
  'Winter kits': ['kits.svg', 'rose'],
}
export const defaultFilters = { query: '', category: '', shelter: '', urgent: false }
export const city = import.meta.env.VITE_CITY || 'Dehradun'
export const title = (item) => {
  const category = item.category.toLowerCase()
  return item.quantity + ' ' + (item.quantity === 1 ? category.slice(0, -1) : category)
}

export function Hero({ open }) {
  return (
    <section className="hero">
      <p className="eyebrow">
        <Snowflake size={16} /> {city} winter drive
      </p>
      <h1>
        Share the <em>warmth.</em>
      </h1>
      <p className="hero-copy">
        Give winter essentials a second home. Post a donation or help deliver one to a local shelter.
      </p>
      <div className="flex items-center gap-6">
        <button className="primary" onClick={() => open('post')}>
          <Plus size={19} />
          Post donation
        </button>
        <button className="help-link" onClick={() => open('help')}>
          <CircleHelp size={17} />
          How it works
        </button>
      </div>
    </section>
  )
}

export function Route({ item, shelter }) {
  return (
    <div className="route">
      <div>
        <MapPin />
        <span>
          <span className="sr-only">Collect from </span>
          {item.pickup}
        </span>
      </div>
      <div>
        <House />
        <span>
          <span className="sr-only">Deliver to </span>
          {shelter.name}
        </span>
      </div>
    </div>
  )
}

export function Timer({ expires, serverTime }) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const end = Date.now() + expires - serverTime
    const tick = () => setSeconds(Math.max(0, Math.ceil((end - Date.now()) / 1000)))
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [expires, serverTime])
  return (
    <span className="timer">
      <Clock3 size={15} />
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')} left
    </span>
  )
}

export function cardAction(item, profile) {
  const own = item.donor === profile
  if (item.status === 'available')
    return own ? ['Manage donation', 'details'] : ['Reserve pickup', 'reserve']
  if (item.status === 'reserved') {
    if (own) return ['Verify handoff', 'handoff']
    if (profile === item.volunteer) return ['View pickup code', 'code']
  }
  if (item.status === 'transit' && own) return ['Confirm delivery', 'deliver']
  return ['View details', 'details']
}

export function DonationCard({ item, drive, open }) {
  const { data, profile, submit, busy } = drive
  const shelter = data.shelters.find((s) => s.id === item.shelter)
  const [label, action] = cardAction(item, profile)
  const [image, tint] = art[item.category]
  const status = { reserved: 'Reserved', transit: 'In transit', delivered: 'Delivered' }[item.status]
  return (
    <article className="card">
      <div className={'art ' + tint}>
        <div className="flakes" aria-hidden="true">
          <Snowflake />
          <Snowflake />
          <Snowflake />
        </div>
        <img src={'/' + image} alt="" />
        {status ? (
          <span className="tag">{status}</span>
        ) : (
          item.urgent && (
            <span className="tag urgent">
              <Flame size={14} fill="currentColor" />
              Urgent
            </span>
          )
        )}
        <button
          className={'save ' + (item.saved ? 'marked' : '')}
          onClick={() => submit(item.saved ? 'unsave' : 'save', item.id)}
          disabled={busy}
          aria-label={(item.saved ? 'Unsave ' : 'Save ') + title(item)}
          aria-pressed={item.saved}
        >
          <Bookmark size={18} fill={item.saved ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="card-body">
        <div className="flex items-center justify-between gap-2">
          <h3>{title(item)}</h3>
          {item.expires ? (
            <Timer {...item} serverTime={data.serverTime} />
          ) : (
            item.donor === profile && <span className="own">Your post</span>
          )}
        </div>
        <Route item={item} shelter={shelter} />
        <button className="outline-btn" onClick={() => open(action, item.id)}>
          {label} <ArrowRight size={17} />
        </button>
      </div>
    </article>
  )
}

function Empty({ icon: Icon, title, subtitle, action, label }) {
  return (
    <div className="empty">
      <Icon size={34} />
      <h3>{title}</h3>
      <p>{subtitle}</p>
      <button className="outline-btn" onClick={action}>
        {label}
      </button>
    </div>
  )
}

export function Board({ drive, open, filters, setFilters }) {
  const { donations, shelters } = drive.data
  const { query, category, shelter, urgent } = filters
  const target = shelters.find((s) => s.id === shelter)
  const active = [category, target?.name, urgent].filter(Boolean).length
  const matches = donations.filter((item) => {
    const site = shelters.find((s) => s.id === item.shelter)
    const text = [item.category, item.pickup, item.note, site.name, site.area].join(' ').toLowerCase()
    return (
      item.status === 'available' &&
      (!category || item.category === category) &&
      (!shelter || item.shelter === shelter) &&
      (!urgent || item.urgent) &&
      text.includes(query.trim().toLowerCase())
    )
  })
  const clear = () => setFilters(defaultFilters)
  return (
    <>
      <Hero open={open} />
      <section className="board">
        <div className="tools">
          <h2>
            Available pickups{' '}
            <span className="count" aria-live="polite">
              {matches.length}
            </span>
          </h2>
          <div className="searchbox">
            <label className="search">
              <Search size={18} />
              <input
                type="search"
                placeholder="Search items or places"
                aria-label="Search pickups"
                value={query}
                onChange={(e) => setFilters({ ...filters, query: e.target.value })}
              />
            </label>
            <button className={active ? 'neutral filtered' : 'neutral'} onClick={() => open('filters')}>
              <SlidersHorizontal size={17} />
              Filters{active ? ' (' + active + ')' : ''}
            </button>
          </div>
        </div>
        {active > 0 && (
          <div className="flex flex-wrap gap-2 mb-5">
            {Object.entries({ category, shelter: target?.name, urgent: urgent && 'Urgent only' }).map(
              ([key, value]) =>
                value && (
                  <button
                    className="chip"
                    key={key}
                    onClick={() => setFilters({ ...filters, [key]: defaultFilters[key] })}
                  >
                    {value}
                    <X size={14} />
                  </button>
                ),
            )}
          </div>
        )}
        <div className="grid-cards">
          {matches.map((item) => (
            <DonationCard key={item.id} {...{ item, drive, open }} />
          ))}
        </div>
        {!matches.length &&
          (query || active ? (
            <Empty
              icon={Search}
              title="No matching pickups"
              subtitle="Try a different search or clear your filters."
              action={clear}
              label="Clear search and filters"
            />
          ) : (
            <Empty
              icon={HandHeart}
              title={donations.length ? 'All caught up' : 'Start the winter drive'}
              subtitle={
                donations.length
                  ? 'Every donation has a volunteer. Add another donation to the board.'
                  : 'Post the first bundle so a volunteer can collect it.'
              }
              action={() => open('post')}
              label="Post donation"
            />
          ))}
      </section>
    </>
  )
}

export function Activity({ drive, open, tab, setTab, navigate }) {
  const { data, profile } = drive
  const groups = {
    'My pickups': data.donations.filter((d) => d.volunteer === profile),
    'My donations': data.donations.filter((d) => d.donor === profile),
    Saved: data.donations.filter((d) => d.saved),
  }
  const empty = {
    'My pickups': [
      Package,
      'No pickups yet',
      'Reserve a donation to see its pickup code and track delivery.',
    ],
    'My donations': [
      HandHeart,
      'No donations yet',
      'Post a bundle of winter essentials for a volunteer to collect.',
    ],
    Saved: [Bookmark, 'No saved items', 'Use the bookmark on a donation to keep it here.'],
  }
  const [icon, title, subtitle] = empty[tab]
  const donating = tab === 'My donations'
  return (
    <section className="page">
      <div className="tools">
        <h1>My activity</h1>
        <button className="primary" onClick={() => open('post')}>
          <Plus size={18} />
          Post donation
        </button>
      </div>
      <div className="tabs">
        {Object.entries(groups).map(([name, list]) => (
          <button key={name} aria-pressed={name === tab} onClick={() => setTab(name)}>
            {name}
            <span>{list.length}</span>
          </button>
        ))}
      </div>
      <div className="grid-cards">
        {groups[tab].map((item) => (
          <DonationCard key={item.id} {...{ item, drive, open }} />
        ))}
      </div>
      {!groups[tab].length && (
        <Empty
          {...{ icon, title, subtitle }}
          action={() => (donating ? open('post') : navigate('Pickup board'))}
          label={donating ? 'Post donation' : 'Find a pickup'}
        />
      )}
    </section>
  )
}

export function Shelters({ data, find }) {
  const total = data.donations
    .filter((d) => d.status === 'delivered')
    .reduce((sum, d) => sum + d.quantity, 0)
  return (
    <section className="page">
      <h1>Community shelters</h1>
      <p className="intro">Follow the winter drive in {city}. Each winter kit counts as one item.</p>
      <div className="impact">
        <HeartHandshake size={32} />
        <div>
          <strong>
            {total} {total === 1 ? 'item' : 'items'} delivered
          </strong>
          <p>Across {data.shelters.length} local shelters</p>
        </div>
      </div>
      <div className="grid-cards">
        {data.shelters.map((site, i) => {
          const list = data.donations.filter((d) => d.shelter === site.id)
          const available = list.filter((d) => d.status === 'available').length
          const delivered = list
            .filter((d) => d.status === 'delivered')
            .reduce((sum, d) => sum + d.quantity, 0)
          return (
            <article className="card site" key={site.id}>
              <span className={'badge ' + ['oat', 'mint', 'rose'][i]}>
                <Building2 size={26} />
              </span>
              <h3>{site.name}</h3>
              <p>
                <MapPin size={16} />
                {site.area}, {city}
              </p>
              <div className="figures">
                <div>
                  <strong>{available}</strong>Open pickups
                </div>
                <div>
                  <strong>{delivered}</strong>Items delivered
                </div>
              </div>
              <button className="outline-btn" disabled={!available} onClick={() => find(site.id)}>
                {available ? 'View pickups' : 'No open pickups'}
                <ArrowRight size={17} />
              </button>
            </article>
          )
        })}
      </div>
    </section>
  )
}
