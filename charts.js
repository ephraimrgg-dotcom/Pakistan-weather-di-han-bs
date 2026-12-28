/* PakMet Web — Interactive HTML5 Canvas Meteorological Charts */
window.PAKMET_CHARTS = (function () {
  const C = window.PAKMET_CONFIG;
  const U = window.PAKMET_UTILS;

  function prepCanvas(canvas, heightCss) {
    const dpr = window.devicePixelRatio || 1;
    const widthCss = canvas.parentElement?.clientWidth || 640;
    canvas.width = Math.max(300, Math.round(widthCss * dpr));
    canvas.height = Math.round(heightCss * dpr);
    canvas.style.height = `${heightCss}px`;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    return { ctx, w: widthCss, h: heightCss };
  }

  function drawConsensusEnvelope(canvas, consensus) {
    const sliced = (consensus?.hourlyConsensus || []).slice(0, 36);
    if (!canvas || sliced.length < 2) return;
    const all = sliced.flatMap(p => [p.minTemp, p.maxTemp, p.meanTemp]).filter(v => v != null);
    if (!all.length) return;
    const minV = Math.min(...all) - 2;
    const maxV = Math.max(...all) + 2;
    const span = Math.max(1, maxV - minV);

    const { ctx, w, h } = prepCanvas(canvas, 240);
    const padL = 42, padR = 14, padT = 18, padB = 28;
    const cw = w - padL - padR, ch = h - padT - padB;
    const xAt = i => padL + cw * (i / (sliced.length - 1));
    const yAt = v => padT + ch * (1 - (v - minV) / span);

    ctx.clearRect(0, 0, w, h);
    ctx.font = '11px JetBrains Mono, monospace';
    ctx.strokeStyle = 'rgba(148,163,184,0.16)';
    ctx.setLineDash([4, 4]);
    for (let s = 0; s <= 4; s++) {
      const val = minV + span * (s / 4);
      const y = yAt(val);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`${Math.round(val)}°`, 6, y + 4);
    }
    ctx.setLineDash([]);

    // Shaded min-max envelope
    const grad = ctx.createLinearGradient(0, padT, 0, padT + ch);
    grad.addColorStop(0, 'rgba(56,189,248,0.28)');
    grad.addColorStop(1, 'rgba(14,165,233,0.06)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    sliced.forEach((p, i) => {
      if (p.maxTemp == null) return;
      const x = xAt(i), y = yAt(p.maxTemp);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    for (let i = sliced.length - 1; i >= 0; i--) {
      if (sliced[i].minTemp != null) ctx.lineTo(xAt(i), yAt(sliced[i].minTemp));
    }
    ctx.closePath();
    ctx.fill();

    // Individual model lines
    const idxMap = new Map(sliced.map((p, i) => [p.time, i]));
    (consensus.models || []).filter(m => m.status === 'AVAILABLE').forEach((m, mIdx) => {
      ctx.strokeStyle = C.MODEL_COLORS[mIdx % C.MODEL_COLORS.length] + '99';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      let started = false;
      for (const pt of (m.hourly || [])) {
        const i = idxMap.get(pt.time);
        if (i === undefined || pt.temp == null) continue;
        if (!started) { ctx.moveTo(xAt(i), yAt(pt.temp)); started = true; }
        else ctx.lineTo(xAt(i), yAt(pt.temp));
      }
      ctx.stroke();
    });

    // Mean bold curve
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    let ms = false;
    sliced.forEach((p, i) => {
      if (p.meanTemp == null) return;
      if (!ms) { ctx.moveTo(xAt(i), yAt(p.meanTemp)); ms = true; }
      else ctx.lineTo(xAt(i), yAt(p.meanTemp));
    });
    ctx.stroke();

    // X labels
    ctx.fillStyle = '#94a3b8';
    const step = Math.max(1, Math.floor(sliced.length / 6));
    for (let i = 0; i < sliced.length; i += step) {
      ctx.fillText(U.formatIsoHour(sliced[i].time), xAt(i) - 16, h - 8);
    }
  }

  function drawPrecipBars(canvas, hourly) {
    const sliced = (hourly || []).slice(0, 24);
    if (!canvas || !sliced.length) return;
    const maxMm = Math.max(2, ...sliced.map(p => p.precip || 0));
    const { ctx, w, h } = prepCanvas(canvas, 150);
    const padB = 24, padT = 12, availH = h - padB - padT;
    const slot = w / sliced.length;
    const bw = Math.max(4, slot * 0.62);

    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(148,163,184,0.25)';
    ctx.beginPath(); ctx.moveTo(0, h - padB); ctx.lineTo(w, h - padB); ctx.stroke();
    ctx.font = '10px JetBrains Mono, monospace';

    sliced.forEach((p, i) => {
      const cx = i * slot + slot / 2;
      const prob = Math.min(100, Math.max(0, p.precipProb || 0)) / 100;
      if (prob > 0) {
        const ph = prob * availH;
        ctx.fillStyle = 'rgba(14,165,233,0.25)';
        ctx.fillRect(cx - bw / 2, h - padB - ph, bw, ph);
      }
      const mm = Math.max(0, p.precip || 0);
      if (mm > 0) {
        const mh = Math.max(3, (mm / maxMm) * availH);
        const grad = ctx.createLinearGradient(0, h - padB - mh, 0, h - padB);
        grad.addColorStop(0, '#7dd3fc');
        grad.addColorStop(1, '#38bdf8');
        ctx.fillStyle = grad;
        ctx.fillRect(cx - bw / 2, h - padB - mh, bw, mh);
      }
      if (i % 4 === 0) {
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(U.formatIsoHour(p.time), cx - 14, h - 6);
      }
    });
  }

  function drawHodograph(canvas, levels) {
    if (!canvas || !levels?.length) return;
    const pts = levels
      .filter(l => l.wind != null && l.windDir != null)
      .map(l => {
        const uv = U.windToUv(U.kmhToKnots(l.wind), l.windDir);
        return { label: `${l.pressure}`, u: uv.u, v: uv.v };
      });
    const maxKt = Math.max(30, ...pts.map(p => Math.hypot(p.u, p.v))) * 1.15;

    const { ctx, w, h } = prepCanvas(canvas, 290);
    const cx = w / 2, cy = h / 2, rMax = Math.min(w, h) * 0.41;

    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(148,163,184,0.2)';
    ctx.font = '10px JetBrains Mono, monospace';
    [0.25, 0.5, 0.75, 1].forEach(f => {
      ctx.beginPath(); ctx.arc(cx, cy, rMax * f, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.fillText(`${Math.round(maxKt * f)}kt`, cx + 4, cy - rMax * f + 12);
    });
    ctx.beginPath(); ctx.moveTo(cx - rMax, cy); ctx.lineTo(cx + rMax, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy - rMax); ctx.lineTo(cx, cy + rMax); ctx.stroke();

    const colors = ['#38bdf8', '#60a5fa', '#a78bfa', '#fbbf24', '#f97316', '#fb7185'];
    const mapped = pts.map((p, i) => ({
      label: p.label,
      x: cx + (p.u / maxKt) * rMax,
      y: cy - (p.v / maxKt) * rMax,
      color: colors[i % colors.length]
    }));

    for (let i = 0; i < mapped.length - 1; i++) {
      ctx.strokeStyle = mapped[i + 1].color;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(mapped[i].x, mapped[i].y); ctx.lineTo(mapped[i + 1].x, mapped[i + 1].y); ctx.stroke();
    }
    ctx.font = 'bold 11px JetBrains Mono, monospace';
    mapped.forEach(p => {
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#060d1a'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#f1f5f9';
      ctx.fillText(p.label, p.x + 8, p.y + 4);
    });
  }

  function drawVerticalProfile(canvas, levels) {
    const valid = (levels || []).filter(l => l.temp != null).sort((a, b) => b.pressure - a.pressure);
    if (!canvas || valid.length < 2) return;
    const allT = valid.flatMap(l => [l.temp, l.dewPoint]).filter(v => v != null);
    const minT = Math.min(...allT) - 5;
    const maxT = Math.max(...allT) + 5;
    const span = Math.max(1, maxT - minT);

    const { ctx, w, h } = prepCanvas(canvas, 230);
    const padL = 56, padR = 16, padT = 18, padB = 28;
    const cw = w - padL - padR, ch = h - padT - padB;
    const xAt = t => padL + cw * ((t - minT) / span);
    const yAt = i => padT + ch * (1 - i / (valid.length - 1));

    ctx.clearRect(0, 0, w, h);
    ctx.font = '10px JetBrains Mono, monospace';
    valid.forEach((l, i) => {
      const y = yAt(i);
      ctx.strokeStyle = 'rgba(148,163,184,0.16)';
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`${l.pressure}hPa`, 4, y + 3);
    });
    if (minT < 0 && maxT > 0) {
      const x0 = xAt(0);
      ctx.strokeStyle = 'rgba(56,189,248,0.55)';
      ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.moveTo(x0, padT); ctx.lineTo(x0, padT + ch); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText('0°C', x0 - 10, h - 8);
    }

    // Temperature trace
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    valid.forEach((l, i) => {
      const x = xAt(l.temp), y = yAt(i);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Dewpoint trace
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    let ds = false;
    valid.forEach((l, i) => {
      if (l.dewPoint == null) return;
      const x = xAt(Math.max(minT, Math.min(maxT, l.dewPoint))), y = yAt(i);
      if (!ds) { ctx.moveTo(x, y); ds = true; } else ctx.lineTo(x, y);
    });
    ctx.stroke();

    valid.forEach((l, i) => {
      ctx.fillStyle = '#fb7185';
      ctx.beginPath(); ctx.arc(xAt(l.temp), yAt(i), 3.8, 0, Math.PI * 2); ctx.fill();
    });
  }

  return { drawConsensusEnvelope, drawPrecipBars, drawHodograph, drawVerticalProfile };
})();
