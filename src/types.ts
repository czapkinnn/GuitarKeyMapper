/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface NoteMapping {
  id: string;
  name: string; // Friendly name for this trigger
  type: 'single' | 'range' | 'string'; // Specific note, custom range, or approximation of guitar strings
  
  // For 'single'
  targetNote?: string; // e.g. "E2" or "A2"
  
  // For 'range'
  minFreq?: number; // Hz
  maxFreq?: number; // Hz
  
  // For 'string' (e.g. E2, A2, D3, G3, B3, E4 base)
  guitarString?: number; // 1 to 6 (1 = High E, 6 = Low E)

  // Target Key to trigger
  keyboardKey: string; // e.g. "ArrowUp", "z", "Space"
  keyLabel: string; // Display friendly label e.g., "Spacebar", "↑"
  
  // Custom trigger control (continuous hold vs momentary single click pulse)
  triggerMode?: 'hold' | 'tap';

  // Sensitivity / speed for mouse movement simulation
  mouseSpeed?: number;

  // State
  isActive: boolean;
}

export interface TunerState {
  noteName: string;
  centsOff: number;
  frequency: number;
  targetFrequency: number;
  volume: number; // RMS amplitude
  isTuned: boolean;
}

export interface GuitarStringConfig {
  number: number;
  baseNote: string;
  baseFreq: number;
  label: string;
}

export interface AppSettings {
  noiseGate: number;     // RMS minimum threshold to detect anything (0.001 - 0.1)
  onsetThreshold: number; // Minimum delta in gain to trigger note onset (dB or ratio)
  minSustainMs: number; // Minimum time in ms to hold a key pressed
  tuningFrequency: number; // Standard A4 (default 440Hz)
  localBridgeUrl: string; // WebSocket url, e.g. "ws://localhost:8765"
  bufferSize: 1024 | 2048 | 4096; // Buffer size for pitch detection latency
  polyphonicMode?: boolean; // Enable multiple simultaneous note-key triggers (chords/polyphony)
  inputGain?: number;       // Input digital amplification multiplier (1 to 10, default 1)
  monitorEnabled?: boolean; // Play back input audio through speakers/headphones (loopback)
  monitorVolume?: number;   // Monitoring loopback playback volume (0 to 1, default 0.5)
  mainInputDeviceId?: string;   // Hardware device ID for main note/pitch detection
  secondInputEnabled?: boolean;  // Enable second independent audio device triggers
  secondInputDeviceId?: string;  // Hardware device ID for second sound channel
  secondInputThreshold?: number; // RMS threshold level for second audio triggering (e.g. 0.05)
  secondInputKey?: string;       // Key to trigger on second audio threshold
  secondInputKeyLabel?: string;  // Friendly label of key triggered
  secondInputTriggerMode?: 'hold' | 'tap'; // Tap or hold behavior
  secondInputMouseSpeed?: number; // Mouse movement sensitivity or scroll steps for second input
  transientFilterFrames?: number; // Minimum consecutive frames a note must be heard to trigger (default: 3)
}

export interface UserProfile {
  id: string;
  name: string;
  createdAt: number;
  mappings: NoteMapping[];
  settings: AppSettings;
}

