# LifeLine — Blood Donation Network (Bangladesh)

A free, nationwide platform connecting blood donors and people in need across Bangladesh.

## Live Demo
This is currently a front-end prototype (static HTML/CSS/JS) with sample data. No backend is connected yet.

## Project Structure
```
.
├── index.html      # Main site (all HTML/CSS/JS in one file for simplicity)
├── robots.txt       # Tells search engines what to crawl
├── sitemap.xml       # Helps Google index the site
└── README.md        # This file
```

## Features (current, with dummy data)
- Donor search by blood group & city (list + map view)
- Blood request board with hospital map links
- Donor registration form with GPS location capture
- Donation badges & 56-day eligibility tracker
- Broadcast/notify button (UI only, no real notifications yet)

## Local Development
No build step needed — it's plain HTML/CSS/JS.
Just open `index.html` in a browser, or use a local server:
```bash
npx serve .
```

## Deploying via Netlify (recommended: GitHub auto-deploy)
1. Push this folder to a GitHub repository
2. Go to [app.netlify.com](https://app.netlify.com) → "Add new site" → "Import an existing project"
3. Connect your GitHub account and select this repo
4. Build command: leave blank · Publish directory: `.` (root)
5. Every `git push` to the main branch will now auto-deploy

## Roadmap (not built yet)
- [ ] Connect Supabase (or similar) for real donor/request data
- [ ] Real-time accept/pending status updates
- [ ] Email/SMS broadcast to nearby matching donors
- [ ] Custom domain (e.g. lifelinebd.com or lifeline.com.bd)

## Tech Stack
- HTML / CSS / vanilla JavaScript (no framework, no build tools)
- [Leaflet.js](https://leafletjs.com/) + OpenStreetMap for maps (free, no API key)
