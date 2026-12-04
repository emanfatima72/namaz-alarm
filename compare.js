/* compare.js — On-device JayeNamaz photo comparison.
 * Pure math helpers (no DOM), so they can be unit-tested in Node.
 * In the browser it attaches to window.NamazCompare; in Node it uses module.exports.
 *
 * Method: RGB colour histogram (4x4x4 = 64 bins) correlation
 *         + brightness / texture (luminance mean & std-dev) similarity.
 * A photo is accepted when the combined score >= MATCH_THRESHOLD.
 */
(function (global) {
  'use strict';

  // === THE threshold — one named constant, tune here only ===
  var MATCH_THRESHOLD = 0.55;

  var BINS_PER_CHANNEL = 4; // 4*4*4 = 64 bins

  // pixels: flat array-like of RGBA values (e.g. Uint8ClampedArray from canvas ImageData)
  function histogramFromPixels(pixels) {
    var bins = new Array(BINS_PER_CHANNEL * BINS_PER_CHANNEL * BINS_PER_CHANNEL).fill(0);
    var count = 0;
    for (var i = 0; i + 3 < pixels.length; i += 4) {
      var r = Math.min(BINS_PER_CHANNEL - 1, Math.floor(pixels[i] / 64));
      var g = Math.min(BINS_PER_CHANNEL - 1, Math.floor(pixels[i + 1] / 64));
      var b = Math.min(BINS_PER_CHANNEL - 1, Math.floor(pixels[i + 2] / 64));
      bins[(r * BINS_PER_CHANNEL + g) * BINS_PER_CHANNEL + b] += 1;
      count += 1;
    }
    if (count > 0) {
      for (var j = 0; j < bins.length; j++) bins[j] /= count; // normalise
    }
    return bins;
  }

  // Luminance mean (brightness) and std-dev (a simple texture/contrast proxy)
  function statsFromPixels(pixels) {
    var n = 0, sum = 0;
    var lums = [];
    for (var i = 0; i < pixels.length; i += 4) {
      var lum = 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
      lums.push(lum);
      sum += lum;
      n += 1;
    }
    if (n === 0) return { mean: 0, std: 0 };
    var mean = sum / n;
    var sq = 0;
    for (var k = 0; k < lums.length; k++) sq += (lums[k] - mean) * (lums[k] - mean);
    return { mean: mean, std: Math.sqrt(sq / n) };
  }

  // Histogram similarity via the Bhattacharyya coefficient: sum of sqrt(p_i * q_i).
  // In [0,1]: 1 = identical distributions, 0 = no overlapping colour bins.
  // (Pearson correlation was rejected: it rewards bins that are empty in BOTH
  // histograms, which let a plain wall score above threshold in testing.)
  function histogramCorrelation(a, b) {
    var n = Math.min(a.length, b.length);
    if (n === 0) return 0;
    var bc = 0;
    for (var i = 0; i < n; i++) bc += Math.sqrt(a[i] * b[i]);
    return Math.min(1, bc);
  }

  // Similarity of two {mean, std} stat blocks, in [0,1]
  function statsSimilarity(a, b) {
    var meanSim = 1 - Math.min(1, Math.abs(a.mean - b.mean) / 255);
    var stdSim = 1 - Math.min(1, Math.abs(a.std - b.std) / 128);
    return (meanSim + stdSim) / 2;
  }

  // Build a comparable descriptor from raw pixels
  function describe(pixels) {
    return { hist: histogramFromPixels(pixels), stats: statsFromPixels(pixels) };
  }

  // Combined comparison: 70% colour histogram, 30% brightness/texture
  function compareDescriptors(ref, candidate) {
    var histScore = histogramCorrelation(ref.hist, candidate.hist);
    var statScore = statsSimilarity(ref.stats, candidate.stats);
    var score = 0.7 * histScore + 0.3 * statScore;
    return { score: score, histScore: histScore, statScore: statScore, match: score >= MATCH_THRESHOLD };
  }

  var api = {
    MATCH_THRESHOLD: MATCH_THRESHOLD,
    BINS_PER_CHANNEL: BINS_PER_CHANNEL,
    histogramFromPixels: histogramFromPixels,
    statsFromPixels: statsFromPixels,
    histogramCorrelation: histogramCorrelation,
    statsSimilarity: statsSimilarity,
    describe: describe,
    compareDescriptors: compareDescriptors
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.NamazCompare = api;
})(typeof window !== 'undefined' ? window : globalThis);
