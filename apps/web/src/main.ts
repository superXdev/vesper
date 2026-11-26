// "full" includes Fraunces' SOFT and WONK axes, which the display voice uses (DESIGN.md).
import '@fontsource-variable/fraunces/full.css'
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/500.css'
import '@fontsource/ibm-plex-sans/600.css'
import '@fontsource/ibm-plex-mono/500.css'
import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import { vLantern } from './directives'

const app = createApp(App)

app.use(createPinia())
app.use(router)
app.directive('lantern', vLantern)

app.mount('#app')
