# Deployment Guide

**Power Cut** builds to a static bundle in `dist/` with relative asset paths (`base: './'` in `vite.config.ts`) and PWA support (`manifest.webmanifest` + `sw.js`).

## Local Production Preview
```bash
npm ci
npm run build
npm run preview
```

## GitHub Pages (Automated)
1. Push to the `main` branch.
2. The workflow in `.github/workflows/deploy.yml` runs `npm ci`, `npm run build`, and deploys `dist/` to GitHub Pages via `actions/deploy-pages@v4`.
3. In repository **Settings → Pages**, ensure **Source** is set to **GitHub Actions**.

## Other Static Hosts (Netlify, Vercel, Cloudflare Pages)
- **Build command**: `npm run build`
- **Output directory**: `dist`
