import { build, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { HOSTS } from '../extension/hosts.js'

const env = loadEnv('production', process.cwd(), 'VITE_SUPABASE_')
if (!env.VITE_SUPABASE_ANON_KEY || !/^https:\/\/[\w-]+\.supabase\.co\/?$/.test(env.VITE_SUPABASE_URL || '')) {
    throw new Error('Set the site’s public VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY before packaging.')
}
const key = env.VITE_SUPABASE_ANON_KEY
if (!key.startsWith('sb_publishable_') && JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role !== 'anon') {
    throw new Error('Only a public client key is allowed.')
}

const outDir = 'extension-dist'
const sites = HOSTS.map(host => `https://${host}/*`)
const website = 'https://aireplytool.com/*'
const manifest = {
    manifest_version: 3,
    name: 'AI Reply Tool',
    version: '1.0.1',
    description: 'Draft, refine and insert replies in Gmail, Outlook, LinkedIn, WhatsApp and Slack. Review every message before you send.',
    minimum_chrome_version: '116',
    permissions: ['storage'],
    host_permissions: [website, ...sites],
    incognito: 'not_allowed',
    icons: { 128: 'icon.png' },
    background: { service_worker: 'background.js' },
    action: { default_title: 'AI Reply Tool' },
    content_scripts: [
        { matches: sites, js: ['content.js'], run_at: 'document_idle' },
        { matches: [website], js: ['companion.js'], run_at: 'document_idle' },
    ],
}
await mkdir(outDir, { recursive: true })
for (const name of ['content','companion','background']) {
    const file = name === 'content' ? 'content.jsx' : `${name}.js`
    await build({
        configFile: false,
        publicDir: false,
        plugins: [react()],
        resolve: { alias: name === 'companion' ? [
            { find: /^\.\/supabaseClient$/, replacement: resolve('extension/bridge-session.js') },
        ] : [] },
        define: { 'process.env.NODE_ENV': JSON.stringify('production') },
        build: {
            target: 'chrome116', outDir, emptyOutDir: name === 'content', sourcemap: false,
            lib: { entry: resolve('extension', file), name: 'AIReply', formats: ['iife'], fileName: () => `${name}.js` },
            rollupOptions: { output: { inlineDynamicImports: true } },
        },
    })
}
await copyFile('extension/icon-128.png', resolve(outDir, 'icon.png'))
await writeFile(resolve(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
