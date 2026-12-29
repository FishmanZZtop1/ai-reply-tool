import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import '@mantine/core/styles.layer.css'
import { ReplyTheme } from './ui/ReplyTheme'
import App from './App.jsx'
import { initTermlyCookieBanner } from './lib/termly'

initTermlyCookieBanner()

createRoot(document.getElementById('root')).render(
    <StrictMode>
        <ReplyTheme><App /></ReplyTheme>
    </StrictMode>,
)
