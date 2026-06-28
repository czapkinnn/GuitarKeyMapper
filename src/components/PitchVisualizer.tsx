/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef } from 'react';
import { Volume2, Activity, Play, Zap } from 'lucide-react';
import { getClosestGuitarString } from '../utils/audioProcessor';

interface PitchVisualizerProps {
  noteName: string;
  frequency: number;
  centsOff: number;
  volume: number;
  noiseGate: number;
  audioBuffer: Float32Array;
  isActive: boolean;
}

export default function PitchVisualizer({
  noteName,
  frequency,
  centsOff,
  volume,
  noiseGate,
  audioBuffer,
  isActive
}: PitchVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Render Oscilloscope wave on the canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationId: number;

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      const width = canvas.width;
      const height = canvas.height;
      
      // Draw background noise gate boundary
      const noiseGateYTop = height / 2 - (noiseGate * height * 1.5);
      const noiseGateYBottom = height / 2 + (noiseGate * height * 1.5);
      
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.08)'; // soft red
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, noiseGateYTop);
      ctx.lineTo(width, noiseGateYTop);
      ctx.moveTo(0, noiseGateYBottom);
      ctx.lineTo(width, noiseGateYBottom);
      ctx.stroke();

      // Draw horizontal baseline center
      ctx.strokeStyle = 'rgba(63, 63, 70, 0.4)'; // zinc-700
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();

      // Compute display bounds
      if (!isActive || volume < 1e-4) {
        // Flatline
        ctx.strokeStyle = 'rgba(163, 163, 163, 0.2)'; // Zinc-400 weak
        ctx.beginPath();
        ctx.moveTo(0, height / 2);
        ctx.lineTo(width, height / 2);
        ctx.stroke();
      } else {
        // Draw the waveform
        ctx.strokeStyle = volume > noiseGate ? '#10b981' : '#f59e0b'; // Emerald if above noise gate, amber if below
        ctx.lineWidth = 2.5;
        ctx.lineJoin = 'round';
        ctx.beginPath();

        const sliceWidth = width / audioBuffer.length;
        let x = 0;

        for (let i = 0; i < audioBuffer.length; i++) {
          // Boost scale for visual amplitude representation
          const v = audioBuffer[i] * 2.0; 
          const y = (v * (height / 2)) + (height / 2);

          if (i === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }

          x += sliceWidth;
        }

        ctx.lineTo(width, height / 2);
        ctx.stroke();
      }

      animationId = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      cancelAnimationFrame(animationId);
    };
  }, [audioBuffer, noiseGate, volume, isActive]);

  // Determine closest string for guitarists tuning reference
  const closestString = frequency > 0 ? getClosestGuitarString(frequency) : null;
  const isPerfectTone = Math.abs(centsOff) <= 4 && frequency > 0;

  return (
    <div id="pitch-visualizer" className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 shadow-xl flex flex-col md:grid md:grid-cols-12 gap-6">
      
      {/* Left Box: Active Note & Meter (8 cols) */}
      <div className="md:col-span-7 flex flex-col justify-between space-y-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Zap className={`w-4 h-4 ${isActive ? 'text-emerald-400 animate-pulse' : 'text-neutral-500'}`} />
            <h3 className="font-sans font-semibold text-neutral-400 uppercase tracking-wider text-xs">
              Detektor Dźwięku i Tuner
            </h3>
          </div>
          
          <div className="flex items-baseline gap-4 mt-3">
            <div className="text-6xl font-sans font-bold tracking-tighter text-neutral-100 font-mono w-28 tabular-nums">
              {frequency > 0 ? noteName : '--'}
            </div>
            
            <div className="space-y-1">
              <div className="text-sm font-sans font-medium text-neutral-300">
                {frequency > 0 ? `${frequency.toFixed(2)} Hz` : 'Cisza / Brak dźwięku'}
              </div>
              <div className="text-xs font-mono text-neutral-500 uppercase tracking-widest">
                {frequency > 0 ? (
                  centsOff === 0 ? 'Idealnie w tonie' : 
                  centsOff > 0 ? `Za wysoko (+${Math.round(centsOff)} cnt)` : 
                  `Za nisko (${Math.round(centsOff)} cnt)`
                ) : 'Czekam na dźwięk...'}
              </div>
            </div>
          </div>
        </div>

        {/* Analog Tuner Dial */}
        <div className="space-y-2">
          <div className="flex justify-between text-[11px] font-mono text-neutral-500 uppercase px-1">
            <span>FLAT (-50c)</span>
            <span className={isPerfectTone ? 'text-emerald-400 font-bold' : ''}>W STROJU</span>
            <span>SHARP (+50c)</span>
          </div>

          {/* Semicircular or horizontal needle tracker */}
          <div className="relative h-6 bg-neutral-950 rounded-full border border-neutral-800 p-0.5 overflow-hidden flex items-center">
            {/* Fine division marks */}
            {[...Array(11)].map((_, i) => (
              <div 
                key={i} 
                className={`absolute top-0 bottom-0 w-[1px] ${
                  i === 5 ? 'h-full bg-emerald-500/20 w-[2px]' : 'h-1/2 bg-neutral-800'
                }`}
                style={{ left: `${i * 10}%` }}
              />
            ))}

            {/* Glowing target zone */}
            <div className="absolute top-0 bottom-0 left-[45%] right-[45%] bg-emerald-500/10 border-x border-emerald-500/10" />

            {/* Dial Needle */}
            {frequency > 0 && (
              <div 
                className={`absolute top-0 bottom-0 w-1 rounded-full transition-all duration-75 ${
                  isPerfectTone 
                    ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]' 
                    : 'bg-amber-400'
                }`}
                style={{ 
                  left: `${50 + (centsOff / 50) * 50}%`,
                  transform: 'translateX(-50%)'
                }}
              />
            )}
          </div>
        </div>

        {/* Guitars strings guide */}
        <div className="bg-neutral-950/50 rounded-lg p-3 border border-neutral-800/60 flex items-center justify-between text-xs h-[42px] transition-all duration-300">
          {closestString && frequency > 0 ? (
            <>
              <span className="text-neutral-400">Najbliższa struna / ton referencyjny:</span>
              <span className="font-mono text-emerald-400 font-semibold uppercase">
                {closestString.label} ({closestString.baseNote} - {closestString.baseFreq}Hz)
              </span>
            </>
          ) : (
            <span className="text-neutral-500 italic">Czekam na dźwięk do porównania ze struną...</span>
          )}
        </div>
      </div>

      {/* Right Box: LIVE Oscilloscope Waves (5 cols) */}
      <div className="md:col-span-5 flex flex-col space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-neutral-400 uppercase tracking-wider flex items-center gap-1.5 font-sans">
            <Activity size={14} className="text-neutral-500" />
            Amplituda i Kształt Fali
          </span>
          <span className="text-[10px] font-mono bg-neutral-950 px-2 py-0.5 rounded border border-neutral-800 text-neutral-500 uppercase">
            Niskie Opóźnienie
          </span>
        </div>

        <div className="relative aspect-[16/10] bg-neutral-950 rounded-lg border border-neutral-800 overflow-hidden">
          <canvas 
            ref={canvasRef} 
            className="w-full h-full block" 
            width={320} 
            height={200}
          />
        </div>

        {/* Sensitivity & Volume indicators */}
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] font-mono text-neutral-500">
            <span className="flex items-center gap-1">
              <Volume2 size={12} /> RMS: {volume.toFixed(4)}
            </span>
            <span>Bramka Szumu: {noiseGate.toFixed(3)}</span>
          </div>
          <div className="h-1.5 bg-neutral-950 rounded-full border border-neutral-800/80 overflow-hidden">
            <div 
              className={`h-full rounded-full transition-all duration-75 ${
                volume > noiseGate 
                  ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.4)]' 
                  : 'bg-neutral-700'
              }`}
              style={{ width: `${Math.min(100, (volume / 0.1) * 100)}%` }}
            />
          </div>
        </div>
      </div>
      
    </div>
  );
}
