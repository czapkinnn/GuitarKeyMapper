/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Settings, Plus, Trash2, Key, Sliders, CheckCircle, RefreshCcw, HelpCircle, Gamepad2, Info } from 'lucide-react';
import { NoteMapping, AppSettings } from '../types';
import { displayKeyLabel } from '../utils/audioProcessor';

interface KeyMapperConfigProps {
  mappings: NoteMapping[];
  setMappings: React.Dispatch<React.SetStateAction<NoteMapping[]>>;
  settings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
  onResetToDefaults: (presetType: string) => void;
  lastPlayedNote?: string;
  availableDevices: MediaDeviceInfo[];
  secondInputRms?: number;
  secondInputRunningActive?: boolean;
}

export default function KeyMapperConfig({
  mappings,
  setMappings,
  settings,
  setSettings,
  onResetToDefaults,
  lastPlayedNote,
  availableDevices,
  secondInputRms = 0,
  secondInputRunningActive = false
}: KeyMapperConfigProps) {
  const [capturingId, setCapturingId] = useState<string | null>(null);
  const [capturingSecondKey, setCapturingSecondKey] = useState<boolean>(false);
  const [newNote, setNewNote] = useState<string>('E2');
  const [newKey, setNewKey] = useState<string>(' ');
  const [newKeyLabel, setNewKeyLabel] = useState<string>('Space');

  // Fast mapping shortcut for the last played sound from the guitar
  const handleQuickMapNote = (noteToMap: string) => {
    if (!noteToMap) return;
    const freshId = Math.random().toString(36).substr(2, 9);
    const newMapping: NoteMapping = {
      id: freshId,
      name: `Szybki dźwięk ${noteToMap}`,
      type: 'single',
      targetNote: noteToMap,
      keyboardKey: ' ',
      keyLabel: 'Naciśnij...',
      triggerMode: 'hold',
      isActive: false
    };

    setMappings(prev => [...prev, newMapping]);
    setCapturingId(freshId); // immediately focus capture
  };

  const handleUpdateTriggerMode = (id: string, mode: 'hold' | 'tap') => {
    setMappings(prev => prev.map(m => {
      if (m.id === id) {
        return { ...m, triggerMode: mode };
      }
      return m;
    }));
  };

  const handleUpdateMouseSpeed = (id: string, speed: number) => {
    setMappings(prev => prev.map(m => {
      if (m.id === id) {
        return { ...m, mouseSpeed: speed };
      }
      return m;
    }));
  };

  const handleAssignMouseAction = (
    id: string, 
    action: 'mouse_up' | 'mouse_down' | 'mouse_left' | 'mouse_right' | 'mouse_click_left' | 'mouse_click_right' | 'mouse_click_middle' | 'mouse_scroll_up' | 'mouse_scroll_down'
  ) => {
    const labels: Record<string, string> = {
      mouse_up: '🖱️ Ruch Myszki: W Górę',
      mouse_down: '🖱️ Ruch Myszki: W Dół',
      mouse_left: '🖱️ Ruch Myszki: W Lewo',
      mouse_right: '🖱️ Ruch Myszki: W Prawo',
      mouse_click_left: '🖱️ Klik: Lewy Przycisk',
      mouse_click_right: '🖱️ Klik: Prawy Przycisk',
      mouse_click_middle: '🖱️ Klik: Środkowy Przycisk',
      mouse_scroll_up: '🖱️ Scroll: W Górę',
      mouse_scroll_down: '🖱️ Scroll: W Dół'
    };
    setMappings(prev => prev.map(m => {
      if (m.id === id) {
        const isScroll = action.startsWith('mouse_scroll_');
        const defaultSpeed = isScroll ? 1 : 15;
        return { 
          ...m, 
          keyboardKey: action, 
          keyLabel: labels[action], 
          mouseSpeed: m.mouseSpeed || defaultSpeed 
        };
      }
      return m;
    }));
  };

  // Listen to keydown event when capturing a key
  useEffect(() => {
    if (!capturingId && !capturingSecondKey) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const rawKey = e.key;

      // Determine if this is a pure modifier keydown (we don't want to exit yet!)
      const isPureModifier = rawKey === 'Shift' || rawKey === 'Control' || rawKey === 'Alt' || rawKey === 'Meta' || rawKey === 'AltGraph';

      // We still gather the current modifiers
      const modifiers: string[] = [];
      if (e.ctrlKey || rawKey === 'Control') modifiers.push('Ctrl');
      if (e.shiftKey || rawKey === 'Shift') modifiers.push('Shift');
      if (e.altKey || rawKey === 'Alt') modifiers.push('Alt');

      // Build the parts of the combination
      let mainKey = '';
      if (!isPureModifier) {
        if (rawKey === ' ') {
          mainKey = 'space';
        } else if (rawKey === 'ArrowUp') {
          mainKey = 'arrowup';
        } else if (rawKey === 'ArrowDown') {
          mainKey = 'arrowdown';
        } else if (rawKey === 'ArrowLeft') {
          mainKey = 'arrowleft';
        } else if (rawKey === 'ArrowRight') {
          mainKey = 'arrowright';
        } else {
          mainKey = rawKey.toLowerCase();
        }
      }

      // Assemble parts: Ctrl, Shift, Alt in a clean order, then the main key
      const parts: string[] = [];
      if (modifiers.includes('Ctrl')) parts.push('Ctrl');
      if (modifiers.includes('Shift')) parts.push('Shift');
      if (modifiers.includes('Alt')) parts.push('Alt');
      if (mainKey) {
        parts.push(mainKey);
      }

      const comboCode = parts.join('+');

      // Create a beautiful label
      const label = parts.map(part => {
        if (part === 'space') return 'Spacebar';
        if (part === 'arrowup') return '↑ Up';
        if (part === 'arrowdown') return '↓ Down';
        if (part === 'arrowleft') return '← Left';
        if (part === 'arrowright') return '→ Right';
        return part.charAt(0).toUpperCase() + part.slice(1);
      }).join(' + ');

      // If it is a pure modifier, DO NOT exit yet! Keep waiting for the final key
      if (isPureModifier) {
        return;
      }

      // It is a non-modifier key, we have a complete key combo! Save and Exit!
      if (comboCode) {
        if (capturingId) {
          setMappings(prev => prev.map(m => {
            if (m.id === capturingId) {
              return { ...m, keyboardKey: comboCode, keyLabel: label };
            }
            return m;
          }));
          setCapturingId(null);
        } else if (capturingSecondKey) {
          setSettings(prev => ({
            ...prev,
            secondInputKey: comboCode,
            secondInputKeyLabel: label
          }));
          setCapturingSecondKey(false);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [capturingId, capturingSecondKey, setMappings, setSettings]);

  // Handle adding a new mapping row manually
  const handleAddMapping = () => {
    const freshId = Math.random().toString(36).substr(2, 9);
    
    // Auto-compute some unique defaults
    const newMapping: NoteMapping = {
      id: freshId,
      name: `Dźwięk ${newNote}`,
      type: 'single',
      targetNote: newNote,
      keyboardKey: newKey,
      keyLabel: newKeyLabel,
      isActive: false
    };

    setMappings(prev => [...prev, newMapping]);
  };

  const handleDeleteMapping = (id: string) => {
    setMappings(prev => prev.filter(m => m.id !== id));
  };

  const handleUpdateNote = (id: string, noteStr: string) => {
    setMappings(prev => prev.map(m => {
      if (m.id === id) {
        return { ...m, targetNote: noteStr, name: `Dźwięk ${noteStr}` };
      }
      return m;
    }));
  };

  return (
    <div id="key-mapper-config" className="space-y-6">
      
      {/* 1. PRESETS & MAPPINGS TABLE */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 shadow-xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Gamepad2 className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="font-sans font-bold text-neutral-100 text-lg">
                Konfiguracja Mapowania Dźwięków
              </h3>
              <p className="text-xs text-neutral-400">
                Powiąż konkretny dźwięk (częstotliwość) z naciśnięciem klawisza lub akcją myszy.
              </p>
            </div>
          </div>

          {/* Quick presets loaders */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono text-neutral-500 uppercase">Gotowe profile:</span>
            <button 
              onClick={() => onResetToDefaults('six_strings')}
              className="bg-neutral-800 hover:bg-neutral-700 active:bg-neutral-600 border border-neutral-700/60 rounded px-2.5 py-1 text-xs font-medium text-neutral-200 cursor-pointer transition-colors"
            >
              6 Strun Emulacja
            </button>
            <button 
              onClick={() => onResetToDefaults('arrow_keys')}
              className="bg-neutral-800 hover:bg-neutral-700 active:bg-neutral-600 border border-neutral-700/60 rounded px-2.5 py-1 text-xs font-medium text-neutral-200 cursor-pointer transition-colors"
            >
              Klawisze Kierunkowe
            </button>
          </div>
        </div>

        {/* Quick Assignment Shortcut for Last Played Note */}
        {lastPlayedNote && (
          <div className="bg-emerald-950/20 border border-emerald-900/30 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 transition-all duration-300">
            <div className="flex items-center gap-3">
              <div className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
              </div>
              <div className="space-y-0.5">
                <div className="text-[11px] font-mono text-neutral-400 uppercase tracking-wider">Ostatnio zagrany dźwięk</div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-lg font-bold text-emerald-400 bg-neutral-950/80 px-2.5 py-0.5 rounded border border-emerald-800/50">{lastPlayedNote}</span>
                  <span className="text-xs text-neutral-400 italic">Wydaj dźwięk i przypisz go jednym kliknięciem!</span>
                </div>
              </div>
            </div>
            <button
              onClick={() => handleQuickMapNote(lastPlayedNote)}
              className="bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white text-xs font-semibold px-4.5 py-2.5 rounded-lg cursor-pointer transition-all shadow-md shadow-emerald-950/50 flex items-center gap-2 self-stretch sm:self-auto justify-center"
            >
              <Plus size={14} /> Przypisz Nowy Klawisz dla {lastPlayedNote}
            </button>
          </div>
        )}

        {/* Mappings dynamic list */}
        <div className="overflow-x-auto min-w-full rounded-lg border border-neutral-800/80 bg-neutral-950/40">
          <table className="min-w-full divide-y divide-neutral-800">
            <thead>
              <tr className="bg-neutral-950/80">
                <th scope="col" className="px-4 py-3 text-left text-xs font-mono font-semibold text-neutral-400 uppercase tracking-widest">Dźwięk Wejściowy</th>
                <th scope="col" className="px-4 py-3 text-left text-xs font-mono font-semibold text-neutral-400 uppercase tracking-widest">Opis / Nazwa</th>
                <th scope="col" className="px-4 py-3 text-left text-xs font-mono font-semibold text-neutral-400 uppercase tracking-widest">Przypisany Klawisz</th>
                <th scope="col" className="px-4 py-3 text-left text-xs font-mono font-semibold text-neutral-400 uppercase tracking-widest">Metoda Aktywacji</th>
                <th scope="col" className="px-4 py-3 text-center text-xs font-mono font-semibold text-neutral-400 uppercase tracking-widest">Status</th>
                <th scope="col" className="px-4 py-3 text-right text-xs font-mono font-semibold text-neutral-400 uppercase tracking-widest">Usuń</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/60 text-sm font-sans text-neutral-300">
              {mappings.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-neutral-500 text-xs italic font-mono uppercase">
                    Brak aktywnych powiązań. Kliknij przycisk poniżej, aby dodać rządek.
                  </td>
                </tr>
              ) : (
                mappings.map(m => (
                  <tr key={m.id} className="hover:bg-neutral-900/40 transition-colors">
                    {/* Note Selector */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <select
                        value={m.targetNote || 'E2'}
                        onChange={(e) => handleUpdateNote(m.id, e.target.value)}
                        className="bg-neutral-900 border border-neutral-800 rounded px-2 py-1 text-sm text-neutral-200 font-mono focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                      >
                        {/* High density chromatic range for guitars */}
                        <optgroup label="Struny Standardowe (Puste)">
                          <option value="E2">E2 (Niska 6 struna, ~82 Hz)</option>
                          <option value="A2">A2 (5 struna, 110 Hz)</option>
                          <option value="D3">D3 (4 struna, ~147 Hz)</option>
                          <option value="G3">G3 (3 struna, 196 Hz)</option>
                          <option value="B3">B3 (2 struna, ~247 Hz)</option>
                          <option value="E4">E4 (Wysoka 1 struna, ~330 Hz)</option>
                        </optgroup>
                        <optgroup label="Oktawa 2 (Niska)">
                          <option value="F2">F2 (87.3 Hz)</option>
                          <option value="F#2">F#2 (92.5 Hz)</option>
                          <option value="G2">G2 (98.0 Hz)</option>
                          <option value="G#2">G#2 (103.8 Hz)</option>
                          <option value="A#2">A#2 (116.5 Hz)</option>
                          <option value="B2">B2 (123.5 Hz)</option>
                        </optgroup>
                        <optgroup label="Oktawa 3 (Średnia)">
                          <option value="C3">C3 (130.8 Hz)</option>
                          <option value="C#3 font-mono">C#3 (138.6 Hz)</option>
                          <option value="D#3">D#3 (155.6 Hz)</option>
                          <option value="E3">E3 (164.8 Hz)</option>
                          <option value="F3">F3 (174.6 Hz)</option>
                          <option value="F#3">F#3 (185.0 Hz)</option>
                          <option value="G#3">G#3 (207.7 Hz)</option>
                          <option value="A3">A3 (220.0 Hz)</option>
                          <option value="A#3">A#3 (233.1 Hz)</option>
                        </optgroup>
                        <optgroup label="Oktawa 4 (Wysoka / Solowa)">
                          <option value="C4">C4 (261.6 Hz - Środkowe C)</option>
                          <option value="C#4">C#4 (277.2 Hz)</option>
                          <option value="D4">D4 (293.7 Hz)</option>
                          <option value="D#4">D#4 (311.1 Hz)</option>
                          <option value="F4 font-mono">F4 (349.2 Hz)</option>
                          <option value="F#4 font-mono">F#4 (370.0 Hz)</option>
                          <option value="G4 font-mono">G4 (392.0 Hz)</option>
                          <option value="G#4 font-mono">G#4 (415.3 Hz)</option>
                          <option value="A4 font-mono">A4 (440.0 Hz - standard)</option>
                        </optgroup>
                        <optgroup label="Oktawa 5+">
                          <option value="C5">C5 (523.3 Hz)</option>
                          <option value="E5">E5 (659.3 Hz)</option>
                          <option value="A5">A5 (880.0 Hz)</option>
                        </optgroup>
                      </select>
                    </td>

                    {/* Mapping Name */}
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-neutral-400 font-mono">
                      {m.name}
                    </td>

                    {/* Key Capturer Button */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => setCapturingId(m.id)}
                            className={`flex items-center gap-2 border px-3 py-1.5 rounded-lg text-xs font-mono font-medium transition-all ${
                              capturingId === m.id
                                ? 'bg-amber-950/70 text-amber-300 border-amber-600 animate-pulse'
                                : 'bg-neutral-900 hover:bg-neutral-800 border-neutral-700 text-neutral-100 cursor-pointer'
                            }`}
                          >
                            <Key size={12} />
                            {capturingId === m.id ? 'Naciśnij klawisz...' : displayKeyLabel(m.keyboardKey)}
                          </button>

                          {/* Quick mouse mapper selection dropdown */}
                          <select
                            value={m.keyboardKey.startsWith('mouse_') ? m.keyboardKey : ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val) {
                                handleAssignMouseAction(m.id, val as any);
                              } else {
                                // Default back to space if deselected
                                handleAssignMouseAction(m.id, 'space' as any);
                              }
                            }}
                            className="bg-neutral-900 border border-neutral-850 rounded-lg px-2 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800 focus:outline-none focus:border-emerald-500 font-sans max-w-[140px] cursor-pointer"
                            title="Szybkie przypisanie ruchu, kliku lub scrolla myszy"
                          >
                            <option value="">⌨️ Klawisz fizyczny</option>
                            <option value="mouse_up">🖱️ Ruch: W Górę</option>
                            <option value="mouse_down">🖱️ Ruch: W Dół</option>
                            <option value="mouse_left">🖱️ Ruch: W Lewo</option>
                            <option value="mouse_right">🖱️ Ruch: W Prawo</option>
                            <option value="mouse_click_left">🖱️ Klik: Lewy</option>
                            <option value="mouse_click_right">🖱️ Klik: Prawy</option>
                            <option value="mouse_click_middle">🖱️ Klik: Środkowy</option>
                            <option value="mouse_scroll_up">🖱️ Scroll: W Górę</option>
                            <option value="mouse_scroll_down">🖱️ Scroll: W Dół</option>
                          </select>
                        </div>

                        {/* If mouse action/movement mapped, display sensitivity/speed slider */}
                        {m.keyboardKey.startsWith('mouse_') && (
                          <div className="flex items-center gap-2 mt-0.5 bg-neutral-900/40 border border-neutral-800/80 p-1.5 rounded-lg max-w-[240px]">
                            <span className="text-[10px] text-neutral-400 font-mono">
                              {m.keyboardKey.startsWith('mouse_scroll_') ? 'Krok (skok):' : 'Czułość (px):'}
                            </span>
                            <input
                              type="range"
                              min="1"
                              max={m.keyboardKey.startsWith('mouse_scroll_') ? '10' : '100'}
                              value={m.mouseSpeed || (m.keyboardKey.startsWith('mouse_scroll_') ? 1 : 15)}
                              onChange={(e) => handleUpdateMouseSpeed(m.id, parseInt(e.target.value))}
                              className="w-20 h-1 bg-neutral-850 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                            />
                            <span className="text-[10px] text-emerald-400 font-mono font-bold">
                              {m.mouseSpeed || (m.keyboardKey.startsWith('mouse_scroll_') ? 1 : 15)}
                              {m.keyboardKey.startsWith('mouse_scroll_') ? '' : 'px'}
                            </span>
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Trigger Mode Customization (Hold vs Click Spark) */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <select
                        value={m.triggerMode || 'hold'}
                        onChange={(e) => handleUpdateTriggerMode(m.id, e.target.value as 'hold' | 'tap')}
                        className="bg-neutral-900 border border-neutral-800 rounded px-2.5 py-1 text-xs text-neutral-200 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 font-sans"
                      >
                        <option value="hold">Hold (Przytrzymanie)</option>
                        <option value="tap">Tap (Jedno kliknięcie)</option>
                      </select>
                    </td>

                    {/* Activation Light indicator */}
                    <td className="px-4 py-3 whitespace-nowrap text-center">
                      <span className={`inline-flex items-center gap-1.5 text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                        m.isActive 
                          ? 'bg-emerald-950/40 text-emerald-400 border-emerald-900/60' 
                          : 'bg-neutral-950 text-neutral-500 border-neutral-800'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${m.isActive ? 'bg-emerald-400 animate-ping' : 'bg-neutral-600'}`} />
                        {m.isActive ? 'WCIŚNIĘTY' : 'CZEKA'}
                      </span>
                    </td>

                    {/* Action buttons */}
                    <td className="px-4 py-3 whitespace-nowrap text-right">
                      <button
                        onClick={() => handleDeleteMapping(m.id)}
                        className="text-neutral-500 hover:text-red-400 p-1.5 rounded-lg hover:bg-neutral-800/60 transition-colors cursor-pointer"
                        title="Usuń powiązanie"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Add Row Button */}
        <button
          onClick={handleAddMapping}
          className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-medium px-4 py-2 rounded-lg text-xs cursor-pointer transition-colors shadow-lg active:scale-[0.98]"
        >
          <Plus size={14} /> Dodaj Nowy Klawisz Triggerowany Dźwiękiem
        </button>
      </div>

      {/* 2. ADVANCED SENSITIVITY CALIBRATION */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 shadow-xl space-y-4">
        <div className="flex items-center gap-2 pb-1 border-b border-neutral-800/80">
          <Sliders className="w-4 h-4 text-emerald-400" />
          <h3 className="font-sans font-bold text-neutral-100 text-sm">
            Zaawansowane Parametry Odczytu i Filtrowania (Anti-Lag / Anti-Error)
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6 text-xs text-neutral-300">
          {/* Noise Gate */}
          <div className="space-y-2">
            <div className="flex justify-between font-mono">
              <span className="font-semibold text-neutral-200">Bramka Szumów (Noise Gate)</span>
              <span className="text-emerald-400">{settings.noiseGate.toFixed(3)}</span>
            </div>
            <input 
              type="range" 
              min="0.002" 
              max="0.060" 
              step="0.001"
              value={settings.noiseGate} 
              onChange={(e) => setSettings(prev => ({ ...prev, noiseGate: parseFloat(e.target.value) }))}
              className="w-full accent-emerald-500 h-1 bg-neutral-950 rounded-lg appearance-none cursor-pointer"
            />
            <p className="text-[10px] text-neutral-500 leading-relaxed">
              Ignoruje ciche dźwięki tła, szumy kabla lub rezonans strun. Zwiększ wartość jeśli gra bez uderzania struny sama aktywuje klawisze.
            </p>
          </div>

          {/* Min Sustain duration */}
          <div className="space-y-2">
            <div className="flex justify-between font-mono">
              <span className="font-semibold text-neutral-200">Minimalne Podtrzymanie</span>
              <span className="text-emerald-400">{settings.minSustainMs} ms</span>
            </div>
            <input 
              type="range" 
              min="20" 
              max="400" 
              step="10"
              value={settings.minSustainMs} 
              onChange={(e) => setSettings(prev => ({ ...prev, minSustainMs: parseInt(e.target.value) }))}
              className="w-full accent-emerald-500 h-1 bg-neutral-950 rounded-lg appearance-none cursor-pointer"
            />
            <p className="text-[10px] text-neutral-500 leading-relaxed">
              Zapewnia stabilność przy szybkim tempie gry. Trzyma klawisz wciśnięty przez podany czas, zapobiegając migotaniu ("staccato") przy wibracji strun.
            </p>
          </div>

          {/* Frequency Tuning Standard A4 */}
          <div className="space-y-2">
            <div className="flex justify-between font-mono">
              <span className="font-semibold text-neutral-200">Częstotliwość A4 (kamerton)</span>
              <span className="text-emerald-400">{settings.tuningFrequency} Hz</span>
            </div>
            <input 
              type="range" 
              min="432" 
              max="446" 
              step="1"
              value={settings.tuningFrequency} 
              onChange={(e) => setSettings(prev => ({ ...prev, tuningFrequency: parseInt(e.target.value) }))}
              className="w-full accent-emerald-500 h-1 bg-neutral-950 rounded-lg appearance-none cursor-pointer"
            />
            <p className="text-[10px] text-neutral-500 leading-relaxed">
              Podstawowy ton referencyjny A4. Zwykle 440 Hz. Zmień, jeśli Twój instrument lub sygnał referencyjny jest nastrojony do innej skali (np. 432 Hz).
            </p>
          </div>

          {/* Polyphonic Mode Toggle Section */}
          <div className="space-y-2">
            <div className="flex justify-between font-mono">
              <span className="font-semibold text-neutral-200">Detekcja Polifoniczna (Akordy)</span>
              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border font-mono ${
                settings.polyphonicMode 
                  ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800/50' 
                  : 'bg-neutral-950 text-neutral-500 border-neutral-800'
              }`}>
                {settings.polyphonicMode ? 'POLI-AKTYWNY' : 'WYŁĄCZONY'}
              </span>
            </div>
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setSettings(prev => ({ ...prev, polyphonicMode: !prev.polyphonicMode }))}
                className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  settings.polyphonicMode ? 'bg-emerald-500' : 'bg-neutral-800'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition duration-200 ease-in-out ${
                    settings.polyphonicMode ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
              <span className="text-[10px] text-neutral-300 font-sans tracking-wide">Wielodźwięki na raz</span>
            </div>
            <p className="text-[10px] text-neutral-500 leading-relaxed">
              Pozwala na jednoczesne wciskanie 2-3 klawiszy gdy grasz dwudźwięki, powerchordy lub akordy. Idealne do wymagających gier muzycznych!
            </p>
          </div>

          {/* Sound Stabilization / Transient Filter */}
          <div className="space-y-2">
            <div className="flex justify-between font-mono">
              <span className="font-semibold text-neutral-200">Filtr Transientów (Stabilność)</span>
              <span className="text-emerald-400 font-bold">
                {settings.transientFilterFrames ?? 3} {
                  (settings.transientFilterFrames ?? 3) === 1 ? 'klatka (Instant)' :
                  (settings.transientFilterFrames ?? 3) === 3 ? 'klatki (Zalecane)' : 'klatki'
                }
              </span>
            </div>
            <input 
              type="range" 
              min="1" 
              max="6" 
              step="1"
              value={settings.transientFilterFrames ?? 3} 
              onChange={(e) => setSettings(prev => ({ ...prev, transientFilterFrames: parseInt(e.target.value) }))}
              className="w-full accent-emerald-500 h-1 bg-neutral-950 rounded-lg appearance-none cursor-pointer"
            />
            <p className="text-[10px] text-neutral-500 leading-relaxed">
              Ignoruje szumy uderzenia w struny i szybkie ślizgi palców. Klawisz aktywuje się dopiero, gdy nuta trwa stabilnie przez wybraną liczbę klatek.
            </p>
          </div>
        </div>

        {/* Separator / Divider */}
        <hr className="border-neutral-900 my-1" />

        {/* Live Audio Controls (Gain & Monitor) */}
        <div className="space-y-4 pt-1">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-3.5 bg-amber-500 rounded-sm"></span>
            <h4 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider font-mono">
              Odsłuch Strumienia i Wzmocnienie (Streaming & Live Audio Monitor)
            </h4>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-neutral-400">
            {/* Input Gain Slider */}
            <div className="space-y-2">
              <div className="flex justify-between font-mono">
                <span className="font-semibold text-neutral-200">Czułość Wejściowa (Gain)</span>
                <span className="text-emerald-400 font-bold">x{(settings.inputGain ?? 1.0).toFixed(1)}</span>
              </div>
              <input 
                type="range" 
                min="0.5" 
                max="5.0" 
                step="0.1"
                value={settings.inputGain ?? 1.0} 
                onChange={(e) => setSettings(prev => ({ ...prev, inputGain: parseFloat(e.target.value) }))}
                className="w-full accent-emerald-500 h-1 bg-neutral-950 rounded-lg appearance-none cursor-pointer"
              />
              <p className="text-[10px] text-neutral-500 leading-relaxed">
                Cyfrowe wzmocnienie sygnału mikrofonu/interfejsu. Zwiększ wartość darmowego wzmocnienia, jeśli musisz szarpać struny zbyt mocno.
              </p>
            </div>

            {/* Audio Monitor Toggle */}
            <div className="space-y-2">
              <div className="flex justify-between font-mono">
                <span className="font-semibold text-neutral-200">Weryfikacja Odsłuchu (Monitor)</span>
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border font-mono ${
                  settings.monitorEnabled 
                    ? 'bg-amber-950/60 text-amber-400 border-amber-800/50' 
                    : 'bg-neutral-950 text-neutral-500 border-neutral-800'
                }`}>
                  {settings.monitorEnabled ? 'MONITORING WŁĄCZONY' : 'WYŁĄCZONY'}
                </span>
              </div>
              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setSettings(prev => ({ ...prev, monitorEnabled: !prev.monitorEnabled }))}
                  className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    settings.monitorEnabled ? 'bg-amber-500' : 'bg-neutral-800'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition duration-200 ease-in-out ${
                      settings.monitorEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
                <span className="text-[10px] text-neutral-300 font-sans tracking-wide">Bezpośredni odsłuch wejścia</span>
              </div>
              <p className="text-[10px] text-neutral-500 leading-relaxed">
                Przesyła sygnał wejściowy do głośników. <strong>Użyj słuchawek</strong>, aby uniknąć sprzężenia zwrotnego (pisków)! Przydatne przy streamowaniu dźwięku.
              </p>
            </div>

            {/* Monitor Volume Slider */}
            <div className="space-y-2">
              <div className="flex justify-between font-mono">
                <span className="font-semibold text-neutral-200">Głośność Odsłuchu</span>
                <span className="text-amber-400 font-bold">{Math.round((settings.monitorVolume ?? 0.5) * 100)}%</span>
              </div>
              <input 
                type="range" 
                min="0.0" 
                max="1.0" 
                step="0.05"
                disabled={!settings.monitorEnabled}
                value={settings.monitorVolume ?? 0.5} 
                onChange={(e) => setSettings(prev => ({ ...prev, monitorVolume: parseFloat(e.target.value) }))}
                className="w-full accent-amber-500 h-1 bg-neutral-950 rounded-lg appearance-none cursor-pointer disabled:opacity-20 disabled:cursor-not-allowed"
              />
              <p className="text-[10px] text-neutral-500 leading-relaxed">
                Głośność samej pętli odsłuchu na słuchawkach lub głośnikach. Nie ma wpływu na precyzję ani szybkość detekcji tonów.
              </p>
            </div>
          </div>
        </div>

        {/* Separator / Divider */}
        <hr className="border-neutral-900 my-1" />

        {/* Physical Audio Devices Selectors */}
        <div className="space-y-4 pt-1">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-3.5 bg-violet-500 rounded-sm"></span>
            <h4 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider font-mono">
              Wybór Urządzeń Wejściowych (Audio Input Selection)
            </h4>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-neutral-400">
            {/* Main Input Device Selector */}
            <div className="space-y-2">
              <label className="font-mono font-semibold text-neutral-200">Główne Wejście (Mikrofon / Instrument / Tuner)</label>
              <select
                value={settings.mainInputDeviceId || ""}
                onChange={(e) => setSettings(prev => ({ ...prev, mainInputDeviceId: e.target.value }))}
                className="w-full bg-neutral-950 border border-neutral-800 rounded-lg p-2.5 text-neutral-100 focus:outline-none focus:border-violet-500 font-mono"
              >
                <option value="">Wybierz automatycznie (Domyślne)</option>
                {availableDevices.map(device => (
                  <option key={device.deviceId} value={device.deviceId}>
                    {device.label || `Wejście Audio (${device.deviceId.slice(0, 5)}...)`}
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-neutral-500 leading-relaxed">
                Wybierz mikrofon, kartę dźwiękową lub interfejs (np. Focusrite Scarlett), do którego trafia dźwięk.
              </p>
            </div>

            {/* Second Input Enable toggle & Device Selector */}
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <label className="font-mono font-semibold text-neutral-200">Drugi Kanał (Mikrofon / Przycisk)</label>
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border font-mono ${
                  settings.secondInputEnabled 
                    ? 'bg-violet-950/60 text-violet-400 border-violet-800/50 animate-pulse' 
                    : 'bg-neutral-950 text-neutral-500 border-neutral-800'
                }`}>
                  {settings.secondInputEnabled ? 'INNE URZĄDZENIE AKTYWNE' : 'WYŁĄCZONE'}
                </span>
              </div>
              <div className="flex gap-2 items-center">
                <button
                  type="button"
                  onClick={() => setSettings(prev => ({ ...prev, secondInputEnabled: !prev.secondInputEnabled }))}
                  className={`px-3 py-2.5 rounded-lg border text-xs font-mono font-medium cursor-pointer transition-all ${
                    settings.secondInputEnabled 
                      ? 'bg-violet-950/30 text-violet-400 border-violet-800' 
                      : 'bg-neutral-950 text-neutral-500 border-neutral-800 hover:bg-neutral-900'
                  }`}
                >
                  {settings.secondInputEnabled ? 'Wyłącz' : 'Włącz'}
                </button>
                <select
                  disabled={!settings.secondInputEnabled}
                  value={settings.secondInputDeviceId || ""}
                  onChange={(e) => setSettings(prev => ({ ...prev, secondInputDeviceId: e.target.value }))}
                  className="flex-1 bg-neutral-950 border border-neutral-800 rounded-lg p-2.5 text-neutral-100 focus:outline-none focus:border-violet-500 font-mono disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <option value="">Wybierz automatycznie (Domyślne)</option>
                  {availableDevices.map(device => (
                    <option key={device.deviceId} value={device.deviceId}>
                      {device.label || `Wejście Audio (${device.deviceId.slice(0, 5)}...)`}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-[10px] text-neutral-500 leading-relaxed">
                Niezależny kanał (np. wbudowane mikro, headset lub przełącznik dźwiękowy) do klikania wybranego klawisza głosem, dmuchnięciem lub klaskaniem.
              </p>
            </div>
          </div>
        </div>

        {/* Separator / Divider */}
        <hr className="border-neutral-900 my-1" />

        {/* Second Audio Input Trigger settings */}
        {settings.secondInputEnabled && (
          <div className="space-y-4 p-4.5 bg-neutral-950/40 rounded-xl border border-neutral-800/80">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-3.5 bg-purple-500 rounded-sm animate-pulse"></span>
              <h4 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider font-mono">
                Parametry Wyzwalania Głośnością (Volume trigger calibration)
              </h4>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-neutral-400">
              {/* Sensitivity & Live RMS bar */}
              <div className="space-y-2">
                <div className="flex justify-between font-mono">
                  <span className="font-semibold text-neutral-200">Próg Głośności wyzwalacza</span>
                  <span className="text-purple-400 font-bold">{Math.round((settings.secondInputThreshold ?? 0.05) * 1000)} / 1000</span>
                </div>
                <input 
                  type="range" 
                  min="0.005" 
                  max="0.400" 
                  step="0.005"
                  value={settings.secondInputThreshold ?? 0.05} 
                  onChange={(e) => setSettings(prev => ({ ...prev, secondInputThreshold: parseFloat(e.target.value) }))}
                  className="w-full accent-purple-500 h-1 bg-neutral-950 rounded-lg appearance-none cursor-pointer"
                />
                
                {/* Real-time RMS Visualizer Bar */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[9px] font-mono text-neutral-500">
                    <span>Live RMS Głośność: {(secondInputRms).toFixed(4)}</span>
                    {secondInputRunningActive && <span className="text-purple-400 animate-pulse font-bold">AKTYWNY TRZASK!</span>}
                  </div>
                  <div className="h-2 bg-neutral-950 rounded-full overflow-hidden relative border border-neutral-800">
                    {/* Trigger marker position */}
                    <div 
                      className="absolute top-0 bottom-0 w-0.5 bg-rose-500 z-10"
                      style={{ left: `${Math.min(100, (settings.secondInputThreshold ?? 0.05) * 200)}%` }}
                      title="Próg wyzwalania"
                    />
                    {/* Live RMS bar */}
                    <div 
                      className={`h-full transition-all duration-75 ${
                        secondInputRunningActive ? 'bg-gradient-to-r from-purple-500 to-amber-500 shadow-md shadow-purple-950' : 'bg-neutral-700'
                      }`}
                      style={{ width: `${Math.min(100, secondInputRms * 200)}%` }}
                    />
                  </div>
                </div>
                <p className="text-[10px] text-neutral-500 leading-relaxed">
                  Ustaw próg głośności. Gdy dźwięk z mikrofonu przekroczy tę wartość, zasymulowane zostanie wciśnięcie klawisza.
                </p>
              </div>

              {/* Action Key Selector */}
              <div className="space-y-2">
                <div className="flex justify-between font-mono">
                  <span className="font-semibold text-neutral-200">Przypisywany Klawisz (Trigger Key)</span>
                  <span className="text-purple-400 font-bold">{settings.secondInputKeyLabel || 'Domyślny Spacebar'}</span>
                </div>
                
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setCapturingSecondKey(true)}
                    className={`flex-1 py-2.5 rounded-lg border text-xs font-mono font-semibold tracking-wide cursor-pointer flex items-center justify-center gap-2 transition-all active:scale-[0.98] ${
                      capturingSecondKey 
                        ? 'bg-purple-950 text-purple-400 border-purple-500 animate-pulse' 
                        : 'bg-neutral-950 hover:bg-neutral-900 border-neutral-800 text-neutral-200'
                    }`}
                  >
                    <Key size={13} className={capturingSecondKey ? 'animate-bounce' : ''} />
                    {capturingSecondKey ? 'Wciśnij klawisz...' : 'Zarejestruj Klawisz'}
                  </button>

                  <select
                    value={(settings.secondInputKey && settings.secondInputKey.startsWith('mouse_')) ? settings.secondInputKey : ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      const labels: Record<string, string> = {
                        mouse_up: '🖱️ Ruch Myszki: W Górę',
                        mouse_down: '🖱️ Ruch Myszki: W Dół',
                        mouse_left: '🖱️ Ruch Myszki: W Lewo',
                        mouse_right: '🖱️ Ruch Myszki: W Prawo',
                        mouse_click_left: '🖱️ Klik: Lewy Przycisk',
                        mouse_click_right: '🖱️ Klik: Prawy Przycisk',
                        mouse_click_middle: '🖱️ Klik: Środkowy Przycisk',
                        mouse_scroll_up: '🖱️ Scroll: W Górę',
                        mouse_scroll_down: '🖱️ Scroll: W Dół'
                      };
                      if (val) {
                        const isScroll = val.startsWith('mouse_scroll_');
                        const defaultSpeed = isScroll ? 1 : 15;
                        setSettings(prev => ({
                          ...prev,
                          secondInputKey: val,
                          secondInputKeyLabel: labels[val],
                          secondInputMouseSpeed: prev.secondInputMouseSpeed || defaultSpeed
                        }));
                      } else {
                        setSettings(prev => ({
                          ...prev,
                          secondInputKey: 'space',
                          secondInputKeyLabel: 'Spacebar'
                        }));
                      }
                    }}
                    className="bg-neutral-950 border border-neutral-800 rounded-lg px-2 py-2 text-xs text-neutral-300 hover:bg-neutral-900 focus:outline-none focus:border-purple-500 font-sans cursor-pointer min-w-[150px]"
                    title="Szybkie przypisanie ruchu, kliku lub scrolla myszy do kanału drugiego"
                  >
                    <option value="">⌨️ Klawisz fizyczny</option>
                    <option value="mouse_up">🖱️ Ruch: W Górę</option>
                    <option value="mouse_down">🖱️ Ruch: W Dół</option>
                    <option value="mouse_left">🖱️ Ruch: W Lewo</option>
                    <option value="mouse_right">🖱️ Ruch: W Prawo</option>
                    <option value="mouse_click_left">🖱️ Klik: Lewy</option>
                    <option value="mouse_click_right">🖱️ Klik: Prawy</option>
                    <option value="mouse_click_middle">🖱️ Klik: Środkowy</option>
                    <option value="mouse_scroll_up">🖱️ Scroll: W Górę</option>
                    <option value="mouse_scroll_down">🖱️ Scroll: W Dół</option>
                  </select>
                </div>

                {/* Slider for sensitivity/speed if second input has mouse binding */}
                {settings.secondInputKey && settings.secondInputKey.startsWith('mouse_') && (
                  <div className="flex items-center gap-3 mt-1.5 bg-neutral-950/50 border border-neutral-900 p-2 rounded-lg justify-between">
                    <span className="text-[11px] text-neutral-400 font-sans flex items-center gap-1">
                      {settings.secondInputKey.startsWith('mouse_scroll_') ? 'Krok (skok scrollowania):' : 'Czułość / Szybkość (px):'}
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min="1"
                        max={settings.secondInputKey.startsWith('mouse_scroll_') ? '10' : '100'}
                        value={settings.secondInputMouseSpeed || (settings.secondInputKey.startsWith('mouse_scroll_') ? 1 : 15)}
                        onChange={(e) => {
                          const val = parseInt(e.target.value);
                          setSettings(prev => ({ ...prev, secondInputMouseSpeed: val }));
                        }}
                        className="w-24 h-1.5 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-purple-500"
                      />
                      <span className="text-xs text-purple-400 font-mono font-bold min-w-[32px] text-right">
                        {settings.secondInputMouseSpeed || (settings.secondInputKey.startsWith('mouse_scroll_') ? 1 : 15)}
                        {settings.secondInputKey.startsWith('mouse_scroll_') ? '' : 'px'}
                      </span>
                    </div>
                  </div>
                )}

                <p className="text-[10px] text-neutral-500 leading-relaxed">
                  Dowolny klawisz fizycznej klawiatury lub akcja myszy (ruch, kliknięcie, przewijanie), który zostanie aktywowany głosem lub głośnym puknięciem z drugiego kanału.
                </p>
              </div>

              {/* Trigger Mode Custom selector */}
              <div className="space-y-2">
                <div className="flex justify-between font-mono">
                  <span className="font-semibold text-neutral-200">Reakcja Klawisza (Action mode)</span>
                  <span className="text-purple-400 uppercase font-mono font-bold">{settings.secondInputTriggerMode === 'tap' ? 'STACCATO (IMPULS)' : 'HOLD (SUSTAIN)'}</span>
                </div>
                
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSettings(prev => ({ ...prev, secondInputTriggerMode: 'hold' }))}
                    className={`flex-1 py-2.5 rounded-lg border text-[11px] font-sans font-medium transition-all cursor-pointer ${
                      settings.secondInputTriggerMode !== 'tap'
                        ? 'bg-purple-950/40 text-purple-400 border-purple-800/80 font-semibold'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-neutral-200 hover:bg-neutral-900'
                    }`}
                  >
                    Hold (Trzymaj Klawisz)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettings(prev => ({ ...prev, secondInputTriggerMode: 'tap' }))}
                    className={`flex-1 py-2.5 rounded-lg border text-[11px] font-sans font-medium transition-all cursor-pointer ${
                      settings.secondInputTriggerMode === 'tap'
                        ? 'bg-purple-950/40 text-purple-400 border-purple-800/80 font-semibold'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-neutral-200 hover:bg-neutral-900'
                    }`}
                  >
                    Tap (Pojedynczy Klik)
                  </button>
                </div>
                <p className="text-[10px] text-neutral-500 leading-relaxed">
                  <strong>Sustain (Hold)</strong>: trzyma klawisz tak długo, jak długo rozbrzmiewa głośny sygnał. <strong>Impuls (Tap)</strong>: wysyła szybkie pojedyncze kliknięcie przy każdym przekroczeniu progu.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Separator / Divider */}
        <hr className="border-neutral-900 my-1" />

        <div className="bg-neutral-950/60 p-3 rounded-lg border border-neutral-800/80 flex items-start gap-2.5 text-xs text-neutral-400">
          <Info size={16} className="text-emerald-500 shrink-0 mt-0.5" />
          <p>
            <strong>Wskazówka na brak błędów w szybkim tempie:</strong> Dla najlepszych rezultatów podłącz mikrofon lub instrument bezpośrednio (line-in/interfejs) albo zadbaj o czysty sygnał bez pogłosu i zakłóceń w tle. W przypadku gitar, skręcenie pokrętła tonu (Tone) do zera eliminuje szorstkie harmoniczne, co ułatwia systemowi namierzanie częstotliwości podstawowej i daje bezbłędne sterowanie z minimalnym opóźnieniem.
          </p>
        </div>
      </div>

    </div>
  );
}
