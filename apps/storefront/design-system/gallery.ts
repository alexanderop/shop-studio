import { createApp } from 'vue'
import Gallery from './Gallery.vue'
import { applyTheme } from './theme'
createApp(Gallery).mount('#app')
const owner = new URLSearchParams(location.search).get('studio')
if (owner && parent !== window)
  window.addEventListener('message', (e) => {
    if (e.source === parent && e.origin === owner && e.data?.type === 'tokens') applyTheme(e.data.design)
  })
