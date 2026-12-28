/* PakMet Web — Meteosat-9 IODC Satellite Viewer (EUMETSAT WMS GetMap) */
window.PAKMET_SATELLITE = (function () {
  const C = window.PAKMET_CONFIG;
  const A = window.PAKMET_API;
  const U = window.PAKMET_UTILS;

  let product = C.SATELLITE_PRODUCTS[0];
  let wideView = true;
  let slots = [];
  let frameIdx = 0;
  let timer = null;
  let zoom = 1, panX = 0, panY = 0;
  let initialized = false;

  function currentUrl() {
    const slot = slots[frameIdx];
    return A.buildEumetsatGetMapUrl(product.layer, slot?.isoUtc || null, wideView);
  }

  function applyTransform() {
    const img = document.getElementById('sat-live-img');
    if (img) img.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
  }

  function updateFrameUi() {
    const img = document.getElementById('sat-live-img');
    const status = document.getElementById('sat-status-badge');
    const timeEl = document.getElementById('sat-frame-time');
    const countEl = document.getElementById('sat-frame-count');
    const slider = document.getElementById('sat-timeline-slider');
    const geoEl = document.getElementById('sat-geo-bounds');
    const errEl = document.getElementById('sat-error-box');

    const slot = slots[frameIdx];
    const url = currentUrl();
    if (timeEl) timeEl.textContent = slot ? `Slot: ${U.formatPktDateTime(slot.ms)}` : '--';
    if (countEl) countEl.textContent = `${frameIdx + 1}/${slots.length}`;
    if (slider) { slider.max = Math.max(0, slots.length - 1); slider.value = String(frameIdx); }
    if (geoEl) geoEl.textContent = wideView ? '6°N–44°N · 46°E–96°E (EPSG:4326)' : '21°N–39°N · 58°E–80°E (EPSG:4326)';
    if (errEl) errEl.classList.add('hidden');
    if (img) {
      img.style.opacity = '0.55';
      img.onload = () => {
        img.style.opacity = '1';
        if (status) { status.className = 'badge badge-emerald'; status.textContent = 'EUMETSAT WMS LIVE'; }
      };
      img.onerror = () => {
        img.style.opacity = '0.15';
        if (status) { status.className = 'badge badge-coral'; status.textContent = 'FRAME UNAVAILABLE'; }
        if (errEl) errEl.classList.remove('hidden');
      };
      img.src = url;
    }
    // Keep fullscreen synced if open
    const fsImg = document.getElementById('fs-sat-img');
    if (fsImg) fsImg.src = url;
    const fsTime = document.getElementById('fs-sat-time');
    if (fsTime && slot) fsTime.textContent = U.formatPktDateTime(slot.ms);
  }

  function stopAnim() {
    if (timer) { clearInterval(timer); timer = null; }
    const btn = document.getElementById('sat-play-btn');
    if (btn) btn.textContent = '▶ Play';
  }

  function toggleAnim() {
    const btn = document.getElementById('sat-play-btn');
    if (timer) { stopAnim(); return; }
    if (btn) btn.textContent = '❚❚ Pause';
    timer = setInterval(() => {
      frameIdx = (frameIdx + 1) % slots.length;
      updateFrameUi();
    }, 1100);
  }

  function mount() {
    const root = document.getElementById('satellite-mount');
    if (!root || initialized) return;
    initialized = true;
    slots = A.getRecentMeteosatSlots(8);
    frameIdx = slots.length - 1;

    root.innerHTML = `
      <div class="stack">
        <div class="section-header" style="margin-bottom:0">
          <div>
            <h2 class="section-title" style="font-size:22px">Meteosat-9 Satellite (IODC)</h2>
            <p class="small-muted">EUMETSAT EUMETView WMS · 45.5°E Indian Ocean Data Coverage</p>
          </div>
          <button class="btn-secondary" id="sat-refresh-btn" type="button">Refresh Slots</button>
        </div>

        <div class="chip-row" id="sat-product-chips">
          ${C.SATELLITE_PRODUCTS.map((p, i) =>
            `<button class="chip ${i === 0 ? 'active' : ''}" data-sat-prod="${p.id}" type="button">${p.short}</button>`
          ).join('')}
        </div>

        <div class="chip-row">
          <button class="chip active" id="sat-scope-wide" type="button">South Asia &amp; Seas</button>
          <button class="chip" id="sat-scope-pak" type="button">Pakistan Focus</button>
          <button class="chip" id="sat-zoom-in" type="button">Zoom +</button>
          <button class="chip" id="sat-zoom-out" type="button">Zoom −</button>
          <button class="chip" id="sat-zoom-reset" type="button">Reset View</button>
          <button class="chip" id="sat-fs-btn" type="button">Full Screen</button>
        </div>

        <div class="glass-card">
          <div class="section-header">
            <span class="badge badge-cyan" id="sat-status-badge">CONNECTING WMS…</span>
            <span class="mono-label" id="sat-layer-label">${product.layer}</span>
          </div>

          <div class="viewer-frame">
            <div class="sat-img-stage" id="sat-stage">
              <img id="sat-live-img" alt="EUMETSAT Meteosat-9 IODC satellite imagery" />
            </div>
            <div class="viewer-overlay-tag" id="sat-geo-bounds">6°N–44°N · 46°E–96°E (EPSG:4326)</div>
          </div>

          <div id="sat-error-box" class="notice-banner coral hidden" style="margin-top:12px">
            <span class="notice-dot"></span>
            <span>EUMETSAT WMS did not return an image for this layer or timestamp slot. No dummy satellite imagery is substituted. Check network access or try IR 10.8 µm / Natural RGB.</span>
          </div>

          <div class="controls-bar">
            <button class="btn-primary" id="sat-play-btn" type="button">▶ Play</button>
            <input type="range" id="sat-timeline-slider" min="0" max="7" step="1" value="7" aria-label="Satellite timeline scrubber" />
            <span class="mono-label" id="sat-frame-count">8/8</span>
          </div>
          <div class="small-muted" id="sat-frame-time" style="margin-top:6px">--</div>
        </div>

        <div class="glass-card">
          <h3 class="section-title" id="sat-prod-title">${product.label}</h3>
          <p class="muted-text" id="sat-prod-desc" style="margin-top:6px">${product.desc}</p>
          <p class="small-muted" style="margin-top:8px">Coverage: Pakistan · Northern India · Arabian Sea · Bay of Bengal · Afghanistan · Iran · Central Asia.</p>
        </div>

        <div class="notice-banner amber">
          <span class="notice-dot"></span>
          <span>Because EUMETSAT <code>GetCapabilities</code> XML often restricts browser CORS, PakMet loads georeferenced <code>GetMap</code> PNG imagery directly using operational 15-minute UTC scan slots (accounting for downlink lag). Timestamps are shown in PKT (UTC+5).</span>
        </div>
      </div>
    `;

    // Bind events
    root.querySelectorAll('[data-sat-prod]').forEach(btn => {
      btn.addEventListener('click', () => {
        stopAnim();
        product = C.SATELLITE_PRODUCTS.find(p => p.id === btn.dataset.satProd) || C.SATELLITE_PRODUCTS[0];
        root.querySelectorAll('[data-sat-prod]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById('sat-layer-label').textContent = product.layer;
        document.getElementById('sat-prod-title').textContent = product.label;
        document.getElementById('sat-prod-desc').textContent = product.desc;
        updateFrameUi();
      });
    });

    document.getElementById('sat-scope-wide').addEventListener('click', (e) => {
      wideView = true; zoom = 1; panX = 0; panY = 0; applyTransform();
      e.currentTarget.classList.add('active');
      document.getElementById('sat-scope-pak').classList.remove('active');
      updateFrameUi();
    });
    document.getElementById('sat-scope-pak').addEventListener('click', (e) => {
      wideView = false; zoom = 1; panX = 0; panY = 0; applyTransform();
      e.currentTarget.classList.add('active');
      document.getElementById('sat-scope-wide').classList.remove('active');
      updateFrameUi();
    });
    document.getElementById('sat-zoom-in').addEventListener('click', () => { zoom = Math.min(4.5, zoom + 0.5); applyTransform(); });
    document.getElementById('sat-zoom-out').addEventListener('click', () => { zoom = Math.max(1, zoom - 0.5); if (zoom === 1) { panX = 0; panY = 0; } applyTransform(); });
    document.getElementById('sat-zoom-reset').addEventListener('click', () => { zoom = 1; panX = 0; panY = 0; applyTransform(); });
    document.getElementById('sat-play-btn').addEventListener('click', toggleAnim);
    document.getElementById('sat-refresh-btn').addEventListener('click', () => {
      stopAnim();
      slots = A.getRecentMeteosatSlots(8);
      frameIdx = slots.length - 1;
      updateFrameUi();
    });
    document.getElementById('sat-timeline-slider').addEventListener('input', (e) => {
      stopAnim();
      frameIdx = Number(e.target.value);
      updateFrameUi();
    });

    // Drag pan on satellite stage
    const stage = document.getElementById('sat-stage');
    let dragging = false, sx = 0, sy = 0;
    stage.addEventListener('pointerdown', (e) => {
      if (zoom <= 1) return;
      dragging = true; sx = e.clientX - panX; sy = e.clientY - panY;
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      panX = e.clientX - sx; panY = e.clientY - sy; applyTransform();
    });
    stage.addEventListener('pointerup', () => { dragging = false; });

    // Fullscreen viewer
    document.getElementById('sat-fs-btn').addEventListener('click', () => {
      const overlay = document.getElementById('satellite-fullscreen');
      const fsStage = document.getElementById('fs-sat-stage');
      document.getElementById('fs-sat-title').textContent = `Meteosat-9 · ${product.label}`;
      fsStage.innerHTML = `<img id="fs-sat-img" src="${currentUrl()}" alt="${product.label}" />`;
      const slot = slots[frameIdx];
      document.getElementById('fs-sat-time').textContent = slot ? U.formatPktDateTime(slot.ms) : '--';
      overlay.classList.remove('hidden');
    });

    updateFrameUi();
  }

  return { mount, stopAnim };
})();
