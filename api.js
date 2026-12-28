/* PakMet Web — Real API Integration Clients (Open-Meteo, RainViewer, EUMETSAT WMS, AviationWeather METAR + optional CORS proxy) */
window.PAKMET_API = (function () {
  const C = window.PAKMET_CONFIG;
  const U = window.PAKMET_UTILS;

  const HOURLY_VARS = 'temperature_2m,dew_point_2m,relative_humidity_2m,precipitation,precipitation_probability,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,pressure_msl,cape,weather_code,is_day';
  const CURRENT_VARS = 'temperature_2m,dew_point_2m,relative_humidity_2m,precipitation,cloud_cover,pressure_msl,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code,is_day';
  const DAILY_VARS = 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,sunrise,sunset,uv_index_max';
  const UPPER_AIR_VARS = [
    'temperature_2m,dew_point_2m,surface_pressure,pressure_msl,cape,convective_inhibition,lifted_index,freezing_level_height,boundary_layer_height,wind_speed_10m,wind_direction_10m',
    'temperature_925hPa,relative_humidity_925hPa,wind_speed_925hPa,wind_direction_925hPa,geopotential_height_925hPa',
    'temperature_850hPa,relative_humidity_850hPa,wind_speed_850hPa,wind_direction_850hPa,geopotential_height_850hPa',
    'temperature_700hPa,relative_humidity_700hPa,wind_speed_700hPa,wind_direction_700hPa,geopotential_height_700hPa',
    'temperature_500hPa,relative_humidity_500hPa,wind_speed_500hPa,wind_direction_500hPa,geopotential_height_500hPa',
    'temperature_300hPa,relative_humidity_300hPa,wind_speed_300hPa,wind_direction_300hPa,geopotential_height_300hPa',
    'temperature_250hPa,relative_humidity_250hPa,wind_speed_250hPa,wind_direction_250hPa,geopotential_height_250hPa'
  ].join(',');

  function getProxyBase() {
    return (localStorage.getItem('pakmet_cors_proxy') || '').trim();
  }

  function buildProxiedUrl(targetUrl) {
    const proxy = getProxyBase();
    if (!proxy) return targetUrl;
    return `${proxy}${encodeURIComponent(targetUrl)}`;
  }

  async function fetchJson(url, timeoutMs = 16000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchModelMeta(metaPath) {
    try {
      const data = await fetchJson(`${C.OPEN_METEO_META_BASE}/${metaPath}/static/meta.json`, 8000);
      return data?.last_run_initialisation_time || null;
    } catch { return null; }
  }

  async function fetchSingleModel(city, spec) {
    const metaPromise = fetchModelMeta(spec.metaPath);
    const paramsToTry = [spec.apiParam, spec.fallback].filter(Boolean);
    let lastError = 'Unavailable';

    for (const modelParam of paramsToTry) {
      try {
        const qs = new URLSearchParams({
          latitude: String(city.lat),
          longitude: String(city.lon),
          models: modelParam,
          hourly: HOURLY_VARS,
          daily: DAILY_VARS,
          current: CURRENT_VARS,
          forecast_days: String(spec.days),
          timezone: 'Asia/Karachi'
        });
        const data = await fetchJson(`${C.OPEN_METEO_FORECAST}?${qs.toString()}`);
        const h = data.hourly || {};
        const times = h.time || [];
        const hourly = times.map((t, i) => {
          const temp = h.temperature_2m?.[i] ?? null;
          const rh = h.relative_humidity_2m?.[i] ?? null;
          const td = h.dew_point_2m?.[i] ?? U.computeDewPoint(temp, rh);
          return {
            time: t,
            temp,
            dewPoint: td,
            rh: rh ?? U.computeRh(temp, td),
            precip: h.precipitation?.[i] ?? null,
            precipProb: h.precipitation_probability?.[i] ?? null,
            wind: h.wind_speed_10m?.[i] ?? null,
            windDir: h.wind_direction_10m?.[i] ?? null,
            gusts: h.wind_gusts_10m?.[i] ?? null,
            cloud: h.cloud_cover?.[i] ?? null,
            pressure: h.pressure_msl?.[i] ?? null,
            cape: h.cape?.[i] ?? null,
            code: h.weather_code?.[i] ?? null,
            isDay: (h.is_day?.[i] ?? 1) === 1
          };
        });

        const nowIso = U.currentPktHourIso();
        let idx = hourly.findIndex(x => x.time >= nowIso);
        if (idx < 0) idx = 0;
        const curH = hourly[idx] || {};
        const cur = data.current || {};
        const curTemp = cur.temperature_2m ?? curH.temp ?? null;
        if (curTemp === null && !hourly.some(x => x.temp !== null)) {
          lastError = 'Empty temperature series';
          continue;
        }

        const next24Precip = hourly.slice(idx, idx + 24).map(x => x.precip).filter(v => v !== null);
        const d = data.daily || {};
        const daily = (d.time || []).map((date, i) => ({
          date,
          max: d.temperature_2m_max?.[i] ?? null,
          min: d.temperature_2m_min?.[i] ?? null,
          precipSum: d.precipitation_sum?.[i] ?? null,
          precipProb: d.precipitation_probability_max?.[i] ?? null,
          windMax: d.wind_speed_10m_max?.[i] ?? null,
          code: d.weather_code?.[i] ?? null,
          sunrise: d.sunrise?.[i] ?? null,
          sunset: d.sunset?.[i] ?? null,
          uvMax: d.uv_index_max?.[i] ?? null
        }));

        const curRh = cur.relative_humidity_2m ?? curH.rh ?? null;
        const curDew = cur.dew_point_2m ?? curH.dewPoint ?? U.computeDewPoint(curTemp, curRh);
        return {
          modelId: spec.id,
          displayName: spec.name,
          shortName: spec.shortName,
          agency: spec.agency,
          resolution: spec.res,
          isAi: spec.ai,
          status: 'AVAILABLE',
          runInitEpochSec: await metaPromise,
          updatedAt: Date.now(),
          currentTempC: curTemp,
          currentDewPointC: curDew,
          currentHumidity: curRh ?? U.computeRh(curTemp, curDew),
          currentPrecipMm: cur.precipitation ?? curH.precip ?? null,
          currentPrecipProb: curH.precipProb ?? null,
          currentWindKmh: cur.wind_speed_10m ?? curH.wind ?? null,
          currentWindDirDeg: cur.wind_direction_10m ?? curH.windDir ?? null,
          currentCloudCover: cur.cloud_cover ?? curH.cloud ?? null,
          currentPressureHpa: cur.pressure_msl ?? curH.pressure ?? null,
          currentCapeJKg: curH.cape ?? null,
          currentCode: cur.weather_code ?? curH.code ?? null,
          isDay: (cur.is_day ?? (curH.isDay ? 1 : 0)) === 1,
          next24hPrecipMm: next24Precip.length ? next24Precip.reduce((a, b) => a + b, 0) : null,
          hourly: hourly.slice(idx, idx + 72),
          daily
        };
      } catch (err) {
        lastError = err.message || 'Fetch error';
      }
    }

    return {
      modelId: spec.id,
      displayName: spec.name,
      shortName: spec.shortName,
      agency: spec.agency,
      resolution: spec.res,
      isAi: spec.ai,
      status: 'UNAVAILABLE',
      errorMessage: lastError,
      runInitEpochSec: await metaPromise
    };
  }

  async function fetchCityWeather9Models(city) {
    const results = await Promise.all(C.NINE_MODELS.map(spec => fetchSingleModel(city, spec)));
    const consensus = window.PAKMET_CONSENSUS.compute(C.NINE_MODELS, results);
    const available = consensus.models.filter(m => m.status === 'AVAILABLE');
    if (!available.length) throw new Error('All 9 Open-Meteo NWP endpoints failed to respond.');

    const preferred = ['ecmwf_ifs', 'gfs_global', 'icon_global', 'ukmo_global', 'gem_global'];
    const primary = preferred.map(id => available.find(m => m.modelId === id && m.daily?.length)).find(Boolean) || available[0];
    const bestDaily = available.reduce((best, m) => (m.daily?.length || 0) > (best.daily?.length || 0) ? m : best, available[0]).daily || [];

    return {
      city,
      consensus,
      primaryModelName: primary.displayName,
      primaryHourly: primary.hourly || [],
      primaryDaily: bestDaily,
      primaryCurrent: {
        temp: primary.currentTempC,
        dewPoint: primary.currentDewPointC,
        rh: primary.currentHumidity,
        wind: primary.currentWindKmh,
        windDir: primary.currentWindDirDeg,
        pressure: primary.currentPressureHpa,
        cloud: primary.currentCloudCover,
        code: primary.currentCode,
        isDay: primary.isDay
      },
      fetchedAt: Date.now(),
      isFromCache: false
    };
  }

  async function fetchUpperAir(city) {
    const qs = new URLSearchParams({
      latitude: String(city.lat),
      longitude: String(city.lon),
      models: 'gfs_seamless',
      hourly: UPPER_AIR_VARS,
      forecast_days: '2',
      timezone: 'Asia/Karachi'
    });
    const data = await fetchJson(`${C.OPEN_METEO_FORECAST}?${qs.toString()}`);
    const h = data.hourly;
    if (!h || !h.time?.length) throw new Error('No upper-air sounding returned');
    const nowIso = U.currentPktHourIso();
    let idx = h.time.findIndex(t => t >= nowIso);
    if (idx < 0) idx = 0;

    const mk = (p, km) => {
      const t = h[`temperature_${p}hPa`]?.[idx] ?? null;
      const rh = h[`relative_humidity_${p}hPa`]?.[idx] ?? null;
      return {
        pressure: p,
        km,
        temp: t,
        rh,
        dewPoint: U.computeDewPoint(t, rh),
        wind: h[`wind_speed_${p}hPa`]?.[idx] ?? null,
        windDir: h[`wind_direction_${p}hPa`]?.[idx] ?? null,
        height: h[`geopotential_height_${p}hPa`]?.[idx] ?? null
      };
    };

    const l925 = mk(925, 0.8), l850 = mk(850, 1.5), l700 = mk(700, 3.0),
          l500 = mk(500, 5.5), l300 = mk(300, 9.2), l250 = mk(250, 10.4);
    const sfcT = h.temperature_2m?.[idx] ?? null;
    const sfcTd = h.dew_point_2m?.[idx] ?? null;
    const sfcWs = h.wind_speed_10m?.[idx] ?? null;
    const sfcWd = h.wind_direction_10m?.[idx] ?? null;

    return {
      source: 'NOAA GFS Upper-Air (Open-Meteo)',
      validTime: h.time[idx],
      fetchedAt: Date.now(),
      sfcT, sfcTd,
      sfcPressure: h.surface_pressure?.[idx] ?? null,
      mslPressure: h.pressure_msl?.[idx] ?? null,
      pblHeight: h.boundary_layer_height?.[idx] ?? null,
      sbCape: h.cape?.[idx] ?? null,
      cin: h.convective_inhibition?.[idx] ?? null,
      liftedIndex: h.lifted_index?.[idx] ?? null,
      freezingLevel: h.freezing_level_height?.[idx] ?? null,
      kIndex: U.computeKIndex(l850.temp, l850.dewPoint, l700.temp, l700.dewPoint, l500.temp),
      totalTotals: U.computeTotalTotals(l850.temp, l850.dewPoint, l500.temp),
      lcl: U.computeLcl(sfcT, sfcTd),
      shear06Kt: U.kmhToKnots(U.computeBulkShear(sfcWs, sfcWd, l500.wind, l500.windDir)),
      shear01Kt: U.kmhToKnots(U.computeBulkShear(sfcWs, sfcWd, l925.wind, l925.windDir)),
      levels: [l925, l850, l700, l500, l300, l250]
    };
  }

  async function fetchRainViewer() {
    const data = await fetchJson(C.RAINVIEWER_MAPS, 12000);
    return {
      host: data.host,
      generated: data.generated,
      pastRadar: data.radar?.past || [],
      nowcastRadar: data.radar?.nowcast || [],
      infrared: data.satellite?.infrared || []
    };
  }

  async function searchCities(query) {
    const q = (query || '').trim();
    if (!q) return C.CITIES;
    const local = C.CITIES.filter(c =>
      c.name.toLowerCase().includes(q.toLowerCase()) ||
      c.provinceName.toLowerCase().includes(q.toLowerCase())
    );
    if (q.length < 3) return local;
    try {
      const qs = new URLSearchParams({ name: q, count: '20', countryCode: 'PK', language: 'en', format: 'json' });
      const data = await fetchJson(`${C.OPEN_METEO_GEOCODING}?${qs.toString()}`, 8000);
      const remote = (data.results || []).map(r => {
        const a = (r.admin1 || '').toLowerCase();
        const code = a.includes('islamabad') ? 'ICT' : a.includes('sindh') ? 'SD' : a.includes('khyber') ? 'KP'
          : a.includes('baloch') ? 'BA' : a.includes('gilgit') ? 'GB' : a.includes('azad') || a.includes('kashmir') ? 'AJK' : 'PB';
        const pName = C.PROVINCES.find(p => p.code === code)?.name || r.admin1 || 'Pakistan';
        return { id: `geo_${r.id}`, name: r.name, province: code, provinceName: pName, lat: r.latitude, lon: r.longitude, elev: r.elevation ? Math.round(r.elevation) : null };
      });
      const seen = new Set();
      return [...local, ...remote].filter(c => {
        const key = `${c.name.toLowerCase()}_${c.province}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    } catch { return local; }
  }

  /**
   * Attempts real AviationWeather.gov METAR fetch.
   * Uses user-configured CORS proxy if present; otherwise transparently returns corsBlocked=true
   * because AviationWeather.gov omits Access-Control-Allow-Origin headers for browser requests.
   */
  async function fetchMetars() {
    const ids = C.STATIONS.map(s => s.icao).join(',');
    const target = `${C.AVIATION_WEATHER_METAR}?ids=${ids}&format=json&hours=6`;
    const url = buildProxiedUrl(target);
    try {
      const raw = await fetchJson(url, 12000);
      const map = new Map();
      for (const r of (Array.isArray(raw) ? raw : [])) {
        if (!r.icaoId) continue;
        const k = r.icaoId.toUpperCase();
        const prev = map.get(k);
        if (!prev || (r.obsTime || 0) > (prev.obsTime || 0)) map.set(k, r);
      }
      const now = Date.now();
      const stations = C.STATIONS.map(meta => {
        const d = map.get(meta.icao);
        if (!d) return { ...meta, status: 'OFFLINE', obsTimeMs: null, rawMetar: null };
        const obsMs = d.obsTime ? d.obsTime * 1000 : null;
        const ageMin = obsMs ? (now - obsMs) / 60000 : 9999;
        const status = !obsMs ? 'OFFLINE' : ageMin > 90 ? 'STALE' : 'LIVE';
        const visRaw = typeof d.visib === 'string' ? parseFloat(d.visib.replace('+', '')) : d.visib;
        return {
          ...meta,
          status,
          obsTimeMs: obsMs,
          rawMetar: d.rawOb || null,
          tempC: d.temp ?? null,
          dewPointC: d.dewp ?? null,
          rh: U.computeRh(d.temp, d.dewp),
          windKmh: d.wspd != null ? U.knotsToKmh(d.wspd) : null,
          windDir: typeof d.wdir === 'number' ? d.wdir : null,
          pressureHpa: d.slp ?? d.altim ?? null,
          visKm: visRaw != null && !Number.isNaN(visRaw) ? visRaw * 1.60934 : null,
          clouds: (d.clouds || []).map(c => c.base ? `${c.cover} ${c.base}ft` : c.cover).join(' · ') || null,
          wxString: d.wxString || null,
          precipMm: d.precip ?? null,
          fltCat: d.fltCat || null
        };
      });
      return { ok: true, corsBlocked: false, viaProxy: Boolean(getProxyBase()), stations, fetchedAt: now };
    } catch (err) {
      return {
        ok: false,
        corsBlocked: !getProxyBase(),
        viaProxy: Boolean(getProxyBase()),
        error: err.message || 'Blocked by CORS or network error',
        stations: C.STATIONS.map(m => ({ ...m, status: 'OFFLINE', obsTimeMs: null, rawMetar: null })),
        fetchedAt: Date.now()
      };
    }
  }

  function buildEumetsatGetMapUrl(layer, isoUtc, wideView = true) {
    const bbox = wideView ? '46.0,6.0,96.0,44.0' : '58.0,21.0,80.0,39.0';
    const qs = new URLSearchParams({
      SERVICE: 'WMS', VERSION: '1.1.1', REQUEST: 'GetMap',
      LAYERS: layer, STYLES: '', SRS: 'EPSG:4326',
      BBOX: bbox, WIDTH: '960', HEIGHT: '720',
      FORMAT: 'image/png', TRANSPARENT: 'FALSE'
    });
    if (isoUtc) qs.set('TIME', isoUtc);
    return `${C.EUMETSAT_WMS_BASE}?${qs.toString()}`;
  }

  /**
   * Generates recent actual 15-minute UTC Meteosat-9 IODC scan slot timestamps
   * (minus a ~25-minute operational downlink lag) for GetMap direct <img> rendering.
   */
  function getRecentMeteosatSlots(count = 8) {
    const slotMs = 15 * 60 * 1000;
    const latest = Math.floor((Date.now() - 25 * 60 * 1000) / slotMs) * slotMs;
    const arr = [];
    for (let i = count - 1; i >= 0; i--) {
      const ms = latest - i * slotMs;
      arr.push({ ms, isoUtc: new Date(ms).toISOString().replace(/\.\d{3}Z$/, '.000Z') });
    }
    return arr;
  }

  return {
    getProxyBase, buildProxiedUrl,
    fetchCityWeather9Models, fetchUpperAir, fetchRainViewer,
    searchCities, fetchMetars, buildEumetsatGetMapUrl, getRecentMeteosatSlots
  };
})();
