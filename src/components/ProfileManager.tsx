/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Save, Folder, Trash2, Plus, Check, X, FileEdit, AlertCircle, Copy, CheckCircle2 } from 'lucide-react';
import { NoteMapping, AppSettings, UserProfile } from '../types';

interface ProfileManagerProps {
  currentMappings: NoteMapping[];
  setMappings: React.Dispatch<React.SetStateAction<NoteMapping[]>>;
  currentSettings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
}

export default function ProfileManager({
  currentMappings,
  setMappings,
  currentSettings,
  setSettings,
}: ProfileManagerProps) {
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isRenaming, setIsRenaming] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [renameValue, setRenameValue] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [showNotification, setShowNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  // Load profiles from LocalStorage on mount
  useEffect(() => {
    const savedProfiles = localStorage.getItem('guitar_user_profiles');
    if (savedProfiles) {
      try {
        setProfiles(JSON.parse(savedProfiles));
      } catch (e) {
        console.error('Failed to load profiles', e);
      }
    }
    const savedActiveId = localStorage.getItem('guitar_active_profile_id');
    if (savedActiveId) {
      setActiveProfileId(savedActiveId);
    }
  }, []);

  // Sync profiles to localStorage
  const saveProfilesToStorage = (updatedProfiles: UserProfile[]) => {
    setProfiles(updatedProfiles);
    localStorage.setItem('guitar_user_profiles', JSON.stringify(updatedProfiles));
  };

  // Check if current settings/mappings differ from the active profile (to show "unsaved changes" badge)
  useEffect(() => {
    if (!activeProfileId) {
      setIsDirty(false);
      return;
    }
    const activeProfile = profiles.find(p => p.id === activeProfileId);
    if (!activeProfile) {
      setIsDirty(false);
      return;
    }

    // Deep comparison of mappings and settings (omitting stateful keys like isActive if needed,
    // though mappings.isActive is transient. Let's compare mapping configurations: id, name, type, targetNote, keyboardKey, etc.)
    const mappingsMatch = JSON.stringify(
      currentMappings.map(({ id, name, type, targetNote, minFreq, maxFreq, guitarString, keyboardKey, keyLabel, triggerMode }) => 
        ({ id, name, type, targetNote, minFreq, maxFreq, guitarString, keyboardKey, keyLabel, triggerMode })
      )
    ) === JSON.stringify(
      activeProfile.mappings.map(({ id, name, type, targetNote, minFreq, maxFreq, guitarString, keyboardKey, keyLabel, triggerMode }) => 
        ({ id, name, type, targetNote, minFreq, maxFreq, guitarString, keyboardKey, keyLabel, triggerMode })
      )
    );

    // Settings comparison - focus on core triggers and thresholds
    const settingsMatch = 
      currentSettings.noiseGate === activeProfile.settings.noiseGate &&
      currentSettings.onsetThreshold === activeProfile.settings.onsetThreshold &&
      currentSettings.minSustainMs === activeProfile.settings.minSustainMs &&
      currentSettings.polyphonicMode === activeProfile.settings.polyphonicMode &&
      currentSettings.secondInputEnabled === activeProfile.settings.secondInputEnabled &&
      currentSettings.secondInputKey === activeProfile.settings.secondInputKey &&
      currentSettings.secondInputThreshold === activeProfile.settings.secondInputThreshold &&
      currentSettings.transientFilterFrames === activeProfile.settings.transientFilterFrames;

    setIsDirty(!mappingsMatch || !settingsMatch);
  }, [currentMappings, currentSettings, activeProfileId, profiles]);

  const triggerNotification = (type: 'success' | 'error', message: string) => {
    setShowNotification({ type, message });
    setTimeout(() => {
      setShowNotification(null);
    }, 4000);
  };

  // Save current setup as a new profile
  const handleSaveAsNew = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      triggerNotification('error', 'Nazwa profilu nie może być pusta.');
      return;
    }

    const newProfile: UserProfile = {
      id: Math.random().toString(36).substring(2, 9),
      name: trimmed,
      createdAt: Date.now(),
      mappings: JSON.parse(JSON.stringify(currentMappings)),
      settings: JSON.parse(JSON.stringify(currentSettings)),
    };

    const updated = [...profiles, newProfile];
    saveProfilesToStorage(updated);
    setActiveProfileId(newProfile.id);
    localStorage.setItem('guitar_active_profile_id', newProfile.id);
    
    setNewName('');
    setIsCreating(false);
    setIsDirty(false);
    triggerNotification('success', `Zapisano profil "${trimmed}"!`);
  };

  // Overwrite existing active profile
  const handleOverwrite = () => {
    if (!activeProfileId) return;
    const activeProfile = profiles.find(p => p.id === activeProfileId);
    if (!activeProfile) return;

    const updated = profiles.map(p => {
      if (p.id === activeProfileId) {
        return {
          ...p,
          mappings: JSON.parse(JSON.stringify(currentMappings)),
          settings: JSON.parse(JSON.stringify(currentSettings)),
        };
      }
      return p;
    });

    saveProfilesToStorage(updated);
    setIsDirty(false);
    triggerNotification('success', `Nadpisano zmiany w profilu "${activeProfile.name}"!`);
  };

  // Load a profile
  const handleLoadProfile = (profileId: string) => {
    const target = profiles.find(p => p.id === profileId);
    if (!target) return;

    // Load mappings and make sure all are marked inactive initially
    const resetMappings = target.mappings.map(m => ({ ...m, isActive: false }));
    setMappings(resetMappings);
    setSettings(target.settings);
    setActiveProfileId(profileId);
    localStorage.setItem('guitar_active_profile_id', profileId);
    setIsDirty(false);
    triggerNotification('success', `Wczytano profil "${target.name}"!`);
  };

  // Delete a profile
  const handleDeleteProfile = (profileId: string) => {
    const target = profiles.find(p => p.id === profileId);
    const updated = profiles.filter(p => p.id !== profileId);
    saveProfilesToStorage(updated);
    
    if (activeProfileId === profileId) {
      setActiveProfileId(null);
      localStorage.removeItem('guitar_active_profile_id');
      setIsDirty(false);
    }
    
    setDeleteConfirmId(null);
    triggerNotification('success', `Usunięto profil "${target?.name || ''}"`);
  };

  // Rename a profile
  const handleRenameProfile = (profileId: string) => {
    const trimmed = renameValue.trim();
    if (!trimmed) return;

    const updated = profiles.map(p => {
      if (p.id === profileId) {
        return { ...p, name: trimmed };
      }
      return p;
    });

    saveProfilesToStorage(updated);
    setIsRenaming(null);
    setRenameValue('');
    triggerNotification('success', 'Zmieniono nazwę profilu!');
  };

  const activeProfile = profiles.find(p => p.id === activeProfileId);

  return (
    <div id="profile-manager-container" className="bg-neutral-900/40 border border-neutral-800/80 rounded-2xl p-5 relative overflow-hidden">
      {/* Ambient glass blur glow */}
      <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 blur-[80px] pointer-events-none rounded-full" />
      
      {/* Notifications */}
      {showNotification && (
        <div className={`absolute top-4 right-4 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-medium animate-in fade-in slide-in-from-top-2 duration-200 ${
          showNotification.type === 'success' 
            ? 'bg-emerald-950/90 text-emerald-300 border-emerald-800' 
            : 'bg-rose-950/90 text-rose-300 border-rose-900'
        }`}>
          {showNotification.type === 'success' ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
          <span>{showNotification.message}</span>
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-neutral-800/60 pb-4 mb-4">
        <div>
          <h3 className="font-sans font-bold text-sm text-neutral-100 flex items-center gap-2">
            <Folder size={16} className="text-emerald-500" />
            Zapisane Profile Użytkownika
          </h3>
          <p className="text-xs text-neutral-400 mt-1">
            Zapisz całą konfigurację (przypisania klawiszy, czułość bramki szumów, opcje drugiego wejścia) i łatwo przełączaj się między nimi.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeProfile && isDirty && (
            <button
              onClick={handleOverwrite}
              className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all shadow-md shadow-emerald-950/30 cursor-pointer"
              title="Zapisz obecne zmiany do aktualnego profilu"
            >
              <Save size={13} /> Nadpisz Profil
            </button>
          )}
          
          {!isCreating ? (
            <button
              onClick={() => {
                setIsCreating(true);
                setNewName('');
              }}
              className="bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700/60 text-xs font-medium px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Plus size={13} /> Zapisz nowy profil
            </button>
          ) : (
            <form onSubmit={handleSaveAsNew} className="flex items-center gap-1.5 animate-in zoom-in-95 duration-150">
              <input
                type="text"
                value={newName}
                onChange={e => setNewName(e.target.value)}
                placeholder="Nazwa profilu..."
                className="bg-neutral-950 border border-neutral-800 text-xs text-neutral-200 px-2.5 py-1.5 rounded-lg focus:outline-none focus:border-emerald-600 w-44"
                autoFocus
              />
              <button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-500 text-white p-1.5 rounded-lg cursor-pointer transition-colors"
                title="Potwierdź zapis"
              >
                <Check size={14} />
              </button>
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="bg-neutral-800 hover:bg-neutral-700 text-neutral-400 p-1.5 rounded-lg cursor-pointer transition-colors"
                title="Anuluj"
              >
                <X size={14} />
              </button>
            </form>
          )}
        </div>
      </div>

      {profiles.length === 0 ? (
        <div className="py-6 text-center border border-dashed border-neutral-800 rounded-xl bg-neutral-950/20">
          <p className="text-xs text-neutral-500 font-medium">Brak własnych profili.</p>
          <p className="text-[11px] text-neutral-600 mt-0.5">Ustaw swoje klawisze, kliknij "Zapisz nowy profil" powyżej, aby zapisać konfigurację.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {profiles.map(profile => {
            const isActive = activeProfileId === profile.id;
            const isEditingName = isRenaming === profile.id;

            return (
              <div
                key={profile.id}
                className={`relative rounded-xl p-3.5 transition-all border flex flex-col justify-between gap-3 ${
                  isActive
                    ? 'bg-neutral-900/80 border-emerald-500/30 shadow-md shadow-emerald-950/10'
                    : 'bg-neutral-950/50 hover:bg-neutral-900/30 border-neutral-800/70 hover:border-neutral-700/60'
                }`}
              >
                {/* Active Indicator Pulse */}
                {isActive && (
                  <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
                    {isDirty ? (
                      <span className="text-[9px] font-mono text-amber-500 bg-amber-950/40 border border-amber-900/50 px-1.5 py-0.5 rounded uppercase">
                        zmodyfikowany
                      </span>
                    ) : (
                      <span className="text-[9px] font-mono text-emerald-400 bg-emerald-950/40 border border-emerald-900/50 px-1.5 py-0.5 rounded uppercase">
                        aktywny
                      </span>
                    )}
                    <span className="relative flex h-2 w-2">
                      <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${isDirty ? 'bg-amber-400' : 'bg-emerald-400'}`}></span>
                      <span className={`relative inline-flex rounded-full h-2 w-2 ${isDirty ? 'bg-amber-500' : 'bg-emerald-500'}`}></span>
                    </span>
                  </div>
                )}

                <div className="space-y-1 pr-16">
                  {isEditingName ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={renameValue}
                        onChange={e => setRenameValue(e.target.value)}
                        className="bg-neutral-950 border border-neutral-800 text-xs text-neutral-200 px-2 py-1 rounded focus:outline-none focus:border-emerald-600 w-full font-bold"
                        autoFocus
                      />
                      <button
                        onClick={() => handleRenameProfile(profile.id)}
                        className="text-emerald-500 hover:text-emerald-400 p-1 rounded hover:bg-emerald-950/30 cursor-pointer"
                      >
                        <Check size={12} />
                      </button>
                      <button
                        onClick={() => setIsRenaming(null)}
                        className="text-neutral-500 hover:text-neutral-400 p-1 rounded hover:bg-neutral-800 cursor-pointer"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 group/title">
                      <h4 className="font-sans font-bold text-xs text-neutral-200 truncate" title={profile.name}>
                        {profile.name}
                      </h4>
                      <button
                        onClick={() => {
                          setIsRenaming(profile.id);
                          setRenameValue(profile.name);
                        }}
                        className="text-neutral-600 hover:text-neutral-300 opacity-0 group-hover/title:opacity-100 transition-opacity p-0.5"
                        title="Zmień nazwę"
                      >
                        <FileEdit size={11} />
                      </button>
                    </div>
                  )}
                  
                  <div className="flex flex-wrap items-center gap-x-2 text-[10px] font-mono text-neutral-500">
                    <span>{profile.mappings.length} przypisań</span>
                    <span>•</span>
                    <span>{new Date(profile.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-neutral-800/40">
                  <button
                    onClick={() => handleLoadProfile(profile.id)}
                    disabled={isActive && !isDirty}
                    className={`text-[11px] font-semibold py-1 px-2.5 rounded transition-all cursor-pointer ${
                      isActive && !isDirty
                        ? 'bg-neutral-900/20 text-neutral-600 pointer-events-none'
                        : isActive && isDirty
                        ? 'bg-amber-950/40 hover:bg-amber-900/50 text-amber-300 border border-amber-900/40'
                        : 'bg-emerald-950/50 hover:bg-emerald-900/40 text-emerald-400 border border-emerald-900/40 hover:border-emerald-800/80'
                    }`}
                  >
                    {isActive && isDirty ? 'Przywróć zapisany' : isActive ? 'Wczytany' : 'Wczytaj profil'}
                  </button>

                  {deleteConfirmId === profile.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleDeleteProfile(profile.id)}
                        className="bg-rose-950 hover:bg-rose-900 text-rose-300 text-[10px] px-1.5 py-0.5 rounded font-mono border border-rose-900 cursor-pointer"
                      >
                        Tak
                      </button>
                      <button
                        onClick={() => setDeleteConfirmId(null)}
                        className="bg-neutral-800 hover:bg-neutral-700 text-neutral-400 text-[10px] px-1.5 py-0.5 rounded font-mono cursor-pointer"
                      >
                        Nie
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setDeleteConfirmId(profile.id)}
                      className="text-neutral-600 hover:text-rose-400 transition-colors p-1 rounded hover:bg-rose-950/10 cursor-pointer"
                      title="Usuń profil"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
