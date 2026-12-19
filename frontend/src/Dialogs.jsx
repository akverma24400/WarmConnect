import { cloud } from './cloud'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  Clipboard,
  HandHeart,
  MapPin,
  PackageCheck,
  Plus,
  X,
} from 'lucide-react'
import { Route, Timer, cardAction, defaultFilters, title } from './Board'

function Modal({ heading, close, children, busy, error }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) close()
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) close()
      }}
      aria-labelledby="dialog-heading"
    >
      <div className="sheet">
        <div className="flex items-center justify-between gap-2">
          <h2 id="dialog-heading">{heading}</h2>
          <button type="button" className="close" aria-label="Close dialog" onClick={close} disabled={busy}>
            <X size={20} />
          </button>
        </div>
        {children}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
    </dialog>
  )
}

function Fields({ data, filters }) {
  return (
    <>
      <label>
        Item type
        <select name="category" required={!filters} defaultValue={filters?.category || ''}>
          <option value="" disabled={!filters}>
            {filters ? 'All items' : 'Choose an item'}
          </option>
          {data.categories.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      <label>
        Destination shelter
        <select name="shelter" required={!filters} defaultValue={filters?.shelter || ''}>
          <option value="" disabled={!filters}>
            {filters ? 'All shelters' : 'Choose a shelter'}
          </option>
          {data.shelters.map((s) => (
            <option value={s.id} key={s.id}>
              {s.name} · {s.area}
            </option>
          ))}
        </select>
      </label>
    </>
  )
}

function PostForm({ drive }) {
  function post(event) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    drive.submit('post', null, {
      ...fields,
      quantity: Number(fields.quantity),
      urgent: Boolean(fields.urgent),
    })
  }
  return (
    <form onSubmit={post}>
      {cloud && (
        <p className="hint">
          All members can read your pickup location and note. Choose a public meeting point and omit
          personal contact details.
        </p>
      )}
      <Fields data={drive.data} />
      <label>
        Quantity
        <input name="quantity" type="number" min="1" max="100" defaultValue="1" required />
      </label>
      <label>
        Pickup location
        <input
          name="pickup"
          required
          minLength="3"
          maxLength="80"
          placeholder="e.g. Main gate, Rajpur Road"
        />
      </label>
      <label>
        Pickup note <span>(optional)</span>
        <textarea
          name="note"
          maxLength="240"
          rows="2"
          placeholder="Item condition, sizes or meeting instructions"
        />
      </label>
      <label className="checkbox">
        <input type="checkbox" name="urgent" /> Mark this pickup as urgent
      </label>
      <button className="primary" disabled={drive.busy}>
        <Plus size={18} />
        Post donation
      </button>
    </form>
  )
}

function Help() {
  const items = [
    [
      HandHeart,
      'Post or reserve a donation',
      'List a bundle, or choose another person’s donation and reserve it for pickup.',
    ],
    [
      MapPin,
      'Meet at the pickup point',
      'Show your six-digit code to the donor before the timer ends. They enter it under My activity → My donations.',
    ],
    [
      PackageCheck,
      'Confirm it arrived',
      'Deliver the bundle to the listed shelter. Once the shelter confirms receipt, the donor marks it delivered.',
    ],
  ]
  return (
    <div className="how">
      {items.map(([Icon, heading, copy]) => (
        <div key={heading}>
          <Icon size={24} />
          <div>
            <strong>{heading}</strong>
            <p>{copy}</p>
          </div>
        </div>
      ))}
      <p className="hint">
        {cloud
          ? 'Only another member can reserve your donation. All members can read pickup details, so choose a public meeting point.'
          : 'Trying it on your own? Switch profiles using the avatar at the top. Neha posted the six sample donations.'}
      </p>
    </div>
  )
}

function PickupCode({ item, data }) {
  const [copy, setCopy] = useState('Copy')
  const donor = data.people.find((p) => p.id === item.donor).name
  async function copyCode() {
    try {
      await navigator.clipboard.writeText(item.code)
      setCopy('Copied')
    } catch {
      setCopy('Select the code to copy')
    }
  }
  return (
    <>
      <div className="code-box">
        <Timer expires={item.expires} serverTime={data.serverTime} />
        <strong>{item.code}</strong>
        <button onClick={copyCode} className="help-link">
          {copy === 'Copied' ? <Check size={15} /> : <Clipboard size={15} />}
          {copy}
        </button>
      </div>
      <p>
        Show this code to <b>{donor}</b> at pickup. Your reservation expires when the timer ends.
      </p>
      {!cloud && (
        <p className="hint">To try the handoff, switch to {donor} and open My activity → My donations.</p>
      )}
    </>
  )
}

function ItemActions({ drive, modal, open, close }) {
  const { data, profile, submit, busy } = drive
  const { type, id } = modal
  const item = data.donations.find((d) => d.id === id)
  const expected = item && cardAction(item, profile)[1]
  const valid =
    expected === type ||
    (type === 'release' && expected === 'code') ||
    (type === 'remove' && item?.donor === profile && item.status === 'available')
  if (!valid) {
    return (
      <div className="details">
        <p>
          {item?.status === 'transit' && type === 'code'
            ? 'The donor verified your code. You can deliver this bundle now.'
            : 'The status of this pickup changed. Check the latest details on the board.'}
        </p>
        <button className="neutral" onClick={close}>
          Got it
        </button>
      </div>
    )
  }
  const site = data.shelters.find((s) => s.id === item.shelter)
  const name = (id) => data.people.find((p) => p.id === id)?.name
  return (
    <div className="details">
      <div className="summary">
        <h3>{title(item)}</h3>
        <Route item={item} shelter={site} />
        {item.note && <p>{item.note}</p>}
      </div>
      {type === 'reserve' && (
        <>
          <p>
            Reserve this bundle from <b>{name(item.donor)}</b> for {data.holdMinutes}{' '}
            {data.holdMinutes === 1 ? 'minute' : 'minutes'}. You’ll get a six-digit pickup code.
          </p>
          <button className="primary" disabled={busy} onClick={() => submit('reserve', id)}>
            Confirm reservation <ArrowRight size={17} />
          </button>
        </>
      )}
      {type === 'code' && (
        <>
          <PickupCode item={item} data={data} />
          <button className="danger" onClick={() => open('release', id)}>
            Release pickup
          </button>
        </>
      )}
      {type === 'release' && (
        <>
          <p>This will return the bundle to the board for another volunteer.</p>
          <button className="primary" disabled={busy} onClick={() => submit('release', id)}>
            Confirm release
          </button>
        </>
      )}
      {type === 'remove' && (
        <>
          <p>This will permanently remove your listing from the board.</p>
          <button className="primary" disabled={busy} onClick={() => submit('remove', id)}>
            Remove donation
          </button>
        </>
      )}
      {type === 'handoff' && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit('handoff', id, { code: e.currentTarget.elements.code.value })
          }}
        >
          <p>
            Enter the code shown by <b>{name(item.volunteer)}</b> when you give them the items.
          </p>
          <label>
            Pickup code
            <input
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="6 digits"
              required
            />
          </label>
          <button className="primary" disabled={busy}>
            Verify code <Check size={17} />
          </button>
        </form>
      )}
      {type === 'deliver' && (
        <>
          <p>
            Has <b>{site.name}</b> confirmed receipt from <b>{name(item.volunteer)}</b>? This will add{' '}
            {item.quantity} to the shelter’s delivered total.
          </p>
          <button className="primary" onClick={() => submit('deliver', id)} disabled={busy}>
            Mark as delivered <Check size={17} />
          </button>
        </>
      )}
      {type === 'details' && (
        <>
          <p>
            Posted by {name(item.donor)}
            {item.volunteer && ' · Volunteer ' + name(item.volunteer)}
          </p>
          {item.status === 'available' && (
            <>
              <p>Waiting for a volunteer. {!cloud && 'Switch profiles to try reserving your donation.'}</p>
              <button className="danger" onClick={() => open('remove', id)}>
                Remove donation
              </button>
            </>
          )}
          {item.status === 'reserved' && <p>Another volunteer has reserved this bundle.</p>}
          {item.status === 'transit' && (
            <p>In transit. The donor can confirm delivery after the shelter receives the items.</p>
          )}
          {item.status === 'delivered' && (
            <p className="hint">Delivery confirmed. These items are included in the shelter’s total.</p>
          )}
        </>
      )}
    </div>
  )
}

export function Dialogs({ modal, drive, filters, setFilters, close, open, switchUser }) {
  const { type } = modal
  const { busy, error, data, profile } = drive
  const headings = {
    post: 'Post a donation',
    help: 'How it works',
    profiles: 'Switch demo profile',
    filters: 'Filter pickups',
    reserve: 'Reserve pickup',
    code: 'Your pickup code',
    release: 'Release pickup?',
    handoff: 'Verify handoff',
    deliver: 'Confirm delivery',
    details: 'Donation details',
    remove: 'Remove donation?',
  }
  function filter(event) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    setFilters({ ...filters, ...values, urgent: Boolean(values.urgent) })
    close()
  }
  let content
  if (!cloud && type === 'profiles')
    content = (
      <div className="profiles">
        <p>Try posting and collecting donations as different people. Each tab remembers its own profile.</p>
        {data.people.map((p) => (
          <button key={p.id} onClick={() => switchUser(p.id)}>
            <span className={'avatar ' + p.id}>
              {p.name
                .split(' ')
                .map((n) => n[0])
                .join('')}
            </span>
            {p.name}
            {p.id === profile ? <Check size={18} /> : <ChevronRight size={18} />}
          </button>
        ))}
      </div>
    )
  else if (type === 'filters')
    content = (
      <form onSubmit={filter}>
        <Fields data={data} filters={filters} />
        <label className="checkbox">
          <input type="checkbox" defaultChecked={filters.urgent} name="urgent" />
          Urgent pickups only
        </label>
        <div className="flex gap-3">
          <button
            type="button"
            className="neutral flex-1"
            onClick={() => {
              setFilters({ ...defaultFilters, query: filters.query })
              close()
            }}
          >
            Reset
          </button>
          <button type="submit" className="primary flex-1">
            Apply filters
          </button>
        </div>
      </form>
    )
  else if (type === 'help') content = <Help />
  else if (type === 'post') content = <PostForm drive={drive} />
  else content = <ItemActions {...{ drive, modal, open, close }} />
  return (
    <Modal {...{ close, busy, error }} heading={headings[type]}>
      {content}
    </Modal>
  )
}
