;(() => {
  const params = new URLSearchParams(location.search)
  const studio = params.get('picker')
  if (!studio || parent === window) return
  let active = false
  let textMode = false
  window.addEventListener('keydown', (e) => {
    if (active && e.key === 'Escape') send({ type: 'escape' })
  })
  function pick(node) {
    if (!textMode) return node.closest('button,a,input,select,textarea') || node
    const text = node.innerText?.trim()
    return text &&
      text.length <= 500 &&
      [...node.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
      ? node
      : null
  }
  let hovered
  const box = document.createElement('div')
  box.style.cssText =
    'position:fixed;z-index:2147483647;pointer-events:none;outline:2px solid #7747e8;border-radius:4px;background:#7946ed14;display:none'
  document.documentElement.append(box)
  function send(data) {
    parent.postMessage({ ...data, generation: params.get('generation') }, studio)
  }
  function mark(el) {
    if (!el) {
      box.style.display = 'none'
      return
    }
    const r = el.getBoundingClientRect()
    Object.assign(box.style, {
      display: 'block',
      left: r.left + 'px',
      top: r.top + 'px',
      width: r.width + 'px',
      height: r.height + 'px',
    })
  }
  window.addEventListener('message', (e) => {
    if (e.source !== parent || e.origin !== studio || e.data?.type !== 'inspect') return
    textMode = e.data.text === true
    active = e.data.on === true
    if (!active && !e.data.id) {
      hovered = null
      mark(null)
    }
  })
  window.addEventListener(
    'pointermove',
    (e) => {
      if (active) {
        hovered = pick(e.target)
        mark(hovered)
      }
    },
    true,
  )
  window.addEventListener('scroll', () => mark(hovered), true)
  window.addEventListener('resize', () => mark(hovered))
  window.addEventListener(
    'click',
    (e) => {
      if (!active) return
      e.stopImmediatePropagation()
      e.preventDefault()
      if (e.target.closest?.('[data-studio-overlay]')) return
      const el = pick(e.target)
      if (!el) return
      active = false
      hovered = el
      mark(el)
      send({
        type: 'select',
        text: el.innerText?.trim(),
        selection: studioDescribe(el),
      })
    },
    true,
  )
  // A loaded document can still have an empty Vue root after a failed hot update.
  let rendered = false,
    pending = false
  function report() {
    pending = false
    const root = document.getElementById('app') || document.body
    const visible =
      !!root &&
      !document.querySelector('vite-error-overlay') &&
      (!!root.innerText.trim() || !!root.querySelector('img,svg,video,canvas,input'))
    if (visible !== rendered) {
      rendered = visible
      send({ type: visible ? 'rendered' : 'blank' })
    }
  }
  new MutationObserver(() => {
    if (!pending) {
      pending = true
      requestAnimationFrame(report)
    }
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true })
  send({ type: 'ready' })
  report()
})()
