/* PakMet Web — Application Controller, Hash Router, Local Cache & All 7 Views */
(function () {
  const C = window.PAKMET_CONFIG;
  const U = window.PAKMET_UTILS;
  const I = window.PAKMET_ICONS;
  const A = window.PAKMET_API;
  const CH = window.PAKMET_CHARTS;

  const state = {
    city: C.CITIES.find(c => c.id === C.DEFAULT_CITY_ID) || C.CITIES[0],
    bundle: null,
    bundleError: null,
    bundleLoading: false,
    upperAir: null,
    upperAirError: null,
    upperAirLoading: false,
    metarResult: null,
    metarLoading: false,
    radarData: null,
    section: 'home',
    provinceFilter: 'ALL',
    stationFilter: 'ALL',
    searchTimer: null
  };

  function toast(msg) {
    const el = document.getElementById('status-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add('hidden'), 3200);
  }

  function cacheKey(prefix, cityId) { return `pakmet_cache_${prefix}_${cityId}`; }
  function readCache(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }
  function writeCache(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* quota */ }
  }

  function navigate(section) {
    const valid = ['home', 'forecast', 'models', 'stations', 'satellite', 'maps', 'analysis'];
    const target = valid.includes(section) ? section : 'home';
    state.section = target;
    if (window.location.hash !== `#${target}`) {
      history.replaceState(null, '', `#${target}`);
    }
    document.querySelectorAll('.nav-item').forEach(el => {
      el.classList.toggle('active', el.dataset.section === target);
    });
    document.querySelectorAll('.page-section').forEach(el => {
      el.classList.toggle('active', el.id === `section-${target}`);
    });
    if (target === 'satellite') window.PAKMET_SATELLITE.mount();
    if (target === 'maps') {
      window.PAKMET_MAPS.mount();
      if (state.radarData) window.PAKMET_MAPS.setRadarData(state.radarData);
    }
    if (target === 'models' && state.bundle) {
      setTimeout(() => CH.drawConsensusEnvelope(document.getElementById('chart-consensus'), state.bundle.consensus), 40);
    }
    if (target === 'forecast' && state.bundle) {
      setTimeout(() => CH.drawPrecipBars(document.getElementById('chart-precip'), state.bundle.primaryHourly), 40);
    }
    if (target === 'analysis' && state.upperAir) {
      setTimeout(() => {
        CH.drawHodograph(document.getElementById('chart-hodograph'), state.upperAir.levels);
        CH.drawVerticalProfile(document.getElementById('chart-vertical'), state.upperAir.levels);
      }, 40);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------------- RENDER HOME ---------------- */
  function renderHome() {
    const el = document.getElementById('section-home');
    document.getElementById('topbar-city-label').textContent = state.city.name;

    if (state.bundleLoading && !state.bundle) {
      el.innerHTML = `<div class="glass-card loader-box"><div class="spinner"></div><span>Querying 9 global NWP models for ${U.escapeHtml(state.city.name)}…</span></div>`;
      return;
    }
    if (state.bundleError && !state.bundle) {
      el.innerHTML = `
        <div class="glass-card danger-border stack">
          <h3 class="section-title">Unable to load live forecast</h3>
          <p class="muted-text">${U.escapeHtml(state.bundleError)}</p>
          <button class="btn-primary" id="home-retry-btn" type="button" style="align-self:flex-start">Retry</button>
        </div>`;
      document.getElementById('home-retry-btn')?.addEventListener('click', loadAllForCity);
      return;
    }
    if (!state.bundle) return;

    const b = state.bundle;
    const c = b.consensus;
    const cur = b.primaryCurrent;
    const today = b.primaryDaily[0];
    const visual = U.wmoVisual(cur.code, cur.isDay, cur.wind || 0);
    const score = c.agreementScore ?? 0;

    const hourlyHtml = (b.primaryHourly || []).slice(0, 18).map(h => `
      <div class="hour-pill">
        <span class="h-time">${U.formatIsoHour(h.time)}</span>
        <div class="icon-sm">${I.render(U.wmoVisual(h.code, h.isDay, h.wind || 0), U.describeWmo(h.code))}</div>
        <span class="h-temp">${h.temp != null ? Math.round(h.temp) + '°' : '--'}</span>
        <span class="h-rain">${h.precipProb != null ? Math.round(h.precipProb) + '%' : '—'}</span>
      </div>
    `).join('');

    const fiveDayHtml = (b.primaryDaily || []).slice(0, 5).map(d => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid rgba(148,163,184,0.1)">
        <span style="width:60px;font-weight:600">${U.formatDayName(d.date)}</span>
        <div style="display:flex;align-items:center;gap:6px;width:82px">
          <span style="width:26px;height:26px;display:inline-block">${I.render(U.wmoVisual(d.code, true))}</span>
          <span class="mono-label" style="color:${(d.precipProb || 0) >= 30 ? 'var(--cyan)' : 'var(--text-muted)'}">${d.precipProb != null ? Math.round(d.precipProb) + '%' : '--'}</span>
        </div>
        <span class="mono-label">${d.min != null ? Math.round(d.min) + '°' : '--'} / <b style="color:var(--text-primary)">${d.max != null ? Math.round(d.max) + '°' : '--'}</b></span>
      </div>
    `).join('');

    const metarBadge = state.metarResult?.ok
      ? `<span class="badge badge-emerald">${state.metarResult.stations.filter(s => s.status === 'LIVE').length} LIVE METAR</span>`
      : `<span class="badge badge-amber">CORS PROXY OPTIONAL</span>`;

    el.innerHTML = `
      <div class="stack">
        <div class="hero-card">
          <div class="hero-top">
            <button class="hero-city-btn" id="hero-open-search" type="button">
              <h1>${U.escapeHtml(state.city.name)} ▾</h1>
              <div class="hero-coords">${U.escapeHtml(state.city.provinceName)} · ${state.city.lat.toFixed(2)}°N, ${state.city.lon.toFixed(2)}°E${state.city.elev != null ? ` · ${state.city.elev}m` : ''}</div>
            </button>
            <button class="btn-secondary" id="hero-change-city" type="button">Switch City</button>
          </div>

          <div class="hero-main">
            <div>
              <div class="hero-temp">${c.avgTempC != null ? Math.round(c.avgTempC) + '°' : '--°'}</div>
              <div class="hero-condition">${U.describeWmo(cur.code)}</div>
              <div class="hero-minmax">${today?.min != null && today?.max != null ? `H ${Math.round(today.max)}° · L ${Math.round(today.min)}° · ` : ''}${b.isFromCache ? 'CACHED' : 'LIVE PKT'}</div>
            </div>
            <div class="hero-icon-wrap">${I.render(visual, U.describeWmo(cur.code))}</div>
          </div>

          <div class="badge-row">
            <span class="badge badge-cyan">MODEL ESTIMATE</span>
            <span class="badge ${c.availableCount >= 7 ? 'badge-emerald' : 'badge-amber'}">${c.availableCount}/${c.totalExpected} NWP MODELS</span>
            ${b.isFromCache ? '<span class="badge badge-amber">OFFLINE CACHE</span>' : ''}
          </div>
        </div>

        <div class="grid-4">
          <div class="kpi-tile"><div class="kpi-label">Humidity</div><div class="kpi-value">${U.num(c.avgHumidity ?? cur.rh, 0, '%')}</div></div>
          <div class="kpi-tile"><div class="kpi-label">Wind (10m)</div><div class="kpi-value">${U.num(c.avgWindKmh ?? cur.wind, 0, ' km/h')}</div></div>
          <div class="kpi-tile"><div class="kpi-label">Pressure MSL</div><div class="kpi-value">${U.num(c.avgPressureHpa ?? cur.pressure, 0, ' hPa')}</div></div>
          <div class="kpi-tile"><div class="kpi-label">Dew Point</div><div class="kpi-value">${U.num(c.avgDewPointC ?? cur.dewPoint, 1, '°C')}</div></div>
        </div>

        <div class="glass-card clickable" data-go="models">
          <div class="section-header">
            <h2 class="section-title">9-Model NWP Consensus</h2>
            <span class="section-link">Compare All →</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
            <div>
              <div style="font-family:var(--font-mono);font-size:30px;font-weight:700;color:var(--cyan-bright)">${U.num(c.avgTempC, 1, '°C')}</div>
              <div class="small-muted">${c.minTempC != null ? `Range ${c.minTempC.toFixed(1)}° – ${c.maxTempC.toFixed(1)}°C · Spread ±${c.tempSpreadStdDev != null ? c.tempSpreadStdDev.toFixed(1) : '--'}°` : 'Range N/A'}</div>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end">
              <span class="badge ${c.availableCount === 9 ? 'badge-emerald' : 'badge-amber'}">${c.availableCount}/9 ACTIVE</span>
              <span class="badge no-dot ${score >= 75 ? 'badge-emerald' : score >= 55 ? 'badge-cyan' : 'badge-amber'}">${U.escapeHtml(c.agreementLabel)}</span>
            </div>
          </div>
          <div class="progress-track"><div class="progress-fill ${score >= 75 ? 'emerald' : score >= 55 ? '' : 'amber'}" style="width:${score}%"></div></div>
          <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px" class="small-muted">
            <span>Rain support: <b>${c.rainSupport}/${c.precipModelCount}</b> models (≥0.2 mm / 24h)</span>
            <span>Weighted 24h precip: <b class="mono-label">${U.num(c.weightedPrecip24hMm, 1, ' mm')}</b></span>
          </div>
          ${c.outlierNames.length ? `<div class="small-muted" style="color:var(--coral);margin-top:6px">Outlier(s): ${U.escapeHtml(c.outlierNames.join(', '))}</div>` : ''}
          ${c.missingNames.length ? `<div class="small-muted" style="color:var(--amber);margin-top:4px">Unavailable: ${U.escapeHtml(c.missingNames.join(', '))}</div>` : ''}
        </div>

        <div class="glass-card">
          <div class="section-header">
            <h2 class="section-title">Today's Hourly Forecast (PKT)</h2>
            <button class="section-link" data-go="forecast" type="button">Full Forecast →</button>
          </div>
          <div class="hourly-strip">${hourlyHtml}</div>
        </div>

        <div class="grid-2">
          <div class="glass-card clickable" data-go="forecast">
            <div class="section-header">
              <h2 class="section-title">10-Day Preview</h2>
              <span class="section-link">Expand →</span>
            </div>
            ${fiveDayHtml}
          </div>

          <div class="stack">
            <div class="glass-card clickable" data-go="stations">
              <div class="section-header">
                <h2 class="section-title">Pakistan Weather Stations</h2>
                ${metarBadge}
              </div>
              <p class="muted-text">27 verified ICAO stations (OPKC, OPLA, OPIS, OPPS, OPQT, OPSD, OPGT, OPMF &amp; more) with raw METAR decoding.</p>
            </div>
            <div class="grid-2">
              <div class="glass-card clickable" data-go="satellite">
                <h3 class="section-title">Meteosat-9</h3>
                <p class="small-muted" style="margin:6px 0 0">EUMETSAT IODC IR, WV, VIS &amp; RGB</p>
              </div>
              <div class="glass-card clickable" data-go="maps">
                <h3 class="section-title">Weather Maps</h3>
                <p class="small-muted" style="margin:6px 0 0">RainViewer Radar &amp; IR Tiles</p>
              </div>
            </div>
            <div class="glass-card clickable" data-go="analysis">
              <h3 class="section-title">Upper-Air &amp; Analysis Lab</h3>
              <p class="small-muted" style="margin:6px 0 0">CAPE, CIN, K-Index, Total Totals, LCL, Bulk Shear, Wind Hodograph</p>
            </div>
          </div>
        </div>

        <p class="small-muted">Last updated ${U.formatPktDateTime(b.fetchedAt)} · Primary hourly/daily series: ${U.escapeHtml(b.primaryModelName)}</p>
      </div>
    `;

    el.querySelector('#hero-open-search')?.addEventListener('click', openCityModal);
    el.querySelector('#hero-change-city')?.addEventListener('click', openCityModal);
    el.querySelectorAll('[data-go]').forEach(node => {
      node.addEventListener('click', () => navigate(node.dataset.go));
    });
  }

  /* ---------------- RENDER FORECAST ---------------- */
  function renderForecast() {
    const el = document.getElementById('section-forecast');
    if (!state.bundle) {
      el.innerHTML = `<div class="glass-card loader-box"><div class="spinner"></div><span>Loading forecast data…</span></div>`;
      return;
    }
    const b = state.bundle;
    const rows = (b.primaryHourly || []).slice(0, 24).map(h => `
      <tr>
        <td>${U.formatIsoHour(h.time)}</td>
        <td>${U.escapeHtml(U.describeWmo(h.code))}</td>
        <td><b>${h.temp != null ? h.temp.toFixed(1) + '°' : '--'}</b></td>
        <td style="color:${(h.precip || 0) > 0 ? 'var(--cyan-bright)' : 'inherit'}">${h.precip != null ? h.precip.toFixed(1) + ' mm' : '--'}</td>
        <td>${h.precipProb != null ? Math.round(h.precipProb) + '%' : '--'}</td>
        <td>${h.wind != null ? Math.round(h.wind) + ' km/h ' + U.compass(h.windDir) : '--'}</td>
        <td>${h.rh != null ? Math.round(h.rh) + '%' : '--'}</td>
      </tr>
    `).join('');

    const daysHtml = (b.primaryDaily || []).map((d, idx) => `
      <div>
        <div class="day-row" data-day-idx="${idx}">
          <div style="display:flex;align-items:center;gap:10px;min-width:140px">
            <span style="width:32px;height:32px;display:inline-block">${I.render(U.wmoVisual(d.code, true))}</span>
            <div>
              <div style="font-weight:600">${U.formatShortDate(d.date)}</div>
              <div class="small-muted">${U.describeWmo(d.code)}</div>
            </div>
          </div>
          <div style="text-align:right">
            <div class="mono-label" style="color:var(--text-primary);font-size:13px">${d.max != null ? Math.round(d.max) : '--'}° / ${d.min != null ? Math.round(d.min) : '--'}°</div>
            <div class="small-muted" style="color:${(d.precipProb || 0) >= 30 ? 'var(--cyan)' : 'var(--text-muted)'}">Rain ${d.precipProb != null ? Math.round(d.precipProb) : 0}% · ${d.precipSum != null ? d.precipSum.toFixed(1) : '--'} mm</div>
          </div>
        </div>
        <div class="day-details" id="day-detail-${idx}">
          <span>Max Wind: <b>${d.windMax != null ? Math.round(d.windMax) + ' km/h' : '--'}</b></span>
          <span>Max UV: <b>${d.uvMax != null ? d.uvMax.toFixed(1) : '--'}</b></span>
          <span>Sunrise: <b>${d.sunrise ? U.formatIsoHour(d.sunrise) + ' PKT' : '--'}</b></span>
          <span>Sunset: <b>${d.sunset ? U.formatIsoHour(d.sunset) + ' PKT' : '--'}</b></span>
        </div>
      </div>
    `).join('');

    el.innerHTML = `
      <div class="stack">
        <div class="section-header" style="margin-bottom:0">
          <div>
            <h2 class="section-title" style="font-size:22px">${U.escapeHtml(b.city.name)} Forecast</h2>
            <p class="small-muted">All times in PKT (UTC+5) · Primary: ${U.escapeHtml(b.primaryModelName)}</p>
          </div>
          <span class="badge badge-cyan">MODEL ESTIMATE</span>
        </div>

        <div class="glass-card">
          <h3 class="section-title" style="margin-bottom:10px">24-Hour Precipitation &amp; Probability</h3>
          <canvas id="chart-precip" class="chart-canvas"></canvas>
          <p class="small-muted" style="margin-top:8px">Bright cyan bars: rainfall mm/hr · Translucent blue bars: precipitation probability %</p>
        </div>

        <div class="glass-card">
          <h3 class="section-title" style="margin-bottom:10px">Hourly Breakdown (Next 24 Hours)</h3>
          <div class="table-scroll">
            <table class="met-table">
              <thead><tr><th>Time</th><th>Condition</th><th>Temp</th><th>Rain</th><th>Prob</th><th>Wind</th><th>RH</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </div>

        <div class="glass-card">
          <h3 class="section-title" style="margin-bottom:12px">10-Day Extended Outlook (Tap row to expand)</h3>
          <div class="stack" style="gap:8px">${daysHtml}</div>
        </div>
      </div>
    `;

    el.querySelectorAll('[data-day-idx]').forEach(row => {
      row.addEventListener('click', () => {
        document.getElementById(`day-detail-${row.dataset.dayIdx}`)?.classList.toggle('open');
      });
    });
    if (state.section === 'forecast') {
      setTimeout(() => CH.drawPrecipBars(document.getElementById('chart-precip'), b.primaryHourly), 30);
    }
  }

  /* ---------------- RENDER 9 MODELS ---------------- */
  function renderModels() {
    const el = document.getElementById('section-models');
    if (!state.bundle) {
      el.innerHTML = `<div class="glass-card loader-box"><div class="spinner"></div><span>Querying 9 global NWP models…</span></div>`;
      return;
    }
    const c = state.bundle.consensus;
    const score = c.agreementScore ?? 0;
    const lo = c.minTempC != null && c.maxTempC != null ? c.minTempC - Math.max(1, c.maxTempC - c.minTempC) * 0.2 : 0;
    const hi = c.minTempC != null && c.maxTempC != null ? c.maxTempC + Math.max(1, c.maxTempC - c.minTempC) * 0.2 : 10;
    const pct = v => `${Math.max(2, Math.min(98, ((v - lo) / Math.max(1, hi - lo)) * 100)).toFixed(1)}%`;

    const modelCards = c.models.map((m, i) => {
      const col = C.MODEL_COLORS[i % C.MODEL_COLORS.length];
      const ok = m.status === 'AVAILABLE';
      const outlier = m.isOutlierTemp || m.isOutlierPrecip;
      return `
        <div class="glass-card model-card ${!ok ? 'warn-border' : outlier ? 'danger-border' : ''}" data-model-id="${m.modelId}">
          <div class="model-head">
            <div style="display:flex;gap:10px;align-items:flex-start">
              <span class="model-dot" style="background:${ok ? col : '#64748b'}"></span>
              <div>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                  <b>${U.escapeHtml(m.displayName)}</b>
                  ${m.isAi ? `<span class="badge no-dot badge-cyan">AI/ML</span>` : ''}
                  ${outlier ? `<span class="badge no-dot badge-coral">OUTLIER</span>` : ''}
                </div>
                <div class="model-meta">${U.escapeHtml(m.agency)} · ${U.escapeHtml(m.resolution)} · Run ${U.formatUtcRun(m.runInitEpochSec)}</div>
              </div>
            </div>
            ${ok
              ? `<div style="text-align:right">
                  <div style="font-family:var(--font-mono);font-size:20px;font-weight:700;color:${m.isOutlierTemp ? 'var(--coral)' : 'var(--text-primary)'}">${U.num(m.currentTempC, 1, '°')}</div>
                  <div class="small-muted" style="color:${m.isOutlierTemp ? 'var(--coral)' : 'var(--text-muted)'}">${m.tempDelta != null ? (m.tempDelta >= 0 ? '+' : '') + m.tempDelta.toFixed(1) + '°' : '--'}</div>
                </div>`
              : `<span class="badge badge-amber">UNAVAILABLE</span>`}
          </div>
          ${ok ? `
            <div class="model-spread-bar">
              ${c.avgTempC != null ? `<span class="model-spread-mean" style="left:${pct(c.avgTempC)}"></span>` : ''}
              ${m.currentTempC != null ? `<span class="model-spread-marker" style="left:${pct(m.currentTempC)};background:${m.isOutlierTemp ? 'var(--coral)' : col}"></span>` : ''}
            </div>
            <div class="model-quick-stats">
              <span>24h Rain: <b style="color:${(m.next24hPrecipMm || 0) >= 0.2 ? 'var(--cyan-bright)' : 'inherit'}">${U.num(m.next24hPrecipMm, 1, ' mm')}</b></span>
              <span>Wind: ${U.num(m.currentWindKmh, 0, ' km/h')} ${U.compass(m.currentWindDirDeg)}</span>
              <span>RH: ${U.num(m.currentHumidity, 0, '%')}</span>
            </div>
            <div class="model-extra" id="model-extra-${m.modelId}">
              <span>Dew Pt: <b>${U.num(m.currentDewPointC, 1, '°C')}</b></span>
              <span>Cloud: <b>${U.num(m.currentCloudCover, 0, '%')}</b></span>
              <span>MSLP: <b>${U.num(m.currentPressureHpa, 0, ' hPa')}</b></span>
              <span>CAPE: <b>${U.num(m.currentCapeJKg, 0, ' J/kg')}</b></span>
              <span>Prob: <b>${U.num(m.currentPrecipProb, 0, '%')}</b></span>
              <span>Updated: <b>${U.formatPktTime(m.updatedAt)}</b></span>
            </div>
          ` : `<p class="small-muted" style="color:var(--amber);margin:8px 0 0">${U.escapeHtml(m.errorMessage || 'Model unavailable')}</p>`}
        </div>
      `;
    }).join('');

    el.innerHTML = `
      <div class="stack">
        <div class="glass-card">
          <div class="section-header">
            <div>
              <h2 class="section-title" style="font-size:22px">9-Model Consensus Engine</h2>
              <p class="small-muted">${U.escapeHtml(state.bundle.city.name)} · Updated ${U.formatPktTime(state.bundle.fetchedAt)}</p>
            </div>
            <span class="badge ${c.availableCount === 9 ? 'badge-emerald' : 'badge-amber'}">${c.availableCount}/${c.totalExpected} ACTIVE</span>
          </div>
          <div class="grid-4">
            <div class="kpi-tile"><div class="kpi-label">Mean Temp</div><div class="kpi-value cyan">${U.num(c.avgTempC, 1, '°C')}</div></div>
            <div class="kpi-tile"><div class="kpi-label">Spread (σ)</div><div class="kpi-value ${(c.tempSpreadStdDev || 0) >= 2 ? 'amber' : 'emerald'}">${c.tempSpreadStdDev != null ? '±' + c.tempSpreadStdDev.toFixed(1) + '°C' : 'N/A'}</div></div>
            <div class="kpi-tile"><div class="kpi-label">Min – Max</div><div class="kpi-value">${c.minTempC != null ? `${c.minTempC.toFixed(1)}° / ${c.maxTempC.toFixed(1)}°` : 'N/A'}</div></div>
            <div class="kpi-tile"><div class="kpi-label">Weighted 24h Rain</div><div class="kpi-value cyan">${U.num(c.weightedPrecip24hMm, 1, ' mm')}</div></div>
          </div>
          <div class="progress-track"><div class="progress-fill ${score >= 75 ? 'emerald' : score >= 55 ? '' : 'amber'}" style="width:${score}%"></div></div>
          <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px" class="small-muted">
            <span>Agreement: <b>${U.escapeHtml(c.agreementLabel)}</b> (${c.agreementScore != null ? c.agreementScore + '%' : '--'})</span>
            <span>Models supporting rain (≥0.2 mm): <b>${c.rainSupport}/${c.precipModelCount}</b></span>
          </div>
        </div>

        ${(c.outlierNames.length || c.missingNames.length) ? `
          <div class="notice-banner ${c.missingNames.length ? 'amber' : 'coral'}">
            <span class="notice-dot"></span>
            <span>${c.outlierNames.length ? `Outlier(s): <b>${U.escapeHtml(c.outlierNames.join(', '))}</b>. ` : ''}${c.missingNames.length ? `Unavailable: <b>${U.escapeHtml(c.missingNames.join(', '))}</b>. Missing values are never treated as zero.` : ''}</span>
          </div>` : ''}

        <div class="glass-card">
          <h3 class="section-title" style="margin-bottom:10px">36-Hour Temperature Spread Envelope</h3>
          <canvas id="chart-consensus" class="chart-canvas"></canvas>
          <p class="small-muted" style="margin-top:8px">Bold white line: consensus mean · Shaded cyan envelope: min–max spread · Colored lines: individual NWP models</p>
        </div>

        <h3 class="section-title">Individual Models (Click any card to expand full parameters)</h3>
        <div class="stack" style="gap:10px">${modelCards}</div>
      </div>
    `;

    el.querySelectorAll('[data-model-id]').forEach(card => {
      card.addEventListener('click', () => {
        document.getElementById(`model-extra-${card.dataset.modelId}`)?.classList.toggle('open');
      });
    });
    if (state.section === 'models') {
      setTimeout(() => CH.drawConsensusEnvelope(document.getElementById('chart-consensus'), c), 30);
    }
  }

  /* ---------------- RENDER STATIONS ---------------- */
  function renderStations() {
    const el = document.getElementById('section-stations');
    const res = state.metarResult;
    const list = res?.stations || C.STATIONS.map(s => ({ ...s, status: 'OFFLINE', obsTimeMs: null }));
    const filtered = state.stationFilter === 'ALL' ? list : list.filter(s => s.status === state.stationFilter);

    const banner = res?.ok
      ? `<div class="notice-banner emerald"><span class="notice-dot"></span><span>Live METAR observations loaded from AviationWeather.gov ${res.viaProxy ? 'via your configured CORS proxy' : ''}. Checked ${U.formatPktTime(res.fetchedAt)}.</span></div>`
      : `<div class="notice-banner amber"><span class="notice-dot"></span><span><b>Browser CORS Notice:</b> AviationWeather.gov does not send <code>Access-Control-Allow-Origin</code> headers to static GitHub Pages origins. Station metadata is shown honestly without fake observations. Click the <b>⚙ Settings</b> button to plug in an optional Cloudflare Worker proxy URL for live in-browser METAR decoding (ready-to-deploy snippet in <code>docs/API_AND_LIMITATIONS.md</code>), or use the official links below.</span></div>`;

    const cards = filtered.map(st => {
      const badgeCls = st.status === 'LIVE' ? 'badge-emerald' : st.status === 'STALE' ? 'badge-amber' : 'badge-slate';
      const awcUrl = `https://aviationweather.gov/data/metar/?ids=${encodeURIComponent(st.icao)}&hours=2`;
      return `
        <div class="glass-card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
            <div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <span class="mono-label" style="font-size:13px">${st.icao}</span>
                <b>${U.escapeHtml(st.city)}</b>
                <span class="badge ${badgeCls}">${res?.ok ? st.status : 'AWAITING PROXY'}</span>
              </div>
              <div class="small-muted">${U.escapeHtml(st.name)} · ${st.lat.toFixed(3)}°N, ${st.lon.toFixed(3)}°E · ${st.elev}m</div>
            </div>
            ${res?.ok && st.tempC != null
              ? `<div style="text-align:right">
                  <div style="font-family:var(--font-mono);font-size:20px;font-weight:700">${st.tempC.toFixed(1)}°C</div>
                  <div class="small-muted">${U.relativeAge(st.obsTimeMs)}</div>
                </div>`
              : `<a href="${awcUrl}" target="_blank" rel="noopener" class="section-link">METAR ↗</a>`}
          </div>
          ${res?.ok && st.status !== 'OFFLINE' ? `
            <div class="model-quick-stats" style="margin-top:10px">
              <span>Td: <b>${U.num(st.dewPointC, 1, '°C')}</b></span>
              <span>RH: <b>${U.num(st.rh, 0, '%')}</b></span>
              <span>Wind: <b>${U.num(st.windKmh, 0, ' km/h')} ${U.compass(st.windDir)}</b></span>
              <span>QNH: <b>${U.num(st.pressureHpa, 0, ' hPa')}</b></span>
              <span>Vis: <b>${U.num(st.visKm, 1, ' km')}</b></span>
            </div>
            ${st.rawMetar ? `<div class="mono-label" style="margin-top:8px;background:rgba(6,13,26,0.7);padding:7px 9px;border-radius:8px;word-break:break-all">${U.escapeHtml(st.rawMetar)}</div>` : ''}
          ` : ''}
        </div>
      `;
    }).join('');

    el.innerHTML = `
      <div class="stack">
        <div class="section-header" style="margin-bottom:0">
          <div>
            <h2 class="section-title" style="font-size:22px">Pakistan Weather Stations (METAR)</h2>
            <p class="small-muted">27 verified Pakistan ICAO airports · Real observations strictly separated from model forecasts</p>
          </div>
          <button class="btn-secondary" id="stations-refresh-btn" type="button">Retry METAR</button>
        </div>

        ${banner}

        <div class="chip-row">
          ${['ALL', 'LIVE', 'STALE', 'OFFLINE'].map(f =>
            `<button class="chip ${state.stationFilter === f ? 'active' : ''}" data-st-filter="${f}" type="button">${f} (${f === 'ALL' ? list.length : list.filter(s => s.status === f).length})</button>`
          ).join('')}
        </div>

        <div class="stack" style="gap:10px">${cards}</div>
      </div>
    `;

    el.querySelector('#stations-refresh-btn')?.addEventListener('click', loadMetars);
    el.querySelectorAll('[data-st-filter]').forEach(btn => {
      btn.addEventListener('click', () => { state.stationFilter = btn.dataset.stFilter; renderStations(); });
    });
  }

  /* ---------------- RENDER ANALYSIS ---------------- */
  function renderAnalysis() {
    const el = document.getElementById('section-analysis');
    if (state.upperAirLoading && !state.upperAir) {
      el.innerHTML = `<div class="glass-card loader-box"><div class="spinner"></div><span>Loading GFS upper-air sounding levels…</span></div>`;
      return;
    }
    if (state.upperAirError && !state.upperAir) {
      el.innerHTML = `<div class="glass-card danger-border"><p class="muted-text">${U.escapeHtml(state.upperAirError)}</p></div>`;
      return;
    }
    const p = state.upperAir;
    if (!p) return;

    const lvlRows = p.levels.map(l => `
      <tr>
        <td><b style="color:var(--cyan-bright)">${l.pressure} hPa</b></td>
        <td>${l.height != null ? Math.round(l.height) + ' gpm' : '~' + l.km + ' km'}</td>
        <td>${U.num(l.temp, 1, '°C')}</td>
        <td>${U.num(l.dewPoint, 1, '°C')}</td>
        <td>${U.num(l.rh, 0, '%')}</td>
        <td>${l.wind != null ? Math.round(l.wind) + ' km/h ' + U.compass(l.windDir) : 'N/A'}</td>
      </tr>
    `).join('');

    el.innerHTML = `
      <div class="stack">
        <div class="section-header" style="margin-bottom:0">
          <div>
            <h2 class="section-title" style="font-size:22px">Meteorological Analysis Lab</h2>
            <p class="small-muted">${U.escapeHtml(state.city.name)} · Valid ${U.escapeHtml(p.validTime.replace('T', ' '))} PKT</p>
          </div>
          <span class="badge badge-cyan">GFS SOUNDING</span>
        </div>

        <div class="notice-banner">
          <span class="notice-dot"></span>
          <span>Direct stability &amp; pressure-level fields from Open-Meteo GFS. K-Index, Total Totals, LCL (Espy), and Bulk Wind Shear are computed mathematically from the actual sounding.</span>
        </div>

        <div class="grid-4">
          <div class="kpi-tile"><div class="kpi-label">SBCAPE</div><div class="kpi-value ${(p.sbCape || 0) >= 1000 ? 'coral' : 'cyan'}">${U.num(p.sbCape, 0, ' J/kg')}</div></div>
          <div class="kpi-tile"><div class="kpi-label">CIN</div><div class="kpi-value">${U.num(p.cin, 0, ' J/kg')}</div></div>
          <div class="kpi-tile"><div class="kpi-label">Lifted Index</div><div class="kpi-value ${(p.liftedIndex ?? 0) < -2 ? 'amber' : ''}">${U.num(p.liftedIndex, 1, '°C')}</div></div>
          <div class="kpi-tile"><div class="kpi-label">Freezing Level</div><div class="kpi-value">${U.num(p.freezingLevel, 0, ' m')}</div></div>
          <div class="kpi-tile"><div class="kpi-label">K-Index (Calc)</div><div class="kpi-value ${(p.kIndex || 0) >= 30 ? 'amber' : ''}">${U.num(p.kIndex, 1)}</div></div>
          <div class="kpi-tile"><div class="kpi-label">Total Totals (Calc)</div><div class="kpi-value ${(p.totalTotals || 0) >= 48 ? 'amber' : ''}">${U.num(p.totalTotals, 1)}</div></div>
          <div class="kpi-tile"><div class="kpi-label">LCL (Espy)</div><div class="kpi-value">${U.num(p.lcl, 0, ' m')}</div></div>
          <div class="kpi-tile"><div class="kpi-label">0–6 km Shear</div><div class="kpi-value ${(p.shear06Kt || 0) >= 35 ? 'amber' : 'emerald'}">${U.num(p.shear06Kt, 1, ' kt')}</div></div>
        </div>

        <div class="grid-2">
          <div class="glass-card">
            <h3 class="section-title" style="margin-bottom:8px">Wind Hodograph (925–250 hPa)</h3>
            <canvas id="chart-hodograph" class="chart-canvas"></canvas>
            <p class="small-muted" style="margin-top:6px">Plotted from real GFS wind vectors in knots.</p>
          </div>
          <div class="glass-card">
            <h3 class="section-title" style="margin-bottom:8px">Vertical Temp &amp; Dew Point Profile</h3>
            <canvas id="chart-vertical" class="chart-canvas"></canvas>
            <p class="small-muted" style="margin-top:6px">Red: Temperature · Green: Dew Point · Dashed cyan: 0°C isotherm.</p>
          </div>
        </div>

        <div class="glass-card">
          <h3 class="section-title" style="margin-bottom:10px">Upper-Air Pressure Levels (925 / 850 / 700 / 500 / 300 / 250 hPa)</h3>
          <div class="table-scroll">
            <table class="met-table">
              <thead><tr><th>Level</th><th>Height</th><th>Temp</th><th>Dew Pt</th><th>RH</th><th>Wind</th></tr></thead>
              <tbody>${lvlRows}</tbody>
            </table>
          </div>
        </div>

        <div class="notice-banner amber">
          <span class="notice-dot"></span>
          <span><b>Unavailable in open feed (not fabricated):</b> MUCAPE, MLCAPE, PWAT, LFC, 0–3 km SRH, Temperature Advection, Relative Vorticity, and 500 hPa Omega Vertical Velocity.</span>
        </div>
      </div>
    `;

    if (state.section === 'analysis') {
      setTimeout(() => {
        CH.drawHodograph(document.getElementById('chart-hodograph'), p.levels);
        CH.drawVerticalProfile(document.getElementById('chart-vertical'), p.levels);
      }, 30);
    }
  }

  /* ---------------- DATA LOADERS ---------------- */
  async function loadAllForCity() {
    const city = state.city;
    state.bundleLoading = true;
    state.bundleError = null;
    state.upperAirLoading = true;
    state.upperAirError = null;

    const cached = readCache(cacheKey('bundle', city.id));
    if (cached) state.bundle = { ...cached, isFromCache: true };
    renderHome(); renderForecast(); renderModels(); renderAnalysis();

    const btn = document.getElementById('btn-refresh-all');
    btn?.classList.add('spinning');

    try {
      const fresh = await A.fetchCityWeather9Models(city);
      state.bundle = fresh;
      writeCache(cacheKey('bundle', city.id), fresh);
    } catch (err) {
      state.bundleError = err.message || 'Network error loading NWP models.';
      if (!state.bundle) toast('Could not load live forecast models');
    } finally {
      state.bundleLoading = false;
      renderHome(); renderForecast(); renderModels();
    }

    try {
      state.upperAir = await A.fetchUpperAir(city);
    } catch (err) {
      state.upperAirError = err.message || 'Upper-air sounding unavailable.';
    } finally {
      state.upperAirLoading = false;
      renderAnalysis();
      btn?.classList.remove('spinning');
    }
  }

  async function loadMetars() {
    state.metarLoading = true;
    state.metarResult = await A.fetchMetars();
    state.metarLoading = false;
    window.PAKMET_MAPS.updateStationMarkers(state.metarResult.stations);
    renderStations();
    renderHome();
  }

  async function loadRadar() {
    try {
      state.radarData = await A.fetchRainViewer();
      window.PAKMET_MAPS.setRadarData(state.radarData);
    } catch { /* handled inside maps */ }
  }

  /* ---------------- CITY SEARCH MODAL ---------------- */
  function openCityModal() {
    document.getElementById('city-modal').classList.remove('hidden');
    renderProvinceChips();
    renderCityResults(C.CITIES);
    document.getElementById('city-search-input').focus();
  }
  function closeCityModal() { document.getElementById('city-modal').classList.add('hidden'); }

  function renderProvinceChips() {
    const row = document.getElementById('province-chips');
    row.innerHTML = C.PROVINCES.map(p =>
      `<button class="chip ${state.provinceFilter === p.code ? 'active' : ''}" data-prov="${p.code}" type="button">${p.code}</button>`
    ).join('');
    row.querySelectorAll('[data-prov]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.provinceFilter = btn.dataset.prov;
        document.getElementById('city-search-input').value = '';
        renderProvinceChips();
        const filtered = state.provinceFilter === 'ALL' ? C.CITIES : C.CITIES.filter(c => c.province === state.provinceFilter);
        renderCityResults(filtered);
      });
    });
  }

  function renderCityResults(list) {
    const box = document.getElementById('city-list-results');
    if (!list.length) {
      box.innerHTML = `<p class="muted-text" style="padding:18px 8px">No matching Pakistan locations found.</p>`;
      return;
    }
    box.innerHTML = list.map(c => `
      <div class="city-row ${c.id === state.city.id ? 'active' : ''}" data-city-json="${U.escapeHtml(JSON.stringify(c))}">
        <div>
          <div class="city-name">${U.escapeHtml(c.name)}</div>
          <div class="city-sub">${U.escapeHtml(c.provinceName)}${c.elev != null ? ` · ${c.elev}m` : ''}</div>
        </div>
        <div class="city-coord">${c.lat.toFixed(2)}°N ${c.lon.toFixed(2)}°E</div>
      </div>
    `).join('');
    box.querySelectorAll('[data-city-json]').forEach(row => {
      row.addEventListener('click', () => {
        state.city = JSON.parse(row.dataset.cityJson);
        localStorage.setItem('pakmet_last_city', JSON.stringify(state.city));
        closeCityModal();
        loadAllForCity();
        toast(`Switched to ${state.city.name}`);
      });
    });
  }

  /* ---------------- BOOTSTRAP ---------------- */
  function init() {
    const savedCity = readCache('pakmet_last_city');
    if (savedCity?.lat && savedCity?.lon) state.city = savedCity;

    document.querySelectorAll('.nav-item').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        navigate(link.dataset.section);
      });
    });
    window.addEventListener('hashchange', () => navigate(window.location.hash.replace('#', '') || 'home'));

    document.getElementById('btn-open-search').addEventListener('click', openCityModal);
    document.getElementById('btn-close-search').addEventListener('click', closeCityModal);
    document.getElementById('city-modal').addEventListener('click', (e) => {
      if (e.target.id === 'city-modal') closeCityModal();
    });
    document.getElementById('city-search-input').addEventListener('input', (e) => {
      const q = e.target.value;
      clearTimeout(state.searchTimer);
      state.searchTimer = setTimeout(async () => {
        const res = await A.searchCities(q);
        renderCityResults(res);
      }, 240);
    });

    document.getElementById('btn-open-settings').addEventListener('click', () => {
      document.getElementById('proxy-url-input').value = A.getProxyBase();
      document.getElementById('settings-modal').classList.remove('hidden');
    });
    document.getElementById('btn-close-settings').addEventListener('click', () => {
      document.getElementById('settings-modal').classList.add('hidden');
    });
    document.getElementById('btn-save-settings').addEventListener('click', () => {
      localStorage.setItem('pakmet_cors_proxy', document.getElementById('proxy-url-input').value.trim());
      document.getElementById('settings-modal').classList.add('hidden');
      loadMetars();
      toast('Settings saved & refreshing METAR stations');
    });
    document.getElementById('btn-clear-cache').addEventListener('click', () => {
      Object.keys(localStorage).filter(k => k.startsWith('pakmet_cache_')).forEach(k => localStorage.removeItem(k));
      toast('Local forecast cache cleared');
    });
    document.getElementById('btn-exit-fullscreen').addEventListener('click', () => {
      document.getElementById('satellite-fullscreen').classList.add('hidden');
    });
    document.getElementById('btn-refresh-all').addEventListener('click', () => {
      loadAllForCity(); loadMetars(); loadRadar();
      toast('Refreshing all meteorological feeds…');
    });

    window.addEventListener('resize', () => {
      if (state.section === 'models' && state.bundle) CH.drawConsensusEnvelope(document.getElementById('chart-consensus'), state.bundle.consensus);
      if (state.section === 'forecast' && state.bundle) CH.drawPrecipBars(document.getElementById('chart-precip'), state.bundle.primaryHourly);
      if (state.section === 'analysis' && state.upperAir) {
        CH.drawHodograph(document.getElementById('chart-hodograph'), state.upperAir.levels);
        CH.drawVerticalProfile(document.getElementById('chart-vertical'), state.upperAir.levels);
      }
    });

    navigate(window.location.hash.replace('#', '') || 'home');
    loadAllForCity();
    loadMetars();
    loadRadar();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
