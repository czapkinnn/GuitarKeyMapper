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
}

export default function KeyMapperConfig({
  mappings,
  setMappings,
  settings,
  setSettings,
  onResetToDefaults,
  lastPlayedNote
}: KeyMapperConfigProps) {
  const [capturingId, setCapturingId] = useState<string | null>(null);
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

  // Listen to keydown event when capturing a key
  useEffect(() => {
    if (!capturingId) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const keyName = e.key;
      let label = keyName;

      if (keyName === ' ') {
        label = 'Spacebar';
      } else if (keyName === 'ArrowUp') {
        label = '↑ Up Arrow';
      } else if (keyName === 'ArrowDown') {
        label = '↓ Down Arrow';
      } else if (keyName === 'ArrowLeft') {
        label = '← Left Arrow';
      } else if (keyName === 'ArrowRight') {
        label = '→ Right Arrow';
      } else if (keyName.length === 1) {
        label = keyName.toUpperCase();
      }

      setMappings(prev => prev.map(m => {
        if (m.id === capturingId) {
          return { ...m, keyboardKey: keyName, keyLabel: label };
        }
        return m;
      }));

      setCapturingId(null);
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [capturingId, setMappings]);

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
                Powiąż konkretny dźwięk gitary (częstotliwość) z naciśnięciem klawisza.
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
                  <span className="text-xs text-neutral-400 italic">Zagraj na gitarze i przypisz go jednym kliknięciem!</span>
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

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 text-xs text-neutral-300">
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
              Podstawowy ton referencyjny A4. Zwykle 440 Hz. Zmień, jeśli twoja gitara jest nastrojona do innej skali referencyjnej (np. 432 Hz).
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
        </div>

        <div className="bg-neutral-950/60 p-3 rounded-lg border border-neutral-800/80 flex items-start gap-2.5 text-xs text-neutral-400">
          <Info size={16} className="text-emerald-500 shrink-0 mt-0.5" />
          <p>
            <strong>Wskazówka na brak błędów w szybkim tempie:</strong> Na gitarach elektrycznych najlepiej podłączyć kabel bezpośrednio (line-in/interfejs) lub skręcić pokrętło tonu (Tone) w gitarze do zera (usuwa szorstkie harmonics, co ułatwia systemowi namierzanie częstotliwości podstawowej i daje bezbłędny lag bliski zera).
          </p>
        </div>
      </div>

    </div>
  );
}
