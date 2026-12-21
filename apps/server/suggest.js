// The "Suggest a change" button. Runs inside the shop, in its own shadow root so neither can
// restyle the other. It only opens Studio with a description of the picked element.
const host = document.createElement('div')
const root = host.attachShadow({ mode: 'open' })
root.innerHTML = `
<style>
  :host { all: initial }
  * { box-sizing: border-box; font: 500 14px system-ui, sans-serif }
  .bar { position: fixed; z-index: 2147483647; right: 20px; bottom: 20px; display: flex; gap: 4px;
    align-items: center; padding: 5px; border-radius: 16px; background: #292735; color: white;
    box-shadow: 0 8px 30px #17132c45; max-width: calc(100vw - 32px) }
  button { border: 0; border-radius: 11px; padding: 10px 15px; color: white; background: none; cursor: pointer }
  button:hover { background: #ffffff1f }
  button:focus-visible { outline: 2px solid #c3b1ff; outline-offset: 1px }
  .main { background: #6b45db }
  .main:hover { background: #7d59ea }
  span { padding: 0 10px }
  .box { position: fixed; z-index: 2147483646; pointer-events: none; outline: 2px solid #7747e8;
    border-radius: 4px; background: #7946ed1c }
  [hidden] { display: none }
</style>
<div class="box" hidden></div>
<div class="bar"><span hidden>Click what you want to change</span><button class="page" hidden>Whole page</button><button class="cancel" hidden>Cancel</button><button class="main">Suggest a change</button></div>`
const find = (name) => root.querySelector(name)
const box = find('.box')
let picking = false
function pick(on) {
  picking = on
  find('span').hidden = find('.page').hidden = find('.cancel').hidden = !on
  find('.main').hidden = on
  box.hidden = true
}
function go(selection) {
  pick(false)
  // Reuses one Studio tab. Studio asks before touching work that is already there.
  window.open(studioUrl + '/#suggest=' + encodeURIComponent(selection), 'shop-studio')
}
const target = (e) => e.target.closest?.('button,a,input,select,textarea') || e.target
find('.main').onclick = () => pick(true)
find('.cancel').onclick = () => pick(false)
find('.page').onclick = () => go('')
addEventListener('keydown', (e) => picking && e.key === 'Escape' && pick(false))
addEventListener(
  'pointermove',
  (e) => {
    if (!picking) return
    box.hidden = e.target === host
    const r = target(e).getBoundingClientRect()
    Object.assign(box.style, {
      left: r.left + 'px',
      top: r.top + 'px',
      width: r.width + 'px',
      height: r.height + 'px',
    })
  },
  true,
)
addEventListener('scroll', () => (box.hidden = true), true)
addEventListener(
  'click',
  (e) => {
    if (!picking || e.target === host) return
    e.stopImmediatePropagation()
    e.preventDefault()
    go(studioDescribe(target(e)))
  },
  true,
)
document.documentElement.append(host)
