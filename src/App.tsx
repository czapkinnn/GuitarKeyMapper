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
  Zap
} from 'lucide-react';
import PitchVisualizer from './components/PitchVisualizer';
import KeyMapperConfig from './components/KeyMapperConfig';
import LocalBridgeGuide from './components/LocalBridgeGuide';
import PlaygroundGame from './components/PlaygroundGame';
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
  const [activeTab, setActiveTab] = useState<'map' | 'game'>('map');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [lastPlayedNote, setLastPlayedNote] = useState<string>('');
  
  // Custom states that persist in LocalStorage
  const [mappings, setMappings] = useState<NoteMapping[]>(() => {
    const saved = localStorage.getItem('guitar_key_mappings');
    return saved ? JSON.parse(saved) : SIX_STRINGS_PRESETS;
  });

  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = localStorage.getItem('guitar_key_settings');
    return saved ? JSON.parse(saved) : {
      noiseGate: 0.015,
      onsetThreshold: 0.02,
      minSustainMs: 90, // solid debounce for gamers
      tuningFrequency: 440,
      localBridgeUrl: 'ws://127.0.0.1:8765',
      bufferSize: 2048
    };
  });

  // Save changes to localStorage
  useEffect(() => {
    localStorage.setItem('guitar_key_mappings', JSON.stringify(mappings));
  }, [mappings]);

  useEffect(() => {
    localStorage.setItem('guitar_key_settings', JSON.stringify(settings));
  }, [settings]);

  // Audio refs for Web Audio API
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const audioBufferRef = useRef<Float32Array>(new Float32Array(settings.bufferSize));
  const freqBufferRef = useRef<Float32Array | null>(null);
  
  // Keyboard triggering references
  const wsRef = useRef<WebSocket | null>(null);
  const activeKeysPressedRef = useRef<Record<string, number>>({}); // Keyname -> timestamp pressed
  const activeMappingsRef = useRef<Record<string, { pressStartTime: number; lastDetectedTime: number; hasTapped: boolean }>>({});
  const lastDetectedNoteRef = useRef<{ note: string; time: number }>({ note: '', time: 0 });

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

    try {
      // Clean, uncompressed audio inputs to eliminate latency & latency filters
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        }
      });

      streamRef.current = stream;
      
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)({
        latencyHint: 'interactive'
      });
      audioContextRef.current = audioCtx;

      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = settings.bufferSize * 2;
      analyserRef.current = analyser;

      source.connect(analyser);
      
      audioBufferRef.current = new Float32Array(settings.bufferSize);
      freqBufferRef.current = new Float32Array(analyser.frequencyBinCount);
      setAudioEnabled(true);
      
      // Start processing loop
      runPitchDetectionLoop();
    } catch (err) {
      console.error('Dołączenie mikrofonu nie powiodło się:', err);
      alert('Nie udało się uzyskać dostępu do mikrofonu / wejścia liniowego. Upewnij się, że zezwoliłeś na dostęp w przeglądarce.');
    }
  };

  const stopAudio = () => {
    setAudioEnabled(false);
    setActiveNote('');
    setActiveFrequency(0);
    setCentsOff(0);
    setRunningRms(0);

    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }

    if (audioContextRef.current) {
      audioContextRef.current.close();
    }

    // Release all active physical triggers on stop
    const now = Date.now();
    Object.keys(activeKeysPressedRef.current).forEach(key => {
      triggerKeyRelease(key);
    });
    activeKeysPressedRef.current = {};
    
    // Clear active mappings state
    setMappings(prev => prev.map(m => ({ ...m, isActive: false })));
  };

  // Helper inside loop to emulate computer press
  const triggerKeyPress = (key: string) => {
    // 1. Dispatch locally to the active browser tab
    const event = new KeyboardEvent('keydown', {
      key: key,
      code: key,
      bubbles: true,
      cancelable: true
    });
    window.dispatchEvent(event);

    // 2. Transmit via WebSocket to the Python bridge for global system-wide press
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ action: 'press', key: key }));
    }
  };

  const triggerKeyRelease = (key: string) => {
    // 1. Dispatch locally inside index.html tab
    const event = new KeyboardEvent('keyup', {
      key: key,
      code: key,
      bubbles: true,
      cancelable: true
    });
    window.dispatchEvent(event);

    // 2. Transmit via WebSocket to the Python bridge
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ action: 'release', key: key }));
    }
  };

  // 3. Ultra-low-latency Pitch and Key Mapping State Machine Loop
  const runPitchDetectionLoop = () => {
    const analyser = analyserRef.current;
    if (!analyser) return;

    const buffer = audioBufferRef.current;
    
    const tick = () => {
      analyser.getFloatTimeDomainData(buffer);
      
      const sampleRate = audioContextRef.current?.sampleRate || 44100;
      const { frequency, confidence, rms } = detectPitchAutocorrelation(buffer, sampleRate, settings.noiseGate);
      
      setRunningRms(rms);

      const now = Date.now();
      let matchedNote = '';

      // 1. Gather all matched notes for triggers
      const matchedNotesSet = new Set<string>();

      if (settings.polyphonicMode && freqBufferRef.current) {
        // Run polyphonic analyser (gets the top strong tones/chords)
        analyser.getFloatFrequencyData(freqBufferRef.current);
        const polyNotes = detectMultiplePitchesFFT(
          freqBufferRef.current,
          sampleRate,
          settings.tuningFrequency,
          -65, // noise gate base in dB
          3   // limit of concurrent keys pressed for safety
        );
        polyNotes.forEach(n => matchedNotesSet.add(n));
      }

      // Also run autocorrelation as usual for the tuner visual display
      if (frequency > 0 && confidence > 0.45) {
        // We have a reliable signal
        const midiNote = frequencyToMidi(frequency, settings.tuningFrequency);
        matchedNote = midiToNoteString(midiNote);
        const targetFreq = midiToFrequency(midiNote, settings.tuningFrequency);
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

      // --- KEY TRIGGERING STATE MACHINE (WITH DEBOUNCING & CUSTOM MODES) ---
      setMappings(prevMappings => {
        let mappingsChanged = false;
        const nextMappings = prevMappings.map(m => {
          const isMatched = m.targetNote && matchedNotesSet.has(m.targetNote);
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
              triggerKeyPress(m.keyboardKey);
              isPhysicallyPressed = true;
            } else {
              // Update last activity timestamp to hold/sustain
              activeMappingsRef.current[m.id].lastDetectedTime = now;
              const state = activeMappingsRef.current[m.id];
              
              if (m.triggerMode === 'tap') {
                // For a tap trigger, depress the key once a brief timer has lapsed (e.g. minSustainMs or 60ms)
                const elapsedSincePress = now - state.pressStartTime;
                isPhysicallyPressed = elapsedSincePress < Math.min(80, settings.minSustainMs);
                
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
                if (elapsedSinceLastDetect >= settings.minSustainMs) {
                  delete activeMappingsRef.current[m.id];
                }
                isPhysicallyPressed = false;
              } else {
                // For hold triggers, sustain key for minSustainMs of safety trailing tail
                if (elapsedSinceLastDetect < settings.minSustainMs) {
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
                <h1 className="font-sans font-extrabold text-neutral-100 text-lg tracking-tight">Guitar Key Mapper</h1>
                <span className="text-[10px] font-mono bg-neutral-800 px-2 py-0.5 rounded border border-neutral-700 text-neutral-400">PRO-LATENCY v1.2</span>
              </div>
              <p className="text-xs text-neutral-400">Gitarowy przetwornik częstotliwości w czasie rzeczywistym na fizyczne klawisze klawiatury</p>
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
                <Mic size={14} /> Włącz Odczyt Gitary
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

        {/* 2. TAB TOGGLER (GRID MAP VS PLAYGROUND GAME) */}
        <div className="border-b border-neutral-800 flex items-center gap-4">
          <button
            onClick={() => setActiveTab('map')}
            className={`pb-3 font-sans font-semibold text-sm transition-all border-b-2 px-1 cursor-pointer ${
              activeTab === 'map' 
                ? 'border-emerald-500 text-neutral-100' 
                : 'border-transparent text-neutral-400 hover:text-neutral-200'
            }`}
          >
            Menedżer Przypisań Klawiszy
          </button>
          <button
            onClick={() => setActiveTab('game')}
            className={`pb-3 font-sans font-semibold text-sm transition-all border-b-2 px-1 cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'game' 
                ? 'border-emerald-500 text-neutral-100' 
                : 'border-transparent text-neutral-400 hover:text-neutral-200'
            }`}
          >
            Tester Opóźnienia (Gra) <span className="text-[10px] bg-emerald-950 text-emerald-400 font-mono px-1.5 py-0.5 rounded uppercase border border-emerald-900">0 ms Net</span>
          </button>
        </div>

        {/* 3. ACTIVE TAB CONTAINER */}
        <div className="transition-all duration-300">
          {activeTab === 'map' ? (
            <div className="grid grid-cols-1 gap-6">
              <KeyMapperConfig 
                mappings={mappings}
                setMappings={setMappings}
                settings={settings}
                setSettings={setSettings}
                onResetToDefaults={handleResetToDefaults}
                lastPlayedNote={lastPlayedNote}
              />
              
              <LocalBridgeGuide 
                wsConnected={wsConnected}
                wsUrl={settings.localBridgeUrl}
              />
            </div>
          ) : (
            <PlaygroundGame 
              activeNote={activeNote} 
              mappings={mappings} 
            />
          )}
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
              {mappings.some(m => m.isActive) ? (
                mappings.filter(m => m.isActive).map(m => (
                  <span key={m.id} className="bg-emerald-950 font-mono font-bold text-emerald-400 border border-emerald-900/60 px-2.5 py-1 rounded">
                    {displayKeyLabel(m.keyboardKey)}
                  </span>
                ))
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
