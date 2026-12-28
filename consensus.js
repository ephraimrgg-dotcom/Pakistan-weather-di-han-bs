/* PakMet Web — Null-Safe 9-Model NWP Consensus Engine */
window.PAKMET_CONSENSUS = (function () {
  const RAIN_THRESHOLD_MM = 0.2;

  function compute(specs, results) {
    const byId = new Map(results.map(r => [r.modelId, r]));
    const weights = new Map(specs.map(s => [s.id, s.weight]));
    const ordered = specs.map(s => byId.get(s.id)).filter(Boolean);
    const available = ordered.filter(m => m.status === 'AVAILABLE');
    const missingNames = specs.filter(s => byId.get(s.id)?.status !== 'AVAILABLE').map(s => s.name);

    const avg = (arr) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
    const vals = (fn) => available.map(fn).filter(v => v !== null && v !== undefined && !Number.isNaN(v));

    const temps = vals(m => m.currentTempC);
    const avgTemp = avg(temps);
    const minTemp = temps.length ? Math.min(...temps) : null;
    const maxTemp = temps.length ? Math.max(...temps) : null;
    const stdDev = (temps.length >= 2 && avgTemp !== null)
      ? Math.sqrt(temps.reduce((sum, t) => sum + (t - avgTemp) ** 2, 0) / temps.length)
      : null;

    const precipPairs = available
      .filter(m => m.next24hPrecipMm !== null && m.next24hPrecipMm !== undefined)
      .map(m => ({ id: m.modelId, name: m.displayName, val: m.next24hPrecipMm, w: weights.get(m.modelId) || 1 }));

    const meanPrecip = avg(precipPairs.map(p => p.val));
    const totalW = precipPairs.reduce((s, p) => s + p.w, 0);
    const weightedPrecip = (precipPairs.length && totalW > 0)
      ? precipPairs.reduce((s, p) => s + p.val * p.w, 0) / totalW
      : null;
    const rainSupport = precipPairs.filter(p => p.val >= RAIN_THRESHOLD_MM).length;
    const precipStd = precipPairs.length >= 3
      ? Math.sqrt(precipPairs.reduce((s, p) => s + (p.val - (meanPrecip || 0)) ** 2, 0) / precipPairs.length)
      : 0;

    const outliers = new Set();
    const enrichedModels = ordered.map(m => {
      const delta = (m.status === 'AVAILABLE' && m.currentTempC !== null && avgTemp !== null)
        ? m.currentTempC - avgTemp : null;
      const isTempOutlier = (temps.length >= 4 && delta !== null && stdDev !== null)
        && Math.abs(delta) >= 2.5 && Math.abs(delta) >= 1.65 * stdDev;
      const isPrecipOutlier = (precipPairs.length >= 4 && m.next24hPrecipMm !== null)
        && Math.abs(m.next24hPrecipMm - (meanPrecip || 0)) >= 5.0
        && Math.abs(m.next24hPrecipMm - (meanPrecip || 0)) >= 1.8 * Math.max(1.5, precipStd);

      if (isTempOutlier || isPrecipOutlier) outliers.add(m.displayName);
      return { ...m, tempDelta: delta, isOutlierTemp: isTempOutlier, isOutlierPrecip: isPrecipOutlier };
    });

    let agreementScore = null;
    if (temps.length >= 2 && stdDev !== null) {
      const tempScore = Math.min(100, Math.max(20, 100 - stdDev * 16));
      const precipScore = precipPairs.length >= 2
        ? (Math.max(rainSupport, precipPairs.length - rainSupport) / precipPairs.length) * 100
        : tempScore;
      agreementScore = Math.round(tempScore * 0.65 + precipScore * 0.35);
    }

    const agreementLabel = agreementScore === null
      ? (available.length === 0 ? 'No Models' : 'Single Model')
      : agreementScore >= 85 ? 'High Agreement'
      : agreementScore >= 65 ? 'Moderate Agreement'
      : agreementScore >= 45 ? 'Split Consensus' : 'Low Agreement';

    // Build hourly consensus series (up to 48h)
    const buckets = new Map();
    for (const m of available) {
      for (const h of m.hourly || []) {
        if (!buckets.has(h.time)) buckets.set(h.time, []);
        buckets.get(h.time).push(h);
      }
    }
    const hourlyConsensus = Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(0, 48)
      .map(([time, list]) => {
        const ts = list.map(x => x.temp).filter(v => v != null);
        const ps = list.map(x => x.precip).filter(v => v != null);
        return {
          time,
          meanTemp: avg(ts),
          minTemp: ts.length ? Math.min(...ts) : null,
          maxTemp: ts.length ? Math.max(...ts) : null,
          meanPrecip: avg(ps),
          count: list.length
        };
      });

    return {
      totalExpected: specs.length,
      availableCount: available.length,
      missingNames,
      avgTempC: avgTemp,
      minTempC: minTemp,
      maxTempC: maxTemp,
      tempSpreadStdDev: stdDev,
      avgDewPointC: avg(vals(m => m.currentDewPointC)),
      avgHumidity: avg(vals(m => m.currentHumidity)),
      avgWindKmh: avg(vals(m => m.currentWindKmh)),
      avgPressureHpa: avg(vals(m => m.currentPressureHpa)),
      avgCloudCover: avg(vals(m => m.currentCloudCover)),
      meanPrecip24hMm: meanPrecip,
      weightedPrecip24hMm: weightedPrecip,
      rainSupport,
      precipModelCount: precipPairs.length,
      agreementScore,
      agreementLabel,
      outlierNames: Array.from(outliers).sort(),
      hourlyConsensus,
      models: enrichedModels
    };
  }

  return { compute };
})();
