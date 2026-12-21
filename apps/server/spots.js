// Marks where Claude is working. Studio sends the spots, this finds and follows the elements.
;(() => {
  const params = new URLSearchParams(location.search)
  const studio = params.get('picker')
  if (!studio || parent === window) return
  const attrs = ['data-studio-use', 'data-studio-loc']
  const host = document.createElement('div')
  host.dataset.studioOverlay = ''
  host.style.cssText = 'position:fixed;inset:0;z-index:2147483646;pointer-events:none'
  const shade = host.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = `
    .spot { position: fixed; border-radius: 8px; box-sizing: border-box; border: 2px solid var(--ink);
      background: color-mix(in srgb, var(--ink) 7%, transparent); }
    .working, .finding { --ink: #7747e8 } .added, .next { --ink: #686579 } .changed { --ink: #16835a }
    .added.spot, .next.spot { border-style: dashed }
    .tag, .pill { font: 600 12px/1.3 system-ui, sans-serif; color: white; background: var(--ink); }
    .tag { position: fixed; padding: 4px 9px; border-radius: 7px; white-space: nowrap; max-width: 90vw;
      overflow: hidden; text-overflow: ellipsis; box-sizing: border-box }
    .pills { position: fixed; bottom: 16px; inset-inline: 12px; display: grid; gap: 6px; justify-items: center }
    .pill { border: 0; padding: 8px 14px; border-radius: 20px; box-shadow: 0 3px 14px #20183833; margin: 0 }
    button.pill { pointer-events: auto; cursor: pointer }
    [hidden] { display: none !important }
    @media (prefers-reduced-motion: no-preference) {
      .working.spot { animation: glow 1.5s ease-in-out infinite alternate }
      .finding { animation: breathe 1.2s ease-in-out infinite alternate }
      .changed.spot { animation: land 0.5s ease-out }
    }
    @keyframes glow { from { box-shadow: 0 0 0 0 #7747e800 } to { box-shadow: 0 0 0 5px #7747e82e, 0 0 26px #7747e85c } }
    @keyframes breathe { to { opacity: 0.72 } }
    @keyframes land { from { box-shadow: 0 0 0 12px #16835a55 } to { box-shadow: 0 0 0 0 #16835a00 } }`
  const pills = document.createElement('div')
  pills.className = 'pills'
  pills.setAttribute('role', 'status')
  shade.append(style, pills)
  document.documentElement.append(host)

  const entries = new Map()
  let frame = 0

  function range(el, attr) {
    const at = /^(.+):(\d+)-(\d+)$/.exec(el.getAttribute(attr) || '')
    return at && { el, attr, file: at[1], from: Number(at[2]), to: Number(at[3]) }
  }
  const outermost = (list) => {
    const els = new Set(list.map((r) => r.el))
    return list.filter((r, i) => {
      if (list.findIndex((other) => other.el === r.el) !== i) return false
      for (let up = r.el.parentElement; up; up = up.parentElement) if (els.has(up)) return false
      return true
    })
  }
  // Neighbours from one range share a box. Repeats of the same line, as in a list, get one each.
  function group(list) {
    const seen = new Map(),
      groups = new Map()
    for (const r of list) {
      const parentSeen = seen.get(r.el.parentNode) ?? new Map()
      seen.set(r.el.parentNode, parentSeen)
      const line = r.from + '-' + r.to
      const turn = parentSeen.get(line) ?? 0
      parentSeen.set(line, turn + 1)
      const parentGroups = groups.get(r.el.parentNode) ?? []
      groups.set(r.el.parentNode, parentGroups)
      ;(parentGroups[turn] ??= []).push(r.el)
    }
    return [...groups.values()].flat()
  }
  function path(el) {
    const steps = []
    for (; el.parentElement; el = el.parentElement)
      steps.unshift([...el.parentElement.children].indexOf(el))
    return steps
  }
  function find(entry) {
    const { spot } = entry
    entry.anchors = []
    entry.groups = []
    if (!spot.file) return
    const all = [...document.querySelectorAll('[data-studio-use],[data-studio-loc]')]
      .flatMap((el) => attrs.map((attr) => range(el, attr)))
      .filter((r) => r?.file === spot.file)
    if (spot.nth !== undefined) {
      const same = all.filter((r) => r.from === spot.from && r.to === spot.to)
      const one = same[spot.nth] ?? same[0]
      if (one) entry.anchors = [one]
    } else {
      const inside = outermost(all.filter((r) => r.from >= spot.from && r.to <= spot.to))
      if (inside.length) entry.anchors = inside
      else {
        const around = all.filter((r) => r.from <= spot.from && r.to >= spot.to)
        const size = Math.min(...around.map((r) => r.to - r.from))
        // Marking most of the page says nothing. The part is not rendered now, like a closed cart.
        entry.groups = around
          .filter((r) => r.to - r.from === size)
          .filter(({ el }) => el.offsetWidth * el.offsetHeight < innerWidth * innerHeight * 0.6)
          .map((r) => [r.el])
        return
      }
    }
    entry.groups = group(entry.anchors)
    entry.path = path(entry.anchors[0]?.el ?? document.documentElement)
  }
  // Edits move lines. Remember where the marked elements are now, for after a reload.
  function follow(entry) {
    const now = entry.anchors.map((r) => range(r.el, r.attr)).filter((r) => r?.file === entry.spot.file)
    if (!now.length) return
    const from = Math.min(...now.map((r) => r.from))
    const to = Math.max(...now.map((r) => r.to))
    if (entry.spot.from === from && entry.spot.to === to) return
    Object.assign(entry.spot, { from, to })
    parent.postMessage(
      { type: 'moved', id: entry.spot.id, from, to, generation: params.get('generation') },
      studio,
    )
  }
  // A script edit makes Vue rebuild the component. Its new element sits in the same place.
  function recover(entry) {
    if (entry.anchors.length === 1) {
      const [old] = entry.anchors
      const el = entry.path.reduce((node, step) => node?.children[step], document.documentElement)
      const at = el && el.localName === old.el.localName && range(el, old.attr)
      if (at && at.file === entry.spot.file) {
        entry.anchors = [at]
        entry.groups = [[el]]
        return
      }
    }
    find(entry)
  }
  function union(els) {
    const rects = els.map((el) => el.getBoundingClientRect()).filter((r) => r.width && r.height)
    if (!rects.length) return
    const left = Math.min(...rects.map((r) => r.left)),
      top = Math.min(...rects.map((r) => r.top))
    return {
      left,
      top,
      right: Math.max(...rects.map((r) => r.right)),
      bottom: Math.max(...rects.map((r) => r.bottom)),
    }
  }
  const words = {
    finding: () => 'Finding the right spot…',
    working: (label) => 'Working on ' + label,
    added: (label) => 'Added · ' + label,
    next: (label) => 'Up next · ' + label,
    changed: (label) => '✓ ' + label,
  }
  const put = (el, props) => {
    for (const key in props) if (el.style[key] !== props[key]) el.style[key] = props[key]
  }
  function erase(entry) {
    for (const el of [...entry.boxes, entry.tag, entry.pill]) el.remove()
    entry.boxes = []
  }
  function draw(entry, now) {
    if (entry.spent) return
    const { spot } = entry
    const lost = entry.groups.some((els) => els.some((el) => !el.isConnected))
    if (lost) recover(entry)
    else if (!entry.groups.length && now > entry.retry) {
      find(entry)
      entry.retry = now + 250
    } else follow(entry)
    const rects = entry.groups.map(union).filter(Boolean)
    if (spot.state === 'changed') {
      // After a reload the shop may still be fetching its products.
      entry.until ??= now + (rects.length ? 2800 : 5000)
      if (rects.length && !entry.landed) {
        entry.landed = true
        entry.until = now + 2800
      }
      if (now > entry.until) {
        entry.spent = true
        return erase(entry)
      }
    }
    while (entry.boxes.length > rects.length) entry.boxes.pop().remove()
    while (entry.boxes.length < rects.length) {
      const box = document.createElement('div')
      shade.insertBefore(box, pills)
      entry.boxes.push(box)
    }
    rects.forEach((r, i) => {
      const box = entry.boxes[i]
      const name = 'spot ' + spot.state
      if (box.className !== name) box.className = name
      put(box, {
        left: r.left - 4 + 'px',
        top: r.top - 4 + 'px',
        width: r.right - r.left + 8 + 'px',
        height: r.bottom - r.top + 8 + 'px',
      })
    })
    const text = words[spot.state](spot.label)
    const seen = rects.find(
      (r) => r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth,
    )
    entry.tag.hidden = !seen
    if (seen) {
      entry.tag.className = 'tag ' + spot.state
      if (entry.tag.textContent !== text) entry.tag.textContent = text
      put(entry.tag, {
        left: Math.max(4, Math.min(seen.left - 4, innerWidth - entry.tag.offsetWidth - 4)) + 'px',
        // Above the element, below it near the top edge, or inside when it fills the view.
        top:
          (seen.top >= 36
            ? seen.top - 32
            : seen.bottom + 40 < innerHeight
              ? Math.max(4, seen.bottom + 8)
              : 4) + 'px',
      })
    }
    entry.pill.hidden = !!seen || (spot.state === 'changed' && !rects.length && !entry.waited)
    if (!entry.pill.hidden) {
      const away = rects[0]
      entry.pill.className = 'pill ' + spot.state
      entry.pill.disabled = !away
      const note =
        text +
        (away ? (away.top < 0 ? ' ↑' : ' ↓') : spot.state === 'finding' ? '' : ' · not visible here')
      if (entry.pill.textContent !== note) entry.pill.textContent = note
    }
    // Give the page a moment before saying that something is not visible.
    entry.waited ||= now > entry.born + 1200
  }
  function loop(now) {
    for (const entry of entries.values()) draw(entry, now)
    frame = [...entries.values()].some((entry) => !entry.spent) ? requestAnimationFrame(loop) : 0
  }
  window.addEventListener('message', (e) => {
    if (e.source !== parent || e.origin !== studio || e.data?.type !== 'spots') return
    const spots = e.data.spots
    for (const [id, entry] of entries)
      if (!spots.some((spot) => spot.id === id)) {
        erase(entry)
        entries.delete(id)
      }
    for (const spot of spots) {
      const entry = entries.get(spot.id)
      if (entry) Object.assign(entry.spot, { state: spot.state, label: spot.label })
      else {
        const tag = document.createElement('div')
        const pill = document.createElement('button')
        const made = { spot: { ...spot }, tag, pill, boxes: [], retry: 0, born: performance.now() }
        pill.type = 'button'
        pill.addEventListener('click', (event) => {
          event.stopPropagation()
          made.groups.flat()[0]?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        })
        shade.insertBefore(tag, pills)
        pills.append(pill)
        find(made)
        entries.set(spot.id, made)
      }
    }
    if (!frame && entries.size) frame = requestAnimationFrame(loop)
  })
})()
