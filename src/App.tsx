/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Music, 
  Settings, 
  HelpCircle, 
  Wifi, 
  WifiOff, 
  Mic, 
  MicOff, 
  FileText, 
  Sliders, 
  Maximize2,
  Minimize2,
  RotateCcw,
  Zap,
  AlertTriangle,
  XCircle,
  X
} from 'lucide-react';
import PitchVisualizer from './components/PitchVisualizer';
import KeyMapperConfig from './components/KeyMapperConfig';
import LocalBridgeGuide from './components/LocalBridgeGuide';
import ProfileManager from './components/ProfileManager';
import { NoteMapping, AppSettings, TunerState } from './types';
import { 
  detectPitchAutocorrelation, 
  detectMultiplePitchesFFT,
  frequencyToMidi, 
  midiToFrequency, 
  midiToNoteString, 
  getCentsDeviation,
  displayKeyLabel
} from './utils/audioProcessor';

// Default presets for fast loading
const SIX_STRINGS_PRESETS: NoteMapping[] = [
  { id: '1', name: 'Struna 6 (Low E)', type: 'single', targetNote: 'E2', keyboardKey: 'ArrowLeft', keyLabel: '← Left Arrow', isActive: false },
  { id: '2', name: 'Struna 5 (A)', type: 'single', targetNote: 'A2', keyboardKey: 'ArrowDown', keyLabel: '↓ Down Arrow', isActive: false },
  { id: '3', name: 'Struna 4 (D)', type: 'single', targetNote: 'D3', keyboardKey: 'ArrowRight', keyLabel: '→ Right Arrow', isActive: false },
  { id: '4', name: 'Struna 3 (G)', type: 'single', targetNote: 'ArrowUp', keyboardKey: 'ArrowUp', keyLabel: '↑ Up Arrow', isActive: false },
  { id: '5', name: 'Struna 2 (B)', type: 'single', targetNote: 'B3', keyboardKey: 'z', keyLabel: 'Z', isActive: false },
  { id: '6', name: 'Struna 1 (High E)', type: 'single', targetNote: 'E4', keyboardKey: 'x', keyLabel: 'X', isActive: false }
];

const ARROW_KEYS_PRESETS: NoteMapping[] = [
  { id: '1', name: 'Niski dźwięk (E2)', type: 'single', targetNote: 'E2', keyboardKey: 'ArrowLeft', keyLabel: '← Left Arrow', isActive: false },
  { id: '2', name: 'Średni-niski (G2)', type: 'single', targetNote: 'G2', keyboardKey: 'ArrowDown', keyLabel: '↓ Down Arrow', isActive: false },
  { id: '3', name: 'Średnio-wysoki (A2)', type: 'single', targetNote: 'A2', keyboardKey: 'ArrowUp', keyLabel: '↑ Up Arrow', isActive: false },
  { id: '4', name: 'Wysoki dźwięk (C3)', type: 'single', targetNote: 'C3', keyboardKey: 'ArrowRight', keyLabel: '→ Right Arrow', isActive: false }
];

export default function App() {
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [activeNote, setActiveNote] = useState<string>('');
  const [activeFrequency, setActiveFrequency] = useState<number>(0);
  const [centsOff, setCentsOff] = useState<number>(0);
  const [runningRms, setRunningRms] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [lastPlayedNote, setLastPlayedNote] = useState<string>('');
  
  // Second audio device states and available hardware inputs
  const [secondInputRms, setSecondInputRms] = useState<number>(0);
  const [secondInputRunningActive, setSecondInputRunningActive] = useState<boolean>(false);
  const [availableDevices, setAvailableDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioError, setAudioError] = useState<string | null>(null);
  
  // Custom states that persist in LocalStorage
  const [mappings, setMappings] = useState<NoteMapping[]>(() => {
    const saved = localStorage.getItem('guitar_key_mappings');
    return saved ? JSON.parse(saved) : SIX_STRINGS_PRESETS;
  });

  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = localStorage.getItem('guitar_key_settings');
    const baseDefaults = {
      noiseGate: 0.015,
      onsetThreshold: 0.02,
      minSustainMs: 90, // solid debounce for gamers
      tuningFrequency: 440,
      localBridgeUrl: 'ws://127.0.0.1:8765',
      bufferSize: 2048,
      polyphonicMode: false,
      inputGain: 1.0,
      monitorEnabled: false,
      monitorVolume: 0.5,
      mainInputDeviceId: '',
      secondInputEnabled: false,
      secondInputDeviceId: '',
      secondInputThreshold: 0.05,
      secondInputKey: 'space',
      secondInputKeyLabel: 'Spacebar',
      secondInputTriggerMode: 'hold' as const,
      secondInputMouseSpeed: 15,
      transientFilterFrames: 3
    };
    if (saved) {
      try {
        return { ...baseDefaults, ...JSON.parse(saved) };
      } catch (e) {
        return baseDefaults;
      }
    }
    return baseDefaults;
  });

  // Save changes to localStorage
  useEffect(() => {
    localStorage.setItem('guitar_key_mappings', JSON.stringify(mappings));
  }, [mappings]);

  useEffect(() => {
    localStorage.setItem('guitar_key_settings', JSON.stringify(settings));
  }, [settings]);

  // Synchronize audio gain & monitor nodes when settings change in real-time
  useEffect(() => {
    if (inputGainNodeRef.current) {
      const gainVal = settings.inputGain !== undefined ? settings.inputGain : 1.0;
      inputGainNodeRef.current.gain.setTargetAtTime(gainVal, audioContextRef.current?.currentTime || 0, 0.01);
    }
  }, [settings.inputGain]);

  useEffect(() => {
    if (monitorGainNodeRef.current) {
      const volVal = settings.monitorEnabled 
        ? (settings.monitorVolume !== undefined ? settings.monitorVolume : 0.5) 
        : 0.0;
      monitorGainNodeRef.current.gain.setTargetAtTime(volVal, audioContextRef.current?.currentTime || 0, 0.01);
    }
  }, [settings.monitorEnabled, settings.monitorVolume]);

  // Audio refs for Web Audio API
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const inputGainNodeRef = useRef<GainNode | null>(null);
  const monitorGainNodeRef = useRef<GainNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const audioBufferRef = useRef<Float32Array>(new Float32Array(settings.bufferSize));
  const freqBufferRef = useRef<Float32Array | null>(null);

  // Audio refs for Second separate Input device (microphone / sound-triggered actions)
  const secondStreamRef = useRef<MediaStream | null>(null);
  const secondAnalyserRef = useRef<AnalyserNode | null>(null);
  const secondInputGainNodeRef = useRef<GainNode | null>(null);
  const secondAudioBufferRef = useRef<Float32Array | null>(null);
  const lastSecondInputActiveRef = useRef<boolean>(false);
  const secondInputTimeRef = useRef<number>(0);
  const secondInputLastDetectedTimeRef = useRef<number>(0);
  const secondInputHasTappedRef = useRef<boolean>(false);

  // Auto-discover sound cards and microphone devices
  useEffect(() => {
    let active = true;
    const getDevices = async () => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        if (active) {
          const audioInputs = devices.filter(d => d.kind === 'audioinput');
          setAvailableDevices(audioInputs);
        }
      } catch (err) {
        console.warn('Błąd odczytu urządzeń audio:', err);
      }
    };
    getDevices();
    
    // Refresh list if devices change or when input starts
    navigator.mediaDevices.addEventListener('devicechange', getDevices);
    return () => {
      active = false;
      navigator.mediaDevices.removeEventListener('devicechange', getDevices);
    };
  }, [audioEnabled]);
  
  // Keyboard triggering references
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const wsRef = useRef<WebSocket | null>(null);
  const activeKeysPressedRef = useRef<Record<string, number>>({}); // Keyname -> timestamp pressed
  const activeMappingsRef = useRef<Record<string, { pressStartTime: number; lastDetectedTime: number; hasTapped: boolean }>>({});
  const lastDetectedNoteRef = useRef<{ note: string; time: number }>({ note: '', time: 0 });
  const noteDetectionsHistoryRef = useRef<Record<string, number>>({});

  // 1. WebSocket bridge connector (runs on connection retries)
  useEffect(() => {
    let wsTimer: number;
    let ws: WebSocket | null = null;
    
    const connectWs = () => {
      try {
        ws = new WebSocket(settings.localBridgeUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          setWsConnected(true);
          console.log('[BRIDGE] Połączono z lokalnym bridge Python!');
        };

        ws.onclose = () => {
          setWsConnected(false);
          // Auto-retry every 3 seconds if not explicitly closed
          wsTimer = window.setTimeout(connectWs, 3500);
        };

        ws.onerror = () => {
          setWsConnected(false);
        };
      } catch (err) {
        setWsConnected(false);
        wsTimer = window.setTimeout(connectWs, 3500);
      }
    };

    connectWs();

    return () => {
      clearTimeout(wsTimer);
      if (ws) {
        ws.onclose = null;
        ws.close();
      }
    };
  }, [settings.localBridgeUrl]);

  const internalSettingsChangeRef = useRef<boolean>(false);
  const audioEnabledRef = useRef<boolean>(false);

  useEffect(() => {
    audioEnabledRef.current = audioEnabled;
  }, [audioEnabled]);

  // Auto-restart audio streams when relevant device settings are modified in real-time
  useEffect(() => {
    if (!audioEnabledRef.current) return;

    if (internalSettingsChangeRef.current) {
      // The change was triggered internally as a safe fallback; do not trigger a restart loop
      internalSettingsChangeRef.current = false;
      return;
    }

    console.log('[AUDIO] Wykryto zmianę ustawień wejścia audio. Automatyczny restart...');
    stopAudio();
    const timer = setTimeout(() => {
      startAudio();
    }, 200);

    return () => clearTimeout(timer);
  }, [settings.mainInputDeviceId, settings.secondInputEnabled, settings.secondInputDeviceId]);

  // Handle preset resets
  const handleResetToDefaults = (presetType: string) => {
    if (presetType === 'six_strings') {
      setMappings(SIX_STRINGS_PRESETS);
    } else if (presetType === 'arrow_keys') {
      setMappings(ARROW_KEYS_PRESETS);
    }
  };

  // 2. Audio initiation handler
  const startAudio = async () => {
    if (audioEnabled) return;
    setAudioError(null);

    try {
      // 1. Get MAIN Audio Stream
      let stream: MediaStream;
      try {
        const mainConstraints: MediaStreamConstraints = {
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
            ...(settings.mainInputDeviceId ? { deviceId: { exact: settings.mainInputDeviceId } } : {})
          }
        };
        stream = await navigator.mediaDevices.getUserMedia(mainConstraints);
      } catch (firstErr) {
        console.warn('Wybrane główne urządzenie wejściowe jest zablokowane lub niedostępne. Próba połączenia z urządzeniem domyślnym:', firstErr);
        try {
          const fallbackConstraints: MediaStreamConstraints = {
            audio: {
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: false
            }
          };
          stream = await navigator.mediaDevices.getUserMedia(fallbackConstraints);
          // Safe state correction
          internalSettingsChangeRef.current = true;
          setSettings(prev => ({ ...prev, mainInputDeviceId: '' }));
        } catch (secondErr: any) {
          throw new Error('Brak uprawnień do mikrofonu lub wejście audio jest zablokowane przez inny program (np. ASIO / ASIO4All w trybie wyłączności).');
        }
      }
      streamRef.current = stream;
      
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)({
        latencyHint: 'interactive'
      });
      audioContextRef.current = audioCtx;

      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = settings.bufferSize * 2;
      analyserRef.current = analyser;

      // Create input gain amplification node
      const inputGainNode = audioCtx.createGain();
      inputGainNode.gain.value = settings.inputGain !== undefined ? settings.inputGain : 1.0;
      inputGainNodeRef.current = inputGainNode;

      // Create monitor loopback playback gain node
      const monitorGainNode = audioCtx.createGain();
      monitorGainNode.gain.value = settings.monitorEnabled 
        ? (settings.monitorVolume !== undefined ? settings.monitorVolume : 0.5) 
        : 0.0;
      monitorGainNodeRef.current = monitorGainNode;

      // Connect nodes: source -> input gain -> analyser -> (Pitch detection)
      source.connect(inputGainNode);
      inputGainNode.connect(analyser);

      // Connect monitor chain: input gain -> monitor gain -> speakers output (audioCtx.destination)
      inputGainNode.connect(monitorGainNode);
      monitorGainNode.connect(audioCtx.destination);
      
      audioBufferRef.current = new Float32Array(settings.bufferSize);
      freqBufferRef.current = new Float32Array(analyser.frequencyBinCount);

      // 2. Get SECOND Optional Independent Audio Stream
      if (settings.secondInputEnabled) {
        const secondConstraints: MediaStreamConstraints = {
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
            ...(settings.secondInputDeviceId ? { deviceId: { exact: settings.secondInputDeviceId } } : {})
          }
        };
        try {
          let secondStream: MediaStream;
          try {
            secondStream = await navigator.mediaDevices.getUserMedia(secondConstraints);
          } catch (secFirstErr) {
            console.warn('Wybrane drugie urządzenie wejściowe jest niedostępne/zablokowane. Wybór domyślnego:', secFirstErr);
            secondStream = await navigator.mediaDevices.getUserMedia({
              audio: {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false
              }
            });
            internalSettingsChangeRef.current = true;
            setSettings(prev => ({ ...prev, secondInputDeviceId: '' }));
          }
          secondStreamRef.current = secondStream;

          const secondSource = audioCtx.createMediaStreamSource(secondStream);
          const secondAnalyser = audioCtx.createAnalyser();
          secondAnalyser.fftSize = 512; // Small buffer for instant amplitude/RMS calculation
          secondAnalyserRef.current = secondAnalyser;

          const secondGainNode = audioCtx.createGain();
          secondGainNode.gain.value = 1.0; 
          secondInputGainNodeRef.current = secondGainNode;

          secondSource.connect(secondGainNode);
          secondGainNode.connect(secondAnalyser);

          // Connect secondAnalyser to a dummy gain node (value 0.0) connected to destination.
          // This forces the browser’s audio routing engine to actively pull real data from the
          // secondary stream, avoiding optimized silent zero values in some browsers.
          const secondDummyGain = audioCtx.createGain();
          secondDummyGain.gain.value = 0.0;
          secondAnalyser.connect(secondDummyGain);
          secondDummyGain.connect(audioCtx.destination);

          secondAudioBufferRef.current = new Float32Array(secondAnalyser.fftSize);
        } catch (secErr) {
          console.error('Błąd otwierania drugiego źródła dźwięku:', secErr);
        }
      }

      setAudioEnabled(true);
      
      // Start processing loop
      runPitchDetectionLoop();
    } catch (err: any) {
      console.error('Dołączenie mikrofonu nie powiodło się:', err);
      // Clean up references immediately to allow retry
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
      }
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
      setAudioError(err.message || 'Brak uprawnień do mikrofonu lub wszystkie wejścia audio są zablokowane przez inny program (np. ASIO4All w trybie wyłączności).');
    }
  };

  const stopAudio = () => {
    setAudioEnabled(false);
    setActiveNote('');
    setActiveFrequency(0);
    setCentsOff(0);
    setRunningRms(0);
    setSecondInputRms(0);
    setSecondInputRunningActive(false);

    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    if (secondStreamRef.current) {
      secondStreamRef.current.getTracks().forEach(track => track.stop());
      secondStreamRef.current = null;
    }

    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }

    inputGainNodeRef.current = null;
    monitorGainNodeRef.current = null;
    secondAnalyserRef.current = null;
    secondInputGainNodeRef.current = null;
    secondAudioBufferRef.current = null;

    // Release all active physical triggers on stop
    const now = Date.now();
    Object.keys(activeKeysPressedRef.current).forEach(key => {
      triggerKeyRelease(key);
    });
    activeKeysPressedRef.current = {};

    if (lastSecondInputActiveRef.current) {
      triggerKeyRelease(settingsRef.current.secondInputKey || 'space');
      lastSecondInputActiveRef.current = false;
    }
    secondInputHasTappedRef.current = false;
    secondInputLastDetectedTimeRef.current = 0;
    
    // Clear active mappings state
    setMappings(prev => prev.map(m => ({ ...m, isActive: false })));
  };

  // Helper inside loop to emulate computer press
  const triggerKeyPress = (keyCombo: string, speed?: number) => {
    if (!keyCombo) return;

    // 1. Dispatch locally to the active browser tab
    // To support combinations in the browser context:
    const keys = keyCombo.includes('+') ? keyCombo.split('+') : [keyCombo];
    
    // We determine modifier states
    const hasShift = keys.some(k => k.toLowerCase() === 'shift');
    const hasCtrl = keys.some(k => k.toLowerCase() === 'ctrl' || k.toLowerCase() === 'control');
    const hasAlt = keys.some(k => k.toLowerCase() === 'alt');

    keys.forEach(k => {
      // Normalize space
      let browserKey = k;
      if (k.toLowerCase() === 'space') {
        browserKey = ' ';
      } else if (k.toLowerCase() === 'arrowup') {
        browserKey = 'ArrowUp';
      } else if (k.toLowerCase() === 'arrowdown') {
        browserKey = 'ArrowDown';
      } else if (k.toLowerCase() === 'arrowleft') {
        browserKey = 'ArrowLeft';
      } else if (k.toLowerCase() === 'arrowright') {
        browserKey = 'ArrowRight';
      }

      const event = new KeyboardEvent('keydown', {
        key: browserKey,
        code: browserKey,
        shiftKey: hasShift,
        ctrlKey: hasCtrl,
        altKey: hasAlt,
        bubbles: true,
        cancelable: true
      });
      window.dispatchEvent(event);
    });

    // 2. Transmit via WebSocket to the Python bridge for global system-wide press
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ action: 'press', key: keyCombo, speed }));
    }
  };

  const triggerKeyRelease = (keyCombo: string) => {
    if (!keyCombo) return;

    // 1. Dispatch locally inside index.html tab
    const keys = keyCombo.includes('+') ? keyCombo.split('+') : [keyCombo];
    const hasShift = keys.some(k => k.toLowerCase() === 'shift');
    const hasCtrl = keys.some(k => k.toLowerCase() === 'ctrl' || k.toLowerCase() === 'control');
    const hasAlt = keys.some(k => k.toLowerCase() === 'alt');

    // Release in reverse order of press
    [...keys].reverse().forEach(k => {
      let browserKey = k;
      if (k.toLowerCase() === 'space') {
        browserKey = ' ';
      } else if (k.toLowerCase() === 'arrowup') {
        browserKey = 'ArrowUp';
      } else if (k.toLowerCase() === 'arrowdown') {
        browserKey = 'ArrowDown';
      } else if (k.toLowerCase() === 'arrowleft') {
        browserKey = 'ArrowLeft';
      } else if (k.toLowerCase() === 'arrowright') {
        browserKey = 'ArrowRight';
      }

      const event = new KeyboardEvent('keyup', {
        key: browserKey,
        code: browserKey,
        shiftKey: hasShift,
        ctrlKey: hasCtrl,
        altKey: hasAlt,
        bubbles: true,
        cancelable: true
      });
      window.dispatchEvent(event);
    });

    // 2. Transmit via WebSocket to the Python bridge
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ action: 'release', key: keyCombo }));
    }
  };

  // 3. Ultra-low-latency Pitch and Key Mapping State Machine Loop
  const runPitchDetectionLoop = () => {
    const analyser = analyserRef.current;
    if (!analyser) return;

    const buffer = audioBufferRef.current;
    
    const tick = () => {
      const currentSettings = settingsRef.current;
      analyser.getFloatTimeDomainData(buffer);
      
      const sampleRate = audioContextRef.current?.sampleRate || 44100;
      const { frequency, confidence, rms } = detectPitchAutocorrelation(buffer, sampleRate, currentSettings.noiseGate);
      
      setRunningRms(rms);

      const now = Date.now();

      // --- SECOND INPUT DEVICE VOLUME ANALYSIS ---
      if (currentSettings.secondInputEnabled && secondAnalyserRef.current && secondAudioBufferRef.current) {
        const secAnalyser = secondAnalyserRef.current;
        const secBuffer = secondAudioBufferRef.current;
        secAnalyser.getFloatTimeDomainData(secBuffer);
        
        let secSum = 0;
        for (let i = 0; i < secBuffer.length; i++) {
          secSum += secBuffer[i] * secBuffer[i];
        }
        const secRmsVal = Math.sqrt(secSum / secBuffer.length);
        setSecondInputRms(secRmsVal);

        const threshold = currentSettings.secondInputThreshold ?? 0.05;
        const secKey = currentSettings.secondInputKey || 'space';
        const secMode = currentSettings.secondInputTriggerMode || 'hold';
        const holdTime = currentSettings.minSustainMs;
        const isTriggered = secRmsVal >= threshold;

        if (isTriggered) {
          secondInputLastDetectedTimeRef.current = now;
          if (!lastSecondInputActiveRef.current) {
            secondInputTimeRef.current = now;
            secondInputHasTappedRef.current = false;
            triggerKeyPress(secKey, currentSettings.secondInputMouseSpeed !== undefined ? currentSettings.secondInputMouseSpeed : (secKey.startsWith('mouse_scroll_') ? 1 : 15));
            lastSecondInputActiveRef.current = true;
            setSecondInputRunningActive(true);
          } else {
            if (secMode === 'tap') {
              const elapsedSincePress = now - secondInputTimeRef.current;
              const shouldBePressed = elapsedSincePress < Math.min(80, holdTime);
              if (!shouldBePressed && !secondInputHasTappedRef.current) {
                triggerKeyRelease(secKey);
                secondInputHasTappedRef.current = true;
              }
            }
          }
        } else {
          if (lastSecondInputActiveRef.current) {
            const elapsedSinceLastDetect = now - secondInputLastDetectedTimeRef.current;
            if (secMode === 'tap') {
              if (!secondInputHasTappedRef.current) {
                triggerKeyRelease(secKey);
                secondInputHasTappedRef.current = true;
              }
              if (elapsedSinceLastDetect >= holdTime) {
                lastSecondInputActiveRef.current = false;
                setSecondInputRunningActive(false);
              }
            } else {
              if (elapsedSinceLastDetect >= holdTime) {
                triggerKeyRelease(secKey);
                lastSecondInputActiveRef.current = false;
                setSecondInputRunningActive(false);
              }
            }
          }
        }
      } else {
        // Clear status when disabled or inactive
        setSecondInputRms(0);
        setSecondInputRunningActive(false);
      }

      let matchedNote = '';

      // 1. Gather all matched notes for triggers
      const matchedNotesSet = new Set<string>();

      // Only run pitch detection if overall signal is above our noise gate threshold
      const isSignalAboveNoiseGate = rms >= currentSettings.noiseGate;

      if (isSignalAboveNoiseGate) {
        if (currentSettings.polyphonicMode && freqBufferRef.current) {
          // Dynamic FFT noise gate directly scaled to the user's noiseGate setting
          const fftNoiseGateDb = Math.max(-65, 20 * Math.log10(currentSettings.noiseGate) - 15);

          // Run polyphonic analyser (gets the top strong tones/chords)
          analyser.getFloatFrequencyData(freqBufferRef.current);
          const polyNotes = detectMultiplePitchesFFT(
            freqBufferRef.current,
            sampleRate,
            currentSettings.tuningFrequency,
            fftNoiseGateDb, // derived from settings.noiseGate
            3   // limit of concurrent keys pressed for safety
          );
          polyNotes.forEach(n => matchedNotesSet.add(n));
        }

        // Also run autocorrelation as usual for the tuner visual display
        if (frequency > 0 && confidence > 0.45) {
          // We have a reliable signal
          const midiNote = frequencyToMidi(frequency, currentSettings.tuningFrequency);
          matchedNote = midiToNoteString(midiNote);
          const targetFreq = midiToFrequency(midiNote, currentSettings.tuningFrequency);
          const cents = getCentsDeviation(frequency, targetFreq);

          setActiveNote(matchedNote);
          setActiveFrequency(frequency);
          setCentsOff(cents);

          // Keep track of last played note for quick mapping shortcuts
          setLastPlayedNote(prev => (prev !== matchedNote ? matchedNote : prev));

          // Save to hysteresis ref
          lastDetectedNoteRef.current = { note: matchedNote, time: now };
          
          // Add single-detection note as high-confidence backup trigger
          matchedNotesSet.add(matchedNote);
        } else {
          // Check hysteresis: if a short silence or low confidence occurs during decay, hold the note state briefly!
          const elapsedSinceLastDetect = now - lastDetectedNoteRef.current.time;
          if (lastDetectedNoteRef.current.note && elapsedSinceLastDetect < 150) {
            // Retain recent note for outstanding tuning stability
            matchedNote = lastDetectedNoteRef.current.note;
            setActiveNote(matchedNote);
            matchedNotesSet.add(matchedNote);
          } else {
            // No signal / Quiet
            setActiveNote('');
            setActiveFrequency(0);
            setCentsOff(0);
          }
        }
      } else {
        // Entirely quiet signal (below our Noise Gate)
        setActiveNote('');
        setActiveFrequency(0);
        setCentsOff(0);
      }

      // --- CONSECUTIVE FRAME VERIFICATION (TRANSIENT / NOISE FILTER) ---
      // This filters out rapid squeaks, slides, and guitar strike noise transients.
      const validatedNotesSet = new Set<string>();
      const currentHistory = { ...noteDetectionsHistoryRef.current };
      const nextHistory: Record<string, number> = {};

      const filterFrames = currentSettings.transientFilterFrames ?? 3;

      matchedNotesSet.forEach(note => {
        const prevCount = currentHistory[note] || 0;
        const newCount = prevCount + 1;
        nextHistory[note] = newCount;

        if (newCount >= filterFrames) {
          validatedNotesSet.add(note);
        }
      });

      // Update ref
      noteDetectionsHistoryRef.current = nextHistory;

      // --- KEY TRIGGERING STATE MACHINE (WITH DEBOUNCING & CUSTOM MODES) ---
      setMappings(prevMappings => {
        let mappingsChanged = false;
        const nextMappings = prevMappings.map(m => {
          const isMatched = m.targetNote && validatedNotesSet.has(m.targetNote);
          let isPhysicallyPressed = false;

          if (isMatched) {
            // Note has been triggered!
            if (!activeMappingsRef.current[m.id]) {
              // Create trigger state and press physical key!
              activeMappingsRef.current[m.id] = {
                pressStartTime: now,
                lastDetectedTime: now,
                hasTapped: false
              };
              triggerKeyPress(m.keyboardKey, m.mouseSpeed !== undefined ? m.mouseSpeed : (m.keyboardKey.startsWith('mouse_scroll_') ? 1 : 15));
              isPhysicallyPressed = true;
            } else {
              // Update last activity timestamp to hold/sustain
              activeMappingsRef.current[m.id].lastDetectedTime = now;
              const state = activeMappingsRef.current[m.id];
              
              if (m.triggerMode === 'tap') {
                // For a tap trigger, depress the key once a brief timer has lapsed (e.g. minSustainMs or 60ms)
                const elapsedSincePress = now - state.pressStartTime;
                isPhysicallyPressed = elapsedSincePress < Math.min(80, currentSettings.minSustainMs);
                
                if (!isPhysicallyPressed && !state.hasTapped) {
                  triggerKeyRelease(m.keyboardKey);
                  state.hasTapped = true;
                }
              } else {
                // hold mode keeps the key held
                isPhysicallyPressed = true;
              }
            }
          } else {
            // Note is not currently matching
            if (activeMappingsRef.current[m.id]) {
              const state = activeMappingsRef.current[m.id];
              const elapsedSinceLastDetect = now - state.lastDetectedTime;

              if (m.triggerMode === 'tap') {
                if (!state.hasTapped) {
                  triggerKeyRelease(m.keyboardKey);
                  state.hasTapped = true;
                }
                // Free the tap safety lock only when notes stay silent for minSustainMs
                if (elapsedSinceLastDetect >= currentSettings.minSustainMs) {
                  delete activeMappingsRef.current[m.id];
                }
                isPhysicallyPressed = false;
              } else {
                // For hold triggers, sustain key for minSustainMs of safety trailing tail
                if (elapsedSinceLastDetect < currentSettings.minSustainMs) {
                  isPhysicallyPressed = true;
                } else {
                  triggerKeyRelease(m.keyboardKey);
                  delete activeMappingsRef.current[m.id];
                  isPhysicallyPressed = false;
                }
              }
            }
          }

          if (m.isActive !== isPhysicallyPressed) {
            mappingsChanged = true;
            return { ...m, isActive: isPhysicallyPressed };
          }
          return m;
        });

        return mappingsChanged ? nextMappings : prevMappings;
      });

      // Repeat on next frame
      animationFrameRef.current = requestAnimationFrame(tick);
    };

    animationFrameRef.current = requestAnimationFrame(tick);
  };

  // Clean-up refs on unmount
  useEffect(() => {
    return () => {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    };
  }, []);

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col font-sans transition-all duration-300 antialiased selection:bg-emerald-500/30 selection:text-emerald-300">
      
      {/* Dynamic Background subtle overlay */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.03),transparent)] pointer-events-none" />

      {/* Modern Carbon Header */}
      <header className="border-b border-neutral-800 bg-neutral-900/60 backdrop-blur sticky top-0 z-50 px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-600 p-2 rounded-xl text-white shadow-lg shadow-emerald-950/50">
              <Music className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-sans font-extrabold text-neutral-100 text-lg tracking-tight">Sound Key Mapper</h1>
                <span className="text-[10px] font-mono bg-neutral-800 px-2 py-0.5 rounded border border-neutral-700 text-neutral-400">PRO-LATENCY v1.2</span>
              </div>
              <p className="text-xs text-neutral-400">Przetwornik częstotliwości dźwięku w czasie rzeczywistym na fizyczne klawisze klawiatury i myszy</p>
            </div>
          </div>

          {/* Quick status panel */}
          <div className="flex items-center gap-4">
            
            {/* Live Listening Trigger Button */}
            {audioEnabled ? (
              <button 
                onClick={stopAudio}
                className="bg-rose-950 hover:bg-rose-900 text-rose-300 border border-rose-800 rounded-xl px-4 py-2 text-xs font-semibold flex items-center gap-2 cursor-pointer transition-all active:scale-[0.98] shadow-md shadow-rose-950/20"
              >
                <MicOff size={14} className="animate-pulse" /> Stop Nasłuchu
              </button>
            ) : (
              <button 
                onClick={startAudio}
                className="bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl px-4 py-2 text-xs font-semibold flex items-center gap-2 cursor-pointer transition-all active:scale-[0.98] shadow-lg shadow-emerald-950/50"
              >
                <Mic size={14} /> Włącz Odczyt Dźwięku
              </button>
            )}

            {/* Socket Bridge Status badge */}
            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono select-none ${
              wsConnected 
                ? 'bg-emerald-950/30 text-emerald-400 border-emerald-900/60' 
                : 'bg-neutral-950 text-neutral-500 border-neutral-800'
            }`}>
              {wsConnected ? <Wifi size={13} /> : <WifiOff size={13} />}
              <span>{wsConnected ? 'LOKALNY EMULATOR AKTYWNY' : 'BRAK POŁĄCZENIA'}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6">

        {audioError && (
          <div className="bg-rose-950/30 border border-rose-900/60 rounded-xl p-5 relative overflow-hidden transition-all duration-300">
            {/* Ambient visual indicator */}
            <div className="absolute top-0 left-0 w-1.5 h-full bg-rose-600"></div>
            
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="p-2 bg-rose-950 text-rose-400 rounded-lg shrink-0 border border-rose-900/40">
                  <AlertTriangle className="w-5 h-5 animate-pulse" />
                </div>
                <div>
                  <h3 className="font-sans font-bold text-sm text-neutral-100 flex items-center gap-2">
                    Błąd inicjalizacji audio:
                  </h3>
                  <p className="text-xs font-mono text-rose-300 mt-1 leading-relaxed bg-rose-950/50 p-2 rounded border border-rose-900/30">
                    {audioError}
                  </p>
                  
                  {/* Troubleshooting steps list */}
                  <div className="mt-4 space-y-3.5">
                    <p className="text-xs font-semibold text-neutral-300">Jak to naprawić? Postępuj według instrukcji:</p>
                    
                    <ul className="text-xs text-neutral-400 space-y-2.5 list-none pl-0">
                      <li className="flex items-start gap-2">
                        <span className="shrink-0 w-5 h-5 rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center font-mono font-bold text-[10px] text-rose-400">1</span>
                        <div>
                          <strong className="text-neutral-200">Sprawdź uprawnienia w przeglądarce:</strong>
                          <p className="text-[11px] text-neutral-400 mt-0.5 leading-relaxed">
                            Kliknij ikonę kłódki/mikrofonu obok paska adresu URL w przeglądarce i upewnij się, że zezwoliłeś tej aplikacji na dostęp do Mikrofonu.
                          </p>
                        </div>
                      </li>

                      <li className="flex items-start gap-2">
                        <span className="shrink-0 w-5 h-5 rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center font-mono font-bold text-[10px] text-rose-400">2</span>
                        <div>
                          <strong className="text-neutral-200">ASIO4All / Tryb wyłączności systemowej (np. w DAWs):</strong>
                          <p className="text-[11px] text-neutral-400 mt-0.5 leading-relaxed">
                            Sterownik ASIO4All w programie FL Studio uruchamia się domyślnie w tzw. **trybie wyłącznym (Exclusive Mode)**. Blokuje to fizyczny port wejściowy karty dźwiękowej, uniemożliwiając innym programom (w tym przeglądarce) dostęp do Twojego mikrofonu/instrumentu. Aby to rozwiązać:
                          </p>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-1.5 text-[11px]">
                            <div className="bg-neutral-900/40 p-2.5 rounded border border-neutral-800/80">
                              <span className="text-emerald-500 font-bold block mb-0.5">Sposób A (Zalecany):</span>
                              Zmień sterownik wyjściowy (Audio Device) w ustawieniach FL Studio z <strong className="text-neutral-200">ASIO4All</strong> na <strong className="text-neutral-200">FL Studio ASIO</strong>. Ten sterownik wspiera tryb współdzielony, umożliwiając jednoczesny odsłuch w programie oraz przesyłanie sygnału do przeglądarki.
                            </div>
                            <div className="bg-neutral-900/40 p-2.5 rounded border border-neutral-800/80">
                              <span className="text-emerald-500 font-bold block mb-0.5">Sposób B (Systemowy):</span>
                              Kliknij ikonę głośnika Windows -&gt; Ustawienia dźwięku -&gt; Właściwości wejścia -&gt; Zaawansowane. **Odznacz** pole <em>"Zezwalaj aplikacjom na przejmowanie wyłącznej kontroli nad tym urządzeniem"</em> pod nagłówkiem Tryb Wyłączny.
                            </div>
                          </div>
                        </div>
                      </li>

                      <li className="flex items-start gap-2">
                        <span className="shrink-0 w-5 h-5 rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center font-mono font-bold text-[10px] text-rose-400">3</span>
                        <div>
                          <strong className="text-neutral-200">Spróbuj ponownie po odłączeniu / zresetowaniu:</strong>
                          <p className="text-[11px] text-neutral-400 mt-0.5 leading-relaxed">
                            Upewnij się, że instrument jest wpięty, a następnie zamknij inne aplikacje muzyczne (np. DAW, tunery, gry Rocksmith) i spróbuj ponownie wcisnąć przycisk nasłuchu na górze strony.
                          </p>
                        </div>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
              
              <button 
                onClick={() => setAudioError(null)}
                className="text-neutral-500 hover:text-neutral-300 p-1 rounded-lg hover:bg-rose-950/50 shrink-0 cursor-pointer"
                title="Zamknij powiadomienie"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        )}

        {/* 1. TUTOR & LIVE METRIC BOARD */}
        <PitchVisualizer 
          noteName={activeNote}
          frequency={activeFrequency}
          centsOff={centsOff}
          volume={runningRms}
          noiseGate={settings.noiseGate}
          audioBuffer={audioBufferRef.current}
          isActive={audioEnabled}
        />

        {/* 2. MAIN WORKSPACE CONTAINER */}
        <div className="grid grid-cols-1 gap-6">
          <ProfileManager 
            currentMappings={mappings}
            setMappings={setMappings}
            currentSettings={settings}
            setSettings={setSettings}
          />

          <KeyMapperConfig 
            mappings={mappings}
            setMappings={setMappings}
            settings={settings}
            setSettings={setSettings}
            onResetToDefaults={handleResetToDefaults}
            lastPlayedNote={lastPlayedNote}
            availableDevices={availableDevices}
            secondInputRms={secondInputRms}
            secondInputRunningActive={secondInputRunningActive}
          />
          
          <LocalBridgeGuide 
            wsConnected={wsConnected}
            wsUrl={settings.localBridgeUrl}
          />
        </div>

        {/* 4. KEYBOARD EMULATOR TEST BOX (FOR MANUAL TYPING PROOF) */}
        <div className="bg-neutral-900/40 border border-neutral-800 rounded-xl p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-emerald-400" />
            <h4 className="font-semibold text-neutral-200 text-xs uppercase font-mono tracking-wider">
              Podgląd i logi symulowanej klawiatury w przeglądarce
            </h4>
          </div>
          <p className="text-xs text-neutral-400">
            Nagraj dźwięk na instrumencie, aby zobaczyć które klawisze aktywują się poniżej w czasie rzeczywistym. Możesz również przetestować przypisania, klikając w to pole tekstowe i grając nuty do pisania!
          </p>
          <div className="flex flex-col sm:flex-row gap-4 items-stretch">
            {/* Live Textbox logger */}
            <input 
              type="text" 
              placeholder="👉 Kliknij tutaj i zagraj nuty, aby pisać dźwiękami..."
              className="flex-1 bg-neutral-950 border border-neutral-800 rounded-lg p-3 text-sm focus:outline-none focus:border-emerald-500 text-neutral-100 placeholder:text-neutral-600 font-mono"
            />
            
            {/* Visual Keys Indicator board */}
            <div className="flex flex-wrap items-center gap-2 bg-neutral-950 p-2.5 rounded-lg border border-neutral-800 text-xs">
              <span className="text-[10px] font-mono text-neutral-500 uppercase tracking-widest mr-1">AKTYWNE KLAWISZE:</span>
              {(mappings.some(m => m.isActive) || secondInputRunningActive) ? (
                <>
                  {mappings.filter(m => m.isActive).map(m => (
                    <span key={m.id} className="bg-emerald-950 font-mono font-bold text-emerald-400 border border-emerald-900/60 px-2.5 py-1 rounded">
                      {displayKeyLabel(m.keyboardKey)}
                    </span>
                  ))}
                  {secondInputRunningActive && (
                    <span className="bg-amber-950 font-mono font-bold text-amber-400 border border-amber-900/60 px-2.5 py-1 rounded flex items-center gap-1">
                      <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-ping"></span>
                      {displayKeyLabel(settings.secondInputKey || 'space')} (Kanał 2)
                    </span>
                  )}
                </>
              ) : (
                <span className="text-neutral-600 font-mono italic">Brak aktywnych naciśnięć</span>
              )}
            </div>
          </div>
        </div>

      </main>

      <footer className="border-t border-neutral-800/80 bg-neutral-950 py-8 px-6 text-center text-xs text-neutral-500 mt-20">
        <div className="max-w-7xl mx-auto space-y-2">
          <p className="font-medium text-neutral-400">Przenośne studio stworzone z myślą o zerowych opóźnieniach na instrumentach strunowych.</p>
          <p>Oprogramowanie jest całkowicie darmowe i otwarte, działające w standardzie Web Audio API.</p>
        </div>
      </footer>

    </div>
  );
}
