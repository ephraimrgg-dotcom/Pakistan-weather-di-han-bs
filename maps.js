/* PakMet Web — Interactive Leaflet Weather Maps (CARTO Dark + RainViewer Radar/IR + EUMETSAT WMS + Station Pins) */
window.PAKMET_MAPS = (function () {
  const C = window.PAKMET_CONFIG;
  const U = window.PAKMET_UTILS;

  let map = null;
  let overlayLayer = null;
  let stationLayer = null;
  let radarData = null;
  let activeLayer = 'radar';
  let opacity = 0.78;
  let frameIdx = 0;
  let animTimer = null;
  let initialized = false;

  function activeFrames() {
    if (!radarData) return [];
    if (activeLayer === 'radar') return [...(radarData.pastRadar || []), ...(radarData.nowcastRadar || [])];
    if (activeLayer === 'ir') return radarData.infrared || [];
    return [];
  }

  function clearOverlay() {
    if (overlayLayer && map) {
      map.removeLayer(overlayLayer);
      overlayLayer = null;
    }
  }

  function renderOverlay() {
    if (!map) return;
    clearOverlay();
    const badge = document.getElementById('map-status-badge');
    const timeEl = document.getElementById('map-frame-time');
    const slider = document.getElementById('map-timeline-slider');
    const controls = document.getElementById('map-anim-controls');
    const frames = activeFrames();

    if (activeLayer === 'eumetsat') {
      if (controls) controls.classList.add('hidden');
      overlayLayer = L.tileLayer.wms(C.EUMETSAT_WMS_BASE, {
        layers: 'msg_iodc:ir108',
        format: 'image/png',
        transparent: true,
        opacity,
        attribution: '&copy; EUMETSAT'
      }).addTo(map);
      if (badge) { badge.className = 'badge badge-cyan'; badge.textContent = 'EUMETSAT WMS OVERLAY'; }
      if (timeEl) timeEl.textContent = 'Layer: msg_iodc:ir108 (Live WMS Request)';
      return;
    }

    if (activeLayer === 'stations' || activeLayer === 'base') {
      if (controls) controls.classList.add('hidden');
      if (badge) { badge.className = 'badge badge-emerald'; badge.textContent = activeLayer === 'stations' ? '27 ICAO PINS' : 'BASE MAP'; }
      if (timeEl) timeEl.textContent = activeLayer === 'stations' ? 'Tap any station marker for ICAO coordinates' : 'CARTO Dark Matter basemap';
      return;
    }

    if (!frames.length || !radarData?.host) {
      if (controls) controls.classList.add('hidden');
      if (badge) { badge.className = 'badge badge-amber'; badge.textContent = 'FEED UNAVAILABLE'; }
      if (timeEl) timeEl.textContent = 'RainViewer frames could not be loaded.';
      return;
    }

    if (controls) controls.classList.remove('hidden');
    frameIdx = Math.min(Math.max(0, frameIdx), frames.length - 1);
    const frame = frames[frameIdx];
    const color = activeLayer === 'radar' ? '2' : '0';
    const opts = activeLayer === 'radar' ? '1_1' : '0_0';
    const tileUrl = `${radarData.host}${frame.path}/256/{z}/{x}/{y}/${color}/${opts}.png`;
    overlayLayer = L.tileLayer(tileUrl, {
      tileSize: 256,
      opacity,
      attribution: '&copy; RainViewer'
    }).addTo(map);

    if (slider) { slider.max = String(frames.length - 1); slider.value = String(frameIdx); }
    if (badge) { badge.className = 'badge badge-emerald'; badge.textContent = `${activeLayer.toUpperCase()} LIVE`; }
    if (timeEl) timeEl.textContent = `Frame: ${U.formatPktDateTime(frame.time * 1000)} (${frameIdx + 1}/${frames.length})`;
  }

  function stopAnim() {
    if (animTimer) { clearInterval(animTimer); animTimer = null; }
    const btn = document.getElementById('map-play-btn');
    if (btn) btn.textContent = '▶ Play';
  }

  function toggleAnim() {
    const frames = activeFrames();
    if (frames.length < 2) return;
    if (animTimer) { stopAnim(); return; }
    const btn = document.getElementById('map-play-btn');
    if (btn) btn.textContent = '❚❚ Pause';
    animTimer = setInterval(() => {
      frameIdx = (frameIdx + 1) % activeFrames().length;
      renderOverlay();
    }, 800);
  }

  function updateStationMarkers(stations) {
    if (!map || typeof L === 'undefined') return;
    if (stationLayer) map.removeLayer(stationLayer);
    stationLayer = L.layerGroup();
    const list = stations && stations.length ? stations : C.STATIONS;
    list.forEach(st => {
      const color = st.status === 'LIVE' ? '#10b981' : st.status === 'STALE' ? '#f59e0b' : '#38bdf8';
      const marker = L.circleMarker([st.lat, st.lon], {
        radius: 6, color: '#060d1a', weight: 1.5, fillColor: color, fillOpacity: 0.92
      });
      const detail = st.tempC != null ? `<br>METAR: <b>${st.tempC.toFixed(1)}°C</b>` : '';
      marker.bindPopup(`<b>${st.icao} · ${st.city}</b><br>${st.name}<br>${st.lat.toFixed(3)}°N, ${st.lon.toFixed(3)}°E${detail}`);
      marker.addTo(stationLayer);
    });
    stationLayer.addTo(map);
  }

  function setRadarData(data) {
    radarData = data;
    const frames = activeFrames();
    frameIdx = Math.max(0, frames.length - 1);
    if (initialized) renderOverlay();
  }

  function mount() {
    const root = document.getElementById('maps-mount');
    if (!root) return;
    if (initialized) {
      setTimeout(() => map?.invalidateSize(), 150);
      return;
    }
    initialized = true;

    root.innerHTML = `
      <div class="stack">
        <div class="section-header" style="margin-bottom:0">
          <div>
            <h2 class="section-title" style="font-size:22px">Interactive Weather Maps</h2>
            <p class="small-muted">Leaflet · CARTO Dark Matter · RainViewer Radar/IR · EUMETSAT WMS</p>
          </div>
          <span class="badge badge-cyan" id="map-status-badge">INITIALIZING</span>
        </div>

        <div class="chip-row" id="map-layer-chips">
          <button class="chip active" data-layer="radar" type="button">RainViewer Radar</button>
          <button class="chip" data-layer="ir" type="button">IR Satellite</button>
          <button class="chip" data-layer="eumetsat" type="button">Meteosat-9 IR WMS</button>
          <button class="chip" data-layer="stations" type="button">ICAO Stations</button>
          <button class="chip" data-layer="base" type="button">Basemap Only</button>
        </div>

        <div class="glass-card">
          <div class="viewer-frame" id="leaflet-map-el"></div>
          <div id="map-anim-controls" class="controls-bar">
            <button class="btn-primary" id="map-play-btn" type="button">▶ Play</button>
            <input type="range" id="map-timeline-slider" min="0" max="1" step="1" value="0" aria-label="Radar frame timeline" />
            <label class="small-muted" for="map-opacity-slider">Opacity</label>
            <input type="range" id="map-opacity-slider" min="0.2" max="1" step="0.05" value="0.78" style="max-width:110px" />
          </div>
          <div class="small-muted" id="map-frame-time" style="margin-top:8px">Centered on Pakistan (30.4°N, 69.3°E)</div>
        </div>

        <div class="notice-banner">
          <span class="notice-dot"></span>
          <span>Live precipitation radar &amp; IR tiles stream directly from RainViewer (CORS-enabled). Meteosat-9 IR uses EUMETSAT WMS tiles.</span>
        </div>
      </div>
    `;

    if (typeof L === 'undefined') {
      document.getElementById('leaflet-map-el').innerHTML =
        '<div class="loader-box">Leaflet library failed to load from CDN. Check internet connection.</div>';
      return;
    }

    map = L.map('leaflet-map-el', { zoomControl: true }).setView([30.4, 69.3], 5);
    L.tileLayer(C.CARTO_DARK_TILES, {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 18
    }).addTo(map);

    updateStationMarkers(null);
    renderOverlay();
    setTimeout(() => map.invalidateSize(), 200);

    root.querySelectorAll('[data-layer]').forEach(btn => {
      btn.addEventListener('click', () => {
        stopAnim();
        activeLayer = btn.dataset.layer;
        root.querySelectorAll('[data-layer]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        frameIdx = Math.max(0, activeFrames().length - 1);
        renderOverlay();
      });
    });

    document.getElementById('map-play-btn').addEventListener('click', toggleAnim);
    document.getElementById('map-timeline-slider').addEventListener('input', (e) => {
      stopAnim();
      frameIdx = Number(e.target.value);
      renderOverlay();
    });
    document.getElementById('map-opacity-slider').addEventListener('input', (e) => {
      opacity = Number(e.target.value);
      if (overlayLayer && overlayLayer.setOpacity) overlayLayer.setOpacity(opacity);
    });
  }

  return { mount, setRadarData, updateStationMarkers, stopAnim };
})();
