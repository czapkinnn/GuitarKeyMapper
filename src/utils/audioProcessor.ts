/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Note names in chromatic scale
export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

// Guitar standard tuning reference strings
export const GUITAR_STRINGS = [
  { number: 1, baseNote: "E4", baseFreq: 329.63, label: "1st String (High E)" },
  { number: 2, baseNote: "B3", baseFreq: 246.94, label: "2nd String (B)" },
  { number: 3, baseNote: "G3", baseFreq: 196.00, label: "3rd String (G)" },
  { number: 4, baseNote: "D3", baseFreq: 146.83, label: "4th String (D)" },
  { number: 5, baseNote: "A2", baseFreq: 110.00, label: "5th String (A)" },
  { number: 6, baseNote: "E2", baseFreq: 82.41, label: "6th String (Low E)" }
];

/**
 * Calculates MIDI note number from a frequency.
 */
export function frequencyToMidi(frequency: number, referenceA4 = 440): number {
  return Math.round(12 * Math.log2(frequency / referenceA4)) + 69;
}

/**
 * Calculates exact frequency of a MIDI note number.
 */
export function midiToFrequency(midiNote: number, referenceA4 = 440): number {
  return referenceA4 * Math.pow(2, (midiNote - 69) / 12);
}

/**
 * Returns note name and octave from MIDI note code (e.g. 40 -> "E2")
 */
export function midiToNoteString(midiNote: number): string {
  const noteName = NOTE_NAMES[midiNote % 12];
  const octave = Math.floor(midiNote / 12) - 1;
  return `${noteName}${octave}`;
}

/**
 * Calculates cents deviation between measured frequency and target note frequency.
 */
export function getCentsDeviation(frequency: number, targetFrequency: number): number {
  if (frequency <= 0 || targetFrequency <= 0) return 0;
  return 1200 * Math.log2(frequency / targetFrequency);
}

/**
 * Pre-filters audio buffer to improve autocorrelation accuracy.
 * Center clipping helps remove weak ambient noise and emphasizes primary peaks.
 */
function applyCenterClipping(buffer: Float32Array, clippingThreshold: number): Float32Array {
  const result = new Float32Array(buffer.length);
  for (let i = 0; i < buffer.length; i++) {
    const val = buffer[i];
    if (Math.abs(val) > clippingThreshold) {
      result[i] = val > 0 ? val - clippingThreshold : val + clippingThreshold;
    } else {
      result[i] = 0;
    }
  }
  return result;
}

/**
 * Low-latency Autocorrelation Pitch Detection algorithm with sub-sample interpolation
 * Optimized for guitar frequency range (approx. 70 Hz to 1200 Hz).
 */
export function detectPitchAutocorrelation(
  buffer: Float32Array,
  sampleRate: number,
  noiseGate: number = 0.015
): { frequency: number; confidence: number; rms: number } {
  const bufferSize = buffer.length;
  
  // Calculate root-mean-square (RMS) amplitude
  let sumSquare = 0;
  for (let i = 0; i < bufferSize; i++) {
    sumSquare += buffer[i] * buffer[i];
  }
  const rms = Math.sqrt(sumSquare / bufferSize);

  // If signal is too quiet, do not attempt to detect pitch
  if (rms < noiseGate) {
    return { frequency: 0, confidence: 0, rms };
  }

  // Apply a subtle dynamic center-clipping filter (usually 1/3 of peak value)
  let maxVal = 0;
  for (let i = 0; i < bufferSize; i++) {
    const absVal = Math.abs(buffer[i]);
    if (absVal > maxVal) maxVal = absVal;
  }
  const clippingThreshold = maxVal * 0.33;
  const clippedBuffer = applyCenterClipping(buffer, clippingThreshold);

  // Define search range for guitar periods
  // Min frequency = 70 Hz -> max lag = sampleRate / 70
  // Max frequency = 1200 Hz -> min lag = sampleRate / 1200
  const maxPeriod = Math.min(bufferSize, Math.floor(sampleRate / 70));
  const minPeriod = Math.floor(sampleRate / 1200);

  const r = new Float32Array(maxPeriod);
  
  // Compute Autocorrelation coefficients
  for (let lag = minPeriod; lag < maxPeriod; lag++) {
    let sum = 0;
    // Walk over the usable part of the buffer
    const limit = bufferSize - lag;
    for (let i = 0; i < limit; i++) {
      sum += clippedBuffer[i] * clippedBuffer[i + lag];
    }
    r[lag] = sum;
  }

  // Find valley (the point where autocorrelation dips first before rising to a peak)
  // This is vital to bypass the zero-lag correlation and find the fundamental peak.
  let valleyIndex = minPeriod;
  for (let i = minPeriod; i < maxPeriod - 1; i++) {
    if (r[i] < r[i + 1]) {
      valleyIndex = i;
      break;
    }
  }

  // Find the primary peak starting after the first valley
  let maxCorrelation = -1;
  let peakIndex = -1;
  
  for (let i = valleyIndex; i < maxPeriod; i++) {
    if (r[i] > maxCorrelation) {
      maxCorrelation = r[i];
      peakIndex = i;
    }
  }

  // If no clear peak was found, return 0
  if (peakIndex === -1 || maxCorrelation <= 0) {
    return { frequency: 0, confidence: 0, rms };
  }

  // Estimate peak confidence
  const zeroLagSum = r[0] || 1; // Safeguard
  const confidence = maxCorrelation / zeroLagSum;
  
  // Let's refine the peak location using parabolic interpolation
  // for sub-sample frequencies
  let refinedLag = peakIndex;
  if (peakIndex > 0 && peakIndex < maxPeriod - 1) {
    const alpha = r[peakIndex - 1];
    const beta = r[peakIndex];
    const gamma = r[peakIndex + 1];
    
    const denominator = alpha - 2 * beta + gamma;
    if (Math.abs(denominator) > 1e-5) {
      refinedLag = peakIndex + 0.5 * (alpha - gamma) / denominator;
    }
  }

  const frequency = sampleRate / refinedLag;

  // Final sanity checks on frequency range
  if (frequency < 70 || frequency > 1200) {
    return { frequency: 0, confidence: 0, rms };
  }

  return { frequency, confidence, rms };
}

/**
 * Finds which guitar string is closest to the given frequency.
 */
export function getClosestGuitarString(frequency: number) {
  let closestString = GUITAR_STRINGS[0];
  let minDiff = Math.abs(frequency - closestString.baseFreq);

  for (let i = 1; i < GUITAR_STRINGS.length; i++) {
    const diff = Math.abs(frequency - GUITAR_STRINGS[i].baseFreq);
    if (diff < minDiff) {
      minDiff = diff;
      closestString = GUITAR_STRINGS[i];
    }
  }

  return closestString;
}

/**
 * Formats key labels for display in a polished layout.
 */
export function displayKeyLabel(key: string): string {
  if (!key) return '';
  if (key.includes('+')) {
    return key.split('+').map(part => {
      const p = part.trim();
      if (p === 'space') return 'Spacebar';
      if (p === 'arrowup') return '↑ Up';
      if (p === 'arrowdown') return '↓ Down';
      if (p === 'arrowleft') return '← Left';
      if (p === 'arrowright') return '→ Right';
      if (p.length === 1) return p.toUpperCase();
      return p.charAt(0).toUpperCase() + p.slice(1);
    }).join(' + ');
  }

  if (key === ' ' || key === 'space') return 'Spacebar';
  if (key === 'ArrowUp' || key === 'arrowup') return '↑ Up Arrow';
  if (key === 'ArrowDown' || key === 'arrowdown') return '↓ Down Arrow';
  if (key === 'ArrowLeft' || key === 'arrowleft') return '← Left Arrow';
  if (key === 'ArrowRight' || key === 'arrowright') return '→ Right Arrow';
  if (key === 'mouse_up') return '🖱️ Mysz: W Górę';
  if (key === 'mouse_down') return '🖱️ Mysz: W Dół';
  if (key === 'mouse_left') return '🖱️ Mysz: W Lewo';
  if (key === 'mouse_right') return '🖱️ Mysz: W Prawo';
  if (key === 'mouse_click_left') return '🖱️ Klik: Lewy Przycisk';
  if (key === 'mouse_click_right') return '🖱️ Klik: Prawy Przycisk';
  if (key === 'mouse_click_middle') return '🖱️ Klik: Środkowy Przycisk';
  if (key === 'mouse_scroll_up') return '🖱️ Scroll: W Górę';
  if (key === 'mouse_scroll_down') return '🖱️ Scroll: W Dół';
  if (key.length === 1) return key.toUpperCase();
  return key.charAt(0).toUpperCase() + key.slice(1);
}

/**
 * Polyphonic note detector using FFT peak extraction with parabolic refinement.
 * Finds up to N concurrent guitar notes (e.g. for chords or multi-stop keys).
 */
export function detectMultiplePitchesFFT(
  freqData: Float32Array,
  sampleRate: number,
  refA4: number = 440,
  noiseGateDb: number = -65,
  maxNotes: number = 3
): string[] {
  const fftSize = freqData.length * 2;
  const binWidth = sampleRate / fftSize;
  
  // Find highest Db in spectrum to dynamically set threshold relative to the loudest peak
  let maxDb = -Infinity;
  for (let i = 0; i < freqData.length; i++) {
    if (freqData[i] > maxDb) {
      maxDb = freqData[i];
    }
  }

  // Quiet room safety guard
  if (maxDb < noiseGateDb) {
    return [];
  }

  const candidates: { frequency: number; db: number; midi: number }[] = [];

  // Focus on playable guitar frequency range: 70 Hz to 1200 Hz
  const minBin = Math.max(1, Math.floor(70 / binWidth));
  const maxBin = Math.min(freqData.length - 2, Math.floor(1200 / binWidth));

  // Find local maxima
  for (let i = minBin; i <= maxBin; i++) {
    const val = freqData[i];
    if (val > freqData[i - 1] && val > freqData[i + 1]) {
      // Peak must be within 16dB of the absolute maximum and above the base noise gate
      if (val > maxDb - 16 && val > noiseGateDb) {
        // High-precision parabolic peak interpolation
        const alpha = freqData[i - 1];
        const beta = freqData[i];
        const gamma = freqData[i + 1];
        
        let p = 0;
        const denom = alpha - 2 * beta + gamma;
        if (Math.abs(denom) > 1e-4) {
          p = 0.5 * (alpha - gamma) / denom;
        }
        
        const refinedBin = i + p;
        const frequency = refinedBin * binWidth;
        
        if (frequency >= 70 && frequency <= 1200) {
          const midi = Math.round(12 * Math.log2(frequency / refA4)) + 69;
          candidates.push({ frequency, db: val, midi });
        }
      }
    }
  }

  // Sort candidates by loudness descending
  candidates.sort((a, b) => b.db - a.db);

  const selectedNotes: string[] = [];
  const selectedMidiSet = new Set<number>();

  for (const cand of candidates) {
    // Avoid double mapping adjacent sub-samples (must be at least 2 semitones apart to avoid mistaking harmonics or string warbles)
    let isTooClose = false;
    for (const chosenMidi of selectedMidiSet) {
      if (Math.abs(cand.midi - chosenMidi) <= 1) {
        isTooClose = true;
        break;
      }
    }
    
    if (!isTooClose) {
      selectedMidiSet.add(cand.midi);
      const noteName = NOTE_NAMES[cand.midi % 12];
      const octave = Math.floor(cand.midi / 12) - 1;
      selectedNotes.push(`${noteName}${octave}`);
      
      if (selectedNotes.length >= maxNotes) {
        break;
      }
    }
  }

  return selectedNotes;
}
