/* PakMet Web — PKT Timezone (UTC+5), WMO Codes & Meteorological Math */
window.PAKMET_UTILS = (function () {
  const pktFmtTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit', hour12: false
  });
  const pktFmtDateTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false
  });
  const utcFmtRun = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC', day: '2-digit', month: 'short', hour: '2-digit', hour12: false
  });

  function formatPktTime(ms) {
    if (!ms) return '--';
    return `${pktFmtTime.format(new Date(ms))} PKT`;
  }
  function formatPktDateTime(ms) {
    if (!ms) return '--';
    return `${pktFmtDateTime.format(new Date(ms))} PKT`;
  }
  function formatUtcRun(epochSec) {
    if (!epochSec) return 'Unknown';
    return `${utcFmtRun.format(new Date(epochSec * 1000))}Z`;
  }
  function formatIsoHour(iso) {
    return iso && iso.length >= 16 ? iso.slice(11, 16) : (iso || '--');
  }
  function formatDayName(isoDate) {
    try {
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
      if (isoDate === today) return 'Today';
      const d = new Date(`${isoDate}T12:00:00Z`);
      return new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(d);
    } catch { return isoDate; }
  }
  function formatShortDate(isoDate) {
    try {
      const d = new Date(`${isoDate}T12:00:00Z`);
      return new Intl.DateTimeFormat('en-US', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' }).format(d);
    } catch { return isoDate; }
  }
  function currentPktHourIso() {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false
    }).formatToParts(now);
    const get = (t) => parts.find(p => p.type === t)?.value || '00';
    const hh = get('hour') === '24' ? '00' : get('hour');
    return `${get('year')}-${get('month')}-${get('day')}T${hh}:00`;
  }
  function relativeAge(ms) {
    if (!ms) return '--';
    const mins = Math.max(0, Math.round((Date.now() - ms) / 60000));
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    if (mins < 1440) return `${Math.floor(mins / 60)}h ${mins % 60}m ago`;
    return `${Math.floor(mins / 1440)}d ago`;
  }

  function num(val, digits = 1, unit = '') {
    return (val === null || val === undefined || Number.isNaN(val)) ? 'N/A' : `${Number(val).toFixed(digits)}${unit}`;
  }

  function compass(deg) {
    if (deg === null || deg === undefined || Number.isNaN(deg)) return '--';
    const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    return dirs[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
  }

  function knotsToKmh(kt) { return kt == null ? null : kt * 1.852; }
  function kmhToKnots(kmh) { return kmh == null ? null : kmh / 1.852; }

  function computeRh(tempC, dewC) {
    if (tempC == null || dewC == null) return null;
    const a = 17.625, b = 243.04;
    return Math.min(100, Math.max(0, (Math.exp((a * dewC) / (b + dewC)) / Math.exp((a * tempC) / (b + tempC))) * 100));
  }
  function computeDewPoint(tempC, rh) {
    if (tempC == null || rh == null || rh <= 0) return null;
    const a = 17.625, b = 243.04;
    const r = Math.min(100, Math.max(1, rh));
    const g = Math.log(r / 100) + (a * tempC) / (b + tempC);
    return (b * g) / (a - g);
  }
  function computeLcl(tempC, dewC) {
    if (tempC == null || dewC == null) return null;
    return Math.max(0, 125 * (tempC - dewC));
  }
  function computeKIndex(t850, td850, t700, td700, t500) {
    if ([t850, td850, t700, td700, t500].some(v => v == null)) return null;
    return (t850 - t500) + td850 - (t700 - td700);
  }
  function computeTotalTotals(t850, td850, t500) {
    if ([t850, td850, t500].some(v => v == null)) return null;
    return (t850 - t500) + (td850 - t500);
  }
  function windToUv(speed, fromDeg) {
    const rad = fromDeg * Math.PI / 180;
    return { u: -speed * Math.sin(rad), v: -speed * Math.cos(rad) };
  }
  function computeBulkShear(sLow, dLow, sHigh, dHigh) {
    if ([sLow, dLow, sHigh, dHigh].some(v => v == null)) return null;
    const a = windToUv(sLow, dLow);
    const b = windToUv(sHigh, dHigh);
    return Math.hypot(b.u - a.u, b.v - a.v);
  }

  function describeWmo(code) {
    const map = {
      0: 'Clear Sky', 1: 'Mainly Clear', 2: 'Partly Cloudy', 3: 'Overcast',
      45: 'Fog', 48: 'Rime Fog', 51: 'Light Drizzle', 53: 'Moderate Drizzle', 55: 'Dense Drizzle',
      56: 'Freezing Drizzle', 57: 'Heavy Freezing Drizzle',
      61: 'Light Rain', 63: 'Moderate Rain', 65: 'Heavy Rain',
      66: 'Freezing Rain', 67: 'Heavy Freezing Rain',
      71: 'Light Snow', 73: 'Moderate Snow', 75: 'Heavy Snow', 77: 'Snow Grains',
      80: 'Light Showers', 81: 'Moderate Showers', 82: 'Violent Showers',
      85: 'Snow Showers', 86: 'Heavy Snow Showers',
      95: 'Thunderstorm', 96: 'Thunderstorm & Hail', 99: 'Severe Thunderstorm & Hail'
    };
    return map[code] || 'Mixed / N/A';
  }

  function wmoVisual(code, isDay = true, windKmh = 0) {
    if (code === null || code === undefined) return windKmh >= 35 ? 'windy' : 'partly_day';
    if (code === 0 || code === 1) return windKmh >= 42 ? 'windy' : (isDay ? 'clear_day' : 'clear_night');
    if (code === 2) return isDay ? 'partly_day' : 'partly_night';
    if (code === 3) return 'overcast';
    if (code === 45 || code === 48) return 'fog';
    if ([51, 53, 55, 56, 57, 61, 63, 80].includes(code)) return 'rain';
    if ([65, 66, 67, 81, 82].includes(code)) return 'heavy_rain';
    if ([71, 73, 75, 77, 85, 86].includes(code)) return 'snow';
    if ([95, 96, 99].includes(code)) return 'thunderstorm';
    return 'cloudy';
  }

  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  return {
    formatPktTime, formatPktDateTime, formatUtcRun, formatIsoHour, formatDayName, formatShortDate,
    currentPktHourIso, relativeAge, num, compass, knotsToKmh, kmhToKnots,
    computeRh, computeDewPoint, computeLcl, computeKIndex, computeTotalTotals,
    windToUv, computeBulkShear, describeWmo, wmoVisual, escapeHtml
  };
})();
