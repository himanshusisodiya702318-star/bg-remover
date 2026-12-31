# Zero-Cost AI Background Remover (Phase 1 MVP)

A privacy-first, browser-side AI background remover powered by WebAssembly/WebGPU (`@imgly/background-removal@1.7.0`). Photos stay on the user's device—zero server compute costs.

## 1. Local Setup & Verification

```bash
node -v        # Requires Node.js >= 20 LTS
npm -v
git --version

npm install    # Installs pinned deps and creates package-lock.json
npm audit --omit=dev
npm run dev    # Opens http://localhost:5173
```

## 2. Production Build & Free Deployment

```bash
npm run build
npm run preview
```

Deploy the `dist/` folder to **Cloudflare Pages** (recommended for free bandwidth and `public/_headers` COOP/COEP support):
1. Push this repo to GitHub.
2. Connect the repo in Cloudflare Pages.
3. Build command: `npm run build`
4. Output directory: `dist`

## 3. Compliance & Licensing
- **AGPL-3.0:** `@imgly/background-removal` is AGPL-3.0 licensed. Disclose your source code if deployed publicly as a modified web service, or obtain a commercial license / switch to `@huggingface/transformers` with a permissively licensed model.
- **Indian Tax / Invoicing:** If monetized via ads, affiliates, or paid tiers in India, track turnover for GST thresholds and issue GST-compliant invoices where applicable.
