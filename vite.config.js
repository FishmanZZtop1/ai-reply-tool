import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { renderPrerenderedHomeHtml } from './src/content/homepageCopy.js'

const PRERENDER_START = '<!--homepage-prerender-start-->'
const PRERENDER_END = '<!--homepage-prerender-end-->'

function prerenderHomepagePlugin() {
    let storeUrl
    return {
        name: 'prerender-homepage',
        configResolved(config) {
            storeUrl = config.env.VITE_CHROME_WEB_STORE_URL
        },
        transformIndexHtml: {
            order: 'pre',
            handler(html) {
                const startAt = html.indexOf(PRERENDER_START)
                const endAt = html.indexOf(PRERENDER_END)
                if (startAt === -1 || endAt === -1 || endAt < startAt) {
                    throw new Error('index.html is missing homepage prerender markers')
                }

                const article = renderPrerenderedHomeHtml(storeUrl)
                return `${html.slice(0, startAt + PRERENDER_START.length)}${article}${html.slice(endAt)}`
            },
        },
    }
}

export default defineConfig({
    // GitHub Pages serves real files. Do not fall back unknown paths to index.html.
    appType: 'mpa',
    plugins: [react(), tailwindcss(), prerenderHomepagePlugin()],
    build: {
        rollupOptions: {
            output: {
                manualChunks: {
                    'vendor-react': ['react', 'react-dom'],
                    'vendor-motion': ['framer-motion'],
                    'vendor-supabase': ['@supabase/supabase-js'],
                },
            },
        },
    },
})
