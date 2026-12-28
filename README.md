# PakMet Web — Advanced Pakistan Weather Intelligence

A standalone, zero-build **HTML / CSS / JavaScript** meteorological platform focused on Pakistan. Designed for direct deployment to **GitHub Pages** (root or repository subdirectory) with relative paths and no build step or backend server required.

## Key Features

- **9-Model NWP Consensus Engine** — Parallel live forecasts from ECMWF IFS, ECMWF AIFS, NOAA GFS, DWD ICON, CMC GEM, UKMO Global, JMA GSM, Météo-France ARPEGE, and CMA GRAPES via Open-Meteo. Displays mean/min/max temperature, spread (σ), weighted 24-hour precipitation, rainfall model support ratio, agreement score, and outlier detection. Missing data is never treated as zero.
- **Complete Pakistan Coverage** — 68+ curated cities and towns across all 7 provinces & territories (Islamabad Capital Territory, Punjab, Sindh, Khyber Pakhtunkhwa, Balochistan, Gilgit-Baltistan, Azad Jammu & Kashmir) plus live Open-Meteo Geocoding search.
- **Hourly & 10-Day Forecast** — Interactive precipitation volume/probability chart, 24-hour telemetry table, and expandable 10-day outlook in PKT (UTC+5).
- **Meteosat-9 IODC Satellite Viewer** — Georeferenced EUMETSAT EUMETView WMS (`msg_iodc:*`) products (IR 10.8 µm, Natural RGB, Water Vapour 6.2 µm, Visible 0.6 µm, Air Mass RGB, Convection RGB) with zoom/pan, 15-minute slot animation timeline, Pakistan vs. South Asia/Seas scope toggle, and full-screen mode.
- **Interactive Weather Maps** — Leaflet + CARTO Dark Matter basemap with live RainViewer precipitation radar, global IR satellite tiles, EUMETSAT WMS overlay, opacity slider, animation scrubber, and 27 Pakistan ICAO station markers.
- **Pakistan Weather Stations (METAR)** — Catalog of 27 verified Pakistan ICAO stations with official links and optional live browser decoding via your own Cloudflare Worker proxy (see `docs/API_AND_LIMITATIONS.md`).
- **Meteorological Analysis Lab** — Real GFS upper-air soundings (925/850/700/500/300/250 hPa), SBCAPE, CIN, Lifted Index, Freezing Level, computed K-Index, Total Totals, Espy LCL, Bulk Wind Shear, interactive **Wind Hodograph**, and **Vertical Temperature/Dew-Point Profile**.

## Project Structure

```text
pakmet-web/
├── index.html
├── .nojekyll
├── README.md
├── assets/
│   └── favicon.svg
├── css/
│   └── styles.css
├── js/
│   ├── config.js
│   ├── utils.js
│   ├── icons.js
│   ├── consensus.js
│   ├── charts.js
│   ├── api.js
│   ├── satellite.js
│   ├── maps.js
│   └── app.js
└── docs/
    └── API_AND_LIMITATIONS.md
```

## Manual Deployment to GitHub Pages

1. Extract `pakmet-web.zip`.
2. Create a **new** repository on GitHub (e.g. `pakmet-web`).
3. Upload the **contents** of `pakmet-web/` (`index.html`, `.nojekyll`, `css/`, `js/`, `assets/`, `docs/`, `README.md`) to the root of your repository's `main` branch.
4. Go to **Settings → Pages → Build and deployment**.
5. Under **Source**, choose **Deploy from a branch**, select **`main`** and folder **`/ (root)`**, then click **Save**.
6. Wait ~1 minute and open `https://<your-username>.github.io/<repo-name>/`.

## Local Usage (No Dev Server Needed)

You can open `index.html` directly in Chrome, Edge, Firefox, or Safari on desktop or Android, or serve it with any static host (`python3 -m http.server 8000`).

## Notes on APIs & Limitations

See [`docs/API_AND_LIMITATIONS.md`](./docs/API_AND_LIMITATIONS.md) for the verified CORS matrix, model identifiers, unavailable sounding fields, and optional Cloudflare Worker proxy snippet for `aviationweather.gov` METAR.
