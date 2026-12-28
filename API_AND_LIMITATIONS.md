# PakMet Web — Verified APIs, CORS Matrix & Known Limitations

Every endpoint below is a real, publicly documented meteorological service. No fake API responses or hardcoded live weather values are used anywhere in the application.

## 1. API & Browser CORS Compatibility Matrix (GitHub Pages)

| Service | Endpoint | Auth | Browser CORS | Status in Static Web App |
|---|---|---|---|---|
| **Open-Meteo Forecast (9 NWP Models)** | `https://api.open-meteo.com/v1/forecast` | None | ✅ Allowed (`*`) | Works directly from GitHub Pages |
| **Open-Meteo Model Metadata** | `https://api.open-meteo.com/data/{model}/static/meta.json` | None | ✅ Allowed | Shows real model run init times (UTC) |
| **Open-Meteo Geocoding** | `https://geocoding-api.open-meteo.com/v1/search` | None | ✅ Allowed | Searches any town/city in Pakistan (`countryCode=PK`) |
| **RainViewer Radar & IR** | `https://api.rainviewer.com/public/weather-maps.json` | None | ✅ Allowed | Live past/nowcast radar & global IR tiles |
| **CARTO Dark Matter Tiles** | `https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png` | None | ✅ Allowed | Interactive Leaflet dark basemap |
| **EUMETSAT Meteosat-9 IODC WMS (`GetMap`)** | `https://view.eumetsat.int/geoserver/wms` | None | ⚠️ `<img>` / WMS tiles work directly; `fetch()` XML `GetCapabilities` is typically blocked | Direct georeferenced `GetMap` PNG rendering with operational 15-min UTC scan slots |
| **AviationWeather.gov METAR JSON** | `https://aviationweather.gov/api/data/metar` | None | ❌ Blocked by browser CORS | Requires optional lightweight CORS proxy (configurable in Settings modal) |
| **PMD (Pakistan Meteorological Department)** | — | Not public | ❌ No open public JSON/SYNOP API | Honestly documented; aviation METAR originates from PMD/CAA synoptic stations |

## 2. The 9 Independent NWP / AI Models

| # | Model Name | Open-Meteo `models=` Parameter | Fallback Parameter | Agency | Native Res. |
|---|---|---|---|---|---|
| 1 | ECMWF IFS | `ecmwf_ifs` | `ecmwf_ifs025` | ECMWF (Europe) | ~9 km |
| 2 | ECMWF AIFS | `ecmwf_aifs025_single` | `ecmwf_aifs025` | ECMWF AI | ~28 km |
| 3 | NOAA GFS | `gfs_global` | `gfs_seamless` | NOAA / NCEP (USA) | ~13–25 km |
| 4 | DWD ICON | `icon_global` | `icon_seamless` | DWD (Germany) | ~13 km |
| 5 | CMC GEM | `gem_global` | `gem_seamless` | ECCC (Canada) | ~15 km |
| 6 | UKMO Global | `ukmo_global_deterministic_10km` | `ukmo_seamless` | UK Met Office | ~10 km |
| 7 | JMA GSM | `jma_gsm` | `jma_seamless` | JMA (Japan) | ~20–55 km |
| 8 | Météo-France ARPEGE | `meteofrance_arpege_world` | `meteofrance_seamless` | Météo-France | ~25 km |
| 9 | CMA GRAPES | `cma_grapes_global` | — | CMA (China) | ~15–25 km |

Each model is queried independently with `Promise.all`. If any model fails or returns missing values:
- Missing fields are **never** coerced to `0`.
- The consensus card explicitly reports `X/9 ACTIVE` and lists missing model names.

## 3. Upper-Air & Convective Parameters

- **Directly fetched from Open-Meteo GFS (`gfs_seamless`):** SBCAPE, CIN, Lifted Index, Freezing Level Height, Boundary Layer Height, and `925 / 850 / 700 / 500 / 300 / 250 hPa` temperature, RH, wind speed/direction, and geopotential height.
- **Computed mathematically from real sounding values:** K-Index, Total Totals Index (TT), Espy LCL height, 0–6 km Bulk Wind Shear, 0–1 km Bulk Wind Shear, and dew point (Magnus formula).
- **Explicitly unavailable (not fabricated):** MUCAPE, MLCAPE, PWAT, LFC, 0–3 km SRH, Temperature Advection, Relative Vorticity, and 500 hPa Omega Vertical Velocity.

## 4. Optional Cloudflare Worker Proxy for Live METAR in Browsers

Because `aviationweather.gov` omits `Access-Control-Allow-Origin` headers, static GitHub Pages sites cannot fetch METAR JSON directly in JavaScript. If you want live decoded METAR cards inside the web app, deploy this minimal free Cloudflare Worker and paste its URL (`https://your-worker.workers.dev/?url=`) into the in-app **Settings (⚙)** modal:

```javascript
export default {
  async fetch(request) {
    const target = new URL(request.url).searchParams.get('url');
    if (!target || !target.startsWith('https://aviationweather.gov/api/data/metar')) {
      return new Response('Forbidden', { status: 403 });
    }
    const res = await fetch(target, {
      headers: { 'User-Agent': 'PakMet-Web/1.0' }
    });
    const body = await res.text();
    return new Response(body, {
      status: res.status,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      }
    });
  }
};
```
