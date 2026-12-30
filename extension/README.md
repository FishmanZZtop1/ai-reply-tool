# AI Reply Tool for Chrome

This directory contains source files. Load the compiled `extension-dist/` directory into Chrome, or use the unpacked build provided with this preview.

## Build and test

Use Node 24 and `npm ci` in the repository root. Set the same public `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as the website in a local environment file. Never use a privileged server key. The website defaults to the approved listing in `src/content/homepageCopy.js`. Run the preflight scripts before further development.

```sh
npm run gate:ui
npm run gate:eng
npm run gate:jev-fit
npm run lint
npm test
npm run build
npm run build:extension
```

Open `chrome://extensions` in Chrome 116 or newer, enable Developer mode and choose Load unpacked. Select the folder containing the compiled manifest. Reload supported tabs after installation or any update. Incognito is disabled.

## Reply workflow

1. Open https://aireplytool.com/ in the same Chrome profile, sign in. The extension can reopen the site when needed. The companion script uses the website's existing session. It does not send credentials to the editor tab.
2. Open an editable reply area in Gmail, Outlook on the web, LinkedIn messaging, WhatsApp Web or Slack. Click **AI Reply** near the editor. If the extension cannot establish the latest incoming message, paste only the content you want to use.
3. Alternatively use the right-hand quick reply button. In a tab with several editors, focus the intended reply first. Without an unambiguous target, use Copy. Expand for more options.
4. Review the message and preferences. Generate, refine and regenerate each submit a request to AI Reply Tool using the site's credit rules. Review and edit before inserting. The extension never clicks Send.
5. View or clear the signed-in account's last 20 generations in extension History. Local history includes messages, options and drafts. Deleting it does not delete website history or server-side records. Remove the extension to remove all of its local data on that device.

## Integration boundaries

The website handles login and legacy pricing at `/#extension-login` and `/#extension-pricing`. In 1.0.1, Subscribe opens `/#extension-subscribe` and Buy credits opens `/#extension-credits`. Both actions open the full plan comparison. After sign-in in the same tab, the site restores a recent selection without starting a payment. Only the confirmation button on the site requests a Stripe link. Store listing views and installs use the Chrome Web Store's own GA4 integration. No Analytics code runs in the extension. Publish the matching site and updated `generate-reply` function with its shared modules before enabling the release. Older functions may ignore thinking preferences. Auto uses the existing server policy. Quick and Deep require a supported model in `_shared/reply-preferences.ts` and represent inference budgets, not guaranteed elapsed times. An unsupported model returns an actionable error before charging.

The store button accepts a validated HTTPS detail URL from `VITE_CHROME_WEB_STORE_URL` at website build time. Leave it unset for the published listing, or set it to an empty string to disable the link. Check each host with a dedicated test account and verify auth, billing, permissions, and privacy disclosures before release.
