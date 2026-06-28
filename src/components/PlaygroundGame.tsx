/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Play, RotateCw, Award, Zap, Sparkles, Volume2, Gamepad } from 'lucide-react';
import { NoteMapping } from '../types';
import { displayKeyLabel } from '../utils/audioProcessor';

interface PlaygroundGameProps {
  activeNote: string;
  mappings: NoteMapping[];
}

interface GameObject {
  id: string;
  x: number; // percentage 0 - 100
  y: number; // percentage 0 - 100
  speed: number;
  note: string; // The target guitar note to clear it
  color: string;
  isHit: boolean;
}

export default function PlaygroundGame({ activeNote, mappings }: PlaygroundGameProps) {
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [score, setScore] = useState<number>(0);
  const [highScore, setHighScore] = useState<number>(0);
  const [multiplier, setMultiplier] = useState<number>(1);
  const [targets, setTargets] = useState<GameObject[]>([]);
  const [streak, setStreak] = useState<number>(0);
  const [feedback, setFeedback] = useState<{ text: string; color: string; id: number } | null>(null);

  const gameLoopRef = useRef<number | null>(null);
  const scoreRef = useRef(score);
  const streakRef = useRef(streak);
  const targetsRef = useRef(targets);

  scoreRef.current = score;
  streakRef.current = streak;
  targetsRef.current = targets;

  // Key-Color palettes for lanes
  const NOTE_COLORS: Record<string, string> = {
    'E2': 'from-red-500 to-red-600 shadow-red-500/50',
    'A2': 'from-orange-500 to-orange-600 shadow-orange-500/50',
    'D3': 'from-amber-500 to-amber-600 shadow-amber-500/50',
    'G3': 'from-emerald-500 to-emerald-600 shadow-emerald-500/50',
    'B3': 'from-blue-500 to-blue-600 shadow-blue-500/50',
    'E4': 'from-violet-500 to-violet-600 shadow-violet-500/50',
    'DEFAULT': 'from-pink-500 to-pink-600 shadow-pink-500/50'
  };

  const getNoteColor = (note: string) => {
    return NOTE_COLORS[note] || NOTE_COLORS['DEFAULT'];
  };

  // Launch Game
  const startGame = () => {
    setIsPlaying(true);
    setScore(0);
    setStreak(0);
    setMultiplier(1);
    setTargets([]);
    setFeedback({ text: 'START!', color: 'text-emerald-400', id: Date.now() });
  };

  const stopGame = () => {
    setIsPlaying(false);
    if (gameLoopRef.current) {
      cancelAnimationFrame(gameLoopRef.current);
    }
  };

  // Handle note hitting in real-time
  useEffect(() => {
    if (!isPlaying || !activeNote) return;

    // Check if any active targets are in the "Hit Zone" (bottom 15% of the screen, from y=75 to y=92)
    // and match the currently played activeNote on guitar
    let hitFound = false;

    setTargets(prev => prev.map(t => {
      if (!t.isHit && t.note === activeNote && t.y >= 70 && t.y <= 94) {
        hitFound = true;
        
        // Trigger score update
        const points = 100 * multiplier;
        setScore(curr => {
          const next = curr + points;
          if (next > highScore) setHighScore(next);
          return next;
        });

        // Trigger streak update
        setStreak(st => {
          const next = st + 1;
          if (next % 5 === 0) {
            setMultiplier(m => Math.min(4, m + 1));
            setFeedback({ 
              text: `STREAK x${next}! MULTIPLIER UP`, 
              color: 'text-purple-400 font-bold', 
              id: Date.now() 
            });
          } else {
            setFeedback({ text: 'IDEALNIE!', color: 'text-emerald-400', id: Date.now() });
          }
          return next;
        });

        return { ...t, isHit: true };
      }
      return t;
    }));

  }, [activeNote, isPlaying, multiplier, highScore]);

  // Main Game Animation Loop
  useEffect(() => {
    if (!isPlaying) return;

    let lastSpawn = 0;

    const gameTick = (timestamp: number) => {
      // 1. Spawning system
      if (timestamp - lastSpawn > 1500) {
        // Collect notes that have mappings configured, otherwise use standard guitar string bases
        const potentialNotes = mappings.length > 0 
          ? mappings.map(m => m.targetNote || 'E2') 
          : ['E2', 'A2', 'D3', 'G3', 'B3'];
        
        const randomNote = potentialNotes[Math.floor(Math.random() * potentialNotes.length)];
        
        // Lane X calculation based on mappings or chromatic index
        const index = potentialNotes.indexOf(randomNote);
        const colPercent = potentialNotes.length > 1 
          ? (index / (potentialNotes.length - 1)) * 80 + 10 
          : 50;

        const newTarget: GameObject = {
          id: Math.random().toString(),
          x: colPercent,
          y: 0,
          speed: 1.1 + Math.random() * 0.8, // Speed offset
          note: randomNote,
          color: getNoteColor(randomNote),
          isHit: false
        };

        setTargets(prev => [...prev, newTarget]);
        lastSpawn = timestamp;
      }

      // 2. Physics & updates
      setTargets(prev => {
        let missedCount = 0;
        const updated = prev.map(t => {
          return { ...t, y: t.y + t.speed };
        }).filter(t => {
          // If a note slips through unhit, break streak
          if (!t.isHit && t.y > 96) {
            missedCount++;
            return false;
          }
          return t.y <= 100;
        });

        if (missedCount > 0) {
          setStreak(0);
          setMultiplier(1);
          setFeedback({ text: 'PUDŁO!', color: 'text-rose-500', id: Date.now() });
        }

        return updated;
      });

      gameLoopRef.current = requestAnimationFrame(gameTick);
    };

    gameLoopRef.current = requestAnimationFrame(gameTick);

    return () => {
      if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
    };
  }, [isPlaying, mappings]);

  return (
    <div id="playground-game" className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden shadow-xl">
      {/* Top Banner Control Console */}
      <div className="px-6 py-4 bg-neutral-950 border-b border-neutral-800 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Gamepad className="w-5 h-5 text-emerald-400" />
          <div>
            <h3 className="font-sans font-bold text-neutral-100 text-sm">
              Guitar Rhythm-Tester Arcade
            </h3>
            <p className="text-xs text-neutral-400 font-mono">
              Zagraj odpowiedni dźwięk na gitarze, gdy przechodzi przez strefę nacisku!
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {isPlaying ? (
            <button
              onClick={stopGame}
              className="bg-neutral-800 hover:bg-neutral-700 font-sans font-medium px-4 py-1.5 rounded-lg text-xs cursor-pointer text-neutral-300 transition-colors"
            >
              Zatrzymaj
            </button>
          ) : (
            <button
              onClick={startGame}
              className="bg-emerald-600 hover:bg-emerald-500 font-sans font-semibold px-4 py-1.5 rounded-lg text-xs cursor-pointer text-white flex items-center gap-1.5 transition-colors shadow-lg shadow-emerald-950/40"
            >
              <Play size={13} fill="currentColor" /> Start Gry
            </button>
          )}
        </div>
      </div>

      {/* Main Game Screen Portal */}
      <div className="relative h-[24rem] bg-neutral-950 flex flex-col justify-between overflow-hidden group select-none">
        
        {/* Background Grid Pattern (Cyberpunk Lanes) */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom,rgba(16,185,129,0.06),transparent)] pointer-events-none" />
        <div className="absolute inset-0 grid grid-cols-6 border-x border-neutral-900/60 pointer-events-none">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="border-r border-neutral-900/40" />
          ))}
        </div>

        {/* Floating Game Targets */}
        {isPlaying ? (
          targets.map(t => (
            <div
              key={t.id}
              className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center justify-center transition-all duration-75`}
              style={{
                left: `${t.x}%`,
                top: `${t.y}%`
              }}
            >
              {t.isHit ? (
                // Exploding spark effect
                <div className="relative flex items-center justify-center">
                  <div className="absolute w-12 h-12 rounded-full border-2 border-emerald-400 animate-ping opacity-0" />
                  <Sparkles className="text-emerald-300 animate-bounce" size={20} />
                </div>
              ) : (
                // Intact floating orb
                <div className={`relative flex flex-col items-center`}>
                  <div className={`w-8 h-8 rounded-full bg-gradient-to-br ${t.color} text-[10px] font-mono font-bold text-white flex items-center justify-center shadow-lg border border-white/20 animate-pulse`}>
                    {t.note}
                  </div>
                  {/* Guideline lane drop */}
                  <div className="w-[1px] h-32 bg-gradient-to-b from-neutral-800 to-transparent absolute top-8 pointer-events-none opacity-40" />
                </div>
              )}
            </div>
          ))
        ) : (
          /* Idle/Overlay Screen */
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-neutral-950/80 backdrop-blur-[2px] z-10 transition-opacity">
            <Award className="w-12 h-12 text-emerald-500/80 mb-3 animate-bounce" />
            <h4 className="font-sans font-bold text-neutral-200 text-base">
              Gotowy rozgrzać struny?
            </h4>
            <p className="max-w-md text-xs text-neutral-400 mt-1 leading-relaxed">
              Utwórz mapowania klawiszy poniżej, a następnie kliknij <strong>Start</strong>. Śledź nuty spadające w dół ekranu i zagraj je na swojej gitarze dokładnie wtedy, gdy wejdą w dolne kółka celownicze! Idealne do testu kalibracji szumów.
            </p>
            <button
              onClick={startGame}
              className="mt-4 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 px-4 py-2 rounded-lg text-xs font-semibold text-neutral-200 cursor-pointer transition-colors"
            >
              Uruchom Test Opóźnienia
            </button>
          </div>
        )}

        {/* Dashboard floating panels (Score & Streaks) */}
        <div className="absolute top-4 left-4 right-4 flex justify-between pointer-events-none z-10">
          {/* Score Counter */}
          <div className="bg-neutral-900/95 border border-neutral-800/80 rounded-lg py-2 px-3 flex items-center gap-3 backdrop-blur shadow-md">
            <div>
              <p className="text-[9px] font-mono text-neutral-500 uppercase tracking-wider">Wynik</p>
              <p className="text-lg font-mono font-bold text-neutral-100 tabular-nums">{score}</p>
            </div>
            {streak > 0 && (
              <div className="border-l border-neutral-800 pl-3">
                <p className="text-[9px] font-mono text-neutral-500 uppercase tracking-wider">Mnożnik</p>
                <p className="text-emerald-400 font-mono font-bold">x{multiplier}</p>
              </div>
            )}
          </div>

          {/* Highscore Track */}
          <div className="bg-neutral-900/95 border border-neutral-800/80 rounded-lg py-2 px-3 text-right backdrop-blur shadow-md">
            <p className="text-[9px] font-mono text-neutral-500 uppercase tracking-wider">Najlepszy Wynik</p>
            <p className="text-sm font-mono font-semibold text-neutral-200 tabular-nums">{highScore}</p>
          </div>
        </div>

        {/* Real-time Game Feedback popping up */}
        {feedback && (
          <div 
            key={feedback.id}
            className={`absolute top-20 left-1/2 -translate-x-1/2 text-center text-xs font-mono tracking-widest uppercase animate-fade-out font-bold ${feedback.color} z-10 pointer-events-none`}
            style={{
              animation: 'fadeOut 0.8s ease-in-out forwards'
            }}
          >
            {feedback.text}
          </div>
        )}

        {/* -------------------- TARGET PRESS BAR (HIT ZONE at y=80%) -------------------- */}
        <div className="relative h-14 bg-neutral-900/40 border-t border-neutral-800 flex items-center justify-around px-8 mt-auto z-10">
          <div className="absolute inset-0 bg-gradient-to-t from-neutral-950/80 to-transparent pointer-events-none" />
          
          {/* Mapped notes targets triggers on bottom bar */}
          {mappings.length > 0 ? (
            mappings.map(m => {
              const matchesPlayed = activeNote === m.targetNote;
              return (
                <div 
                  key={m.id} 
                  className={`flex flex-col items-center gap-1 transition-all duration-75 ${
                    matchesPlayed ? 'scale-110' : ''
                  }`}
                >
                  <div 
                    className={`w-9 h-9 rounded-full border-2 flex items-center justify-center font-mono font-bold text-xs uppercase transition-all ${
                      matchesPlayed
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.6)]'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-500'
                    }`}
                  >
                    {m.targetNote}
                  </div>
                  <span className={`text-[9px] font-mono tracking-tighter ${matchesPlayed ? 'text-emerald-400' : 'text-neutral-500'}`}>
                    k: {displayKeyLabel(m.keyboardKey)}
                  </span>
                </div>
              );
            })
          ) : (
            // Default targets if no custom maps configured yet
            ['E2', 'A2', 'D3', 'G3', 'B3'].map((n) => {
              const matchesPlayed = activeNote === n;
              return (
                <div key={n} className="flex flex-col items-center">
                  <div 
                    className={`w-9 h-9 rounded-full border-2 flex items-center justify-center font-mono font-bold text-xs transition-all ${
                      matchesPlayed
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.4)]'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-500'
                    }`}
                  >
                    {n}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
      
    </div>
  );
}
