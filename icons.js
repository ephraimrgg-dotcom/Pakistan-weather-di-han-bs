/* PakMet Web — Premium Animated Vector Weather Icons */
window.PAKMET_ICONS = (function () {
  function sunSvg(cx, cy, r) {
    const rays = Array.from({ length: 8 }, (_, i) => {
      const a = (i * 45) * Math.PI / 180;
      const x1 = cx + Math.cos(a) * (r * 1.3), y1 = cy + Math.sin(a) * (r * 1.3);
      const x2 = cx + Math.cos(a) * (r * 1.7), y2 = cy + Math.sin(a) * (r * 1.7);
      return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#fbbf24" stroke-width="2.8" stroke-linecap="round"/>`;
    }).join('');
    return `
      <circle cx="${cx}" cy="${cy}" r="${r * 2}" fill="#fbbf24" opacity="0.18" class="wx-pulse"/>
      <g class="wx-spin" style="transform-origin:${cx}px ${cy}px">${rays}</g>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#sunGrad)"/>
    `;
  }

  function moonSvg(cx, cy, r) {
    return `
      <circle cx="${cx}" cy="${cy}" r="${r * 1.85}" fill="#7dd3fc" opacity="0.14" class="wx-pulse"/>
      <path d="M${cx + r * 0.6},${cy - r * 0.7} A${r},${r} 0 1 0 ${cx + r * 0.85},${cy + r * 0.55} A${r * 0.78},${r * 0.78} 0 1 1 ${cx + r * 0.6},${cy - r * 0.7} Z" fill="url(#moonGrad)"/>
    `;
  }

  function cloudSvg(yShift = 0, storm = false, bright = true) {
    const fill = storm ? 'url(#stormGrad)' : (bright ? 'url(#cloudBright)' : 'url(#cloudMid)');
    return `<path d="M18 ${44 + yShift}h29a10 10 0 0 0 1.4-19.9A13.5 13.5 0 0 0 22.8 20a10.5 10.5 0 0 0-4.8 24z" fill="${fill}"/>`;
  }

  function defs() {
    return `
      <defs>
        <linearGradient id="sunGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fde68a"/><stop offset="100%" stop-color="#f59e0b"/></linearGradient>
        <linearGradient id="moonGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e0f2fe"/><stop offset="100%" stop-color="#38bdf8"/></linearGradient>
        <linearGradient id="cloudBright" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f1f5f9"/><stop offset="100%" stop-color="#94a3b8"/></linearGradient>
        <linearGradient id="cloudMid" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#cbd5e1"/><stop offset="100%" stop-color="#64748b"/></linearGradient>
        <linearGradient id="stormGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#64748b"/><stop offset="100%" stop-color="#1e293b"/></linearGradient>
      </defs>
    `;
  }

  function render(type, label = 'Weather condition') {
    let body = '';
    switch (type) {
      case 'clear_day': body = sunSvg(32, 32, 12); break;
      case 'clear_night': body = moonSvg(32, 32, 14); break;
      case 'partly_day': body = `${sunSvg(41, 22, 9)}${cloudSvg(4, false, true)}`; break;
      case 'partly_night': body = `${moonSvg(42, 22, 9)}${cloudSvg(4, false, false)}`; break;
      case 'cloudy': body = `<g opacity="0.65" transform="translate(6,-8) scale(0.84)">${cloudSvg(0, false, false)}</g>${cloudSvg(6, false, true)}`; break;
      case 'overcast': body = `<g opacity="0.85" transform="translate(5,-6) scale(0.9)">${cloudSvg(0, false, false)}</g>${cloudSvg(6, true, false)}`; break;
      case 'rain':
        body = `${cloudSvg(-2, false, false)}
          <g stroke="#7dd3fc" stroke-width="2.6" stroke-linecap="round" class="wx-drop">
            <line x1="22" y1="46" x2="19" y2="54"/><line x1="33" y1="46" x2="30" y2="54"/><line x1="44" y1="46" x2="41" y2="54"/>
          </g>`;
        break;
      case 'heavy_rain':
        body = `${cloudSvg(-3, true, false)}
          <g stroke="#38bdf8" stroke-width="3" stroke-linecap="round" class="wx-drop">
            <line x1="19" y1="45" x2="15" y2="56"/><line x1="27" y1="45" x2="23" y2="56"/><line x1="35" y1="45" x2="31" y2="56"/><line x1="43" y1="45" x2="39" y2="56"/>
          </g>`;
        break;
      case 'thunderstorm':
        body = `${cloudSvg(-4, true, false)}
          <polygon points="34,39 25,51 31,51 27,60 40,46 33,46" fill="#fbbf24" class="wx-flash"/>
          <g stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round" class="wx-drop">
            <line x1="19" y1="45" x2="16" y2="53"/><line x1="45" y1="45" x2="42" y2="53"/>
          </g>`;
        break;
      case 'snow':
        body = `${cloudSvg(-2, false, true)}
          <g fill="#e0f2fe" class="wx-drop">
            <circle cx="21" cy="49" r="2.5"/><circle cx="31" cy="52" r="2.5"/><circle cx="41" cy="49" r="2.5"/>
          </g>`;
        break;
      case 'fog':
        body = `<g stroke="#94a3b8" stroke-width="3.6" stroke-linecap="round" class="wx-pulse">
          <line x1="12" y1="24" x2="52" y2="24"/><line x1="8" y1="34" x2="56" y2="34"/><line x1="14" y1="44" x2="50" y2="44"/>
        </g>`;
        break;
      case 'windy':
        body = `<g fill="none" stroke="#7dd3fc" stroke-width="3.2" stroke-linecap="round" class="wx-pulse">
          <path d="M10 24h28a5 5 0 1 0-5-5"/><path d="M8 34h36a5 5 0 1 1-5 5"/><path d="M14 44h22"/>
        </g>`;
        break;
      default:
        body = `${sunSvg(40, 22, 9)}${cloudSvg(4, false, true)}`;
    }
    return `<svg viewBox="0 0 64 64" width="100%" height="100%" role="img" aria-label="${label}">${defs()}${body}</svg>`;
  }

  return { render };
})();
