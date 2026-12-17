# BlueSignal Frontend

React + Vite frontend for the BlueSignal flood response platform.

## 🚀 Quick Start

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Run development server**:
   ```bash
   npm run dev
   ```

   Frontend will be available at `http://localhost:5173`

3. **Build for production**:
   ```bash
   npm run build
   ```

4. **Preview production build**:
   ```bash
   npm run preview
   ```

## 📁 Structure

- `src/`
  - `components/` - Reusable React components
  - `pages/` - Page components (Home, Reports, About)
  - `api/` - API integration with axios
  - `styles/` - CSS modules
  - `utils/` - Helper functions
  - `assets/` - Images and static files

## 🎨 Pages

- **Home** (`/`) - Landing page with dashboard
- **Reports** (`/reports`) - Detailed reports view
- **About** (`/about`) - Project information

## 🔧 Configuration

Edit `vite.config.js` to configure:
- Dev server port
- API proxy
- Build output directory

## 📦 Dependencies

- **react**: UI library
- **react-router-dom**: Routing
- **axios**: HTTP client
- **vite**: Build tool

## 🎨 Styling

This project uses plain CSS (no Tailwind or CSS-in-JS).
All styles are in `src/styles/` directory.

## 🧩 Key Components

- **Navbar**: Main navigation
- **Dashboard**: Real-time reports dashboard
- **ReportCard**: Individual report display
- **Footer**: Site footer

See main README for complete project documentation.


## Desktop offline reporting

Open the production site online once and sign in as a citizen. The service worker caches the web interface only. Street tiles require an internet connection. Browser geolocation requires permission and may not return a fix offline.

Saved reports live in IndexedDB in the same browser profile. Keep the site data and return with the same account. The app retries on reconnect, focus, page launch and periodically while open. A closed browser resumes on next launch. If authentication expires, sign in again. A lost response is reconciled against report history before retrying. The server does not yet enforce unique request IDs, so exact-once delivery is not guaranteed.

Choose **Try demo account** on the sign-in page to practice locally. Demo photos remain accessible to other people using this browser profile until deleted.

For the desktop regression check, use Chrome and install playwright-core locally with npm install --no-save --package-lock=false playwright-core. Build with npm run build and run npm run preview -- --host localhost --port 4191 --strictPort. In another terminal run node checks/offline.cjs. The check intercepts API traffic and tests an offline reload, photo and GPS persistence, account isolation and reconnection.

## Authority monitoring

Open /auth?portal=authority and choose Try authority demo. The demo uses fictional Mumbai reports and adds a sample every 20 seconds. Real accounts receive the protected hotspot stream with polling fallback. The heatmap shows relative report density at the current zoom. It cannot estimate flood depth or predict inundation. Metrics and charts follow the visible filters. Exports include all reports.

For the Chrome check, use the same playwright-core setup as above. Run npm run build, start npm run preview -- --host localhost --port 4195 --strictPort and run node checks/authority.cjs. It intercepts API requests and simulates live updates.
