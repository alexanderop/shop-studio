// Describes an element someone picked, for Studio. Shared by the preview and the shop's own button.
// Injected together with the script that uses it, inside one function scope.
// Where an element comes from: the line using a component, or else its own line.
function studioSource(el) {
  const node = el.closest('[data-studio-use],[data-studio-loc]')
  if (!node) return []
  const at = JSON.stringify(node.dataset.studioUse || node.dataset.studioLoc)
  const same = document.querySelectorAll(`[data-studio-use=${at}],[data-studio-loc=${at}]`)
  return [JSON.parse(at) + '#' + [...same].indexOf(node)]
}
function studioDescribe(el) {
  let node = el,
    path = [],
    files = []
  while (node && path.length < 7) {
    path.unshift(
      node.localName +
        (node.id ? '#' + node.id : '') +
        Array.from(node.classList)
          .slice(0, 3)
          .map((c) => '.' + c)
          .join(''),
    )
    const file = node.__vueParentComponent?.type?.__file
    if (file) files.push(file.split('/').pop())
    node = node.parentElement
  }
  const label = (el.getAttribute('aria-label') || el.innerText || el.getAttribute('alt') || el.localName)
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 80)
  return [
    label,
    location.pathname,
    innerWidth + 'px',
    ...studioSource(el),
    ...new Set(files),
    path.join(' > '),
  ]
    .join(' · ')
    .slice(0, 1100)
}
