import './assets/main.css'

import { StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import App from './App'

// KarUI: the window is the root, so createRoot takes no container (react-dom's types want one).
const createWindowRoot = createRoot as () => Root
createWindowRoot().render(
  <StrictMode>
    <App />
  </StrictMode>
)
