/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Terminal, Copy, Check, ChevronDown, ChevronUp, Link, Compass, Activity, Play } from 'lucide-react';

interface LocalBridgeGuideProps {
  wsConnected: boolean;
  wsUrl: string;
}

export const pythonBridgeCode = `import asyncio
import websockets
import json
import sys
import http
import logging

# Silence verbose websocket handshakes and connection logs to prevent clogging stdout with tracebacks
logging.getLogger('websockets').setLevel(logging.ERROR)

print("=========================================")
print(" Guitar Key Mapper - Local Python Bridge")
print("=========================================")

# Try to import pynput (recommended for low-latency games and emulators)
try:
    from pynput.keyboard import Key, Controller
    keyboard = Controller()
    key_bridge_type = "pynput"
    print("[INIT] Sukces: Zaimportowano bibliotekę 'pynput'.")
except ImportError:
    try:
        import keyboard as kb_module
        key_bridge_type = "keyboard"
        print("[INIT] Sukces: Zaimportowano bibliotekę 'keyboard'.")
    except ImportError:
        try:
            import pyautogui
            key_bridge_type = "pyautogui"
            pyautogui.FAILSAFE = False
            print("[INIT] Sukces: Zaimportowano bibliotekę 'pyautogui'.")
        except ImportError:
            print("\\n[ERROR] Brak potrzebnych bibliotek do emulacji klawiatury!")
            print("Zainstaluj wymagane paczki wpisując w terminalu:")
            print("  pip install pynput websockets")
            print("lub alternatywnie:")
            print("  pip install pyautogui websockets")
            print("A następnie uruchom ten skrypt ponownie.\\n")
            sys.exit(1)

# Helper map to click physical keys via Python controllers
def press_key_impl(key_str):
    try:
        if key_bridge_type == "pynput":
            key_obj = get_pynput_key(key_str)
            keyboard.press(key_obj)
        elif key_bridge_type == "keyboard":
            kb_module.press(key_str.lower())
        elif key_bridge_type == "pyautogui":
            pyautogui.keyDown(map_pyautogui_key(key_str))
        print(f"[ACTION] Wciśnięty: {key_str}")
    except Exception as e:
        print(f"[ERROR] Błąd wciśnięcia {key_str}: {e}")

def release_key_impl(key_str):
    try:
        if key_bridge_type == "pynput":
            key_obj = get_pynput_key(key_str)
            keyboard.release(key_obj)
        elif key_bridge_type == "keyboard":
            kb_module.release(key_str.lower())
        elif key_bridge_type == "pyautogui":
            pyautogui.keyUp(map_pyautogui_key(key_str))
        print(f"[ACTION] Zwolniony: {key_str}")
    except Exception as e:
        print(f"[ERROR] Błąd zwolnienia {key_str}: {e}")

def get_pynput_key(key_str):
    mapping = {
        "arrowup": Key.up,
        "arrowdown": Key.down,
        "arrowleft": Key.left,
        "arrowright": Key.right,
        "space": Key.space,
        "spacebar": Key.space,
        "enter": Key.enter,
        "shift": Key.shift,
        "ctrl": Key.ctrl,
        "alt": Key.alt,
        "esc": Key.esc,
        "tab": Key.tab,
        "w": "w", "s": "s", "a": "a", "d": "d",
        "z": "z", "x": "x", "c": "c", "v": "v",
        "j": "j", "k": "k", "l": "l", "i": "i"
    }
    k_lower = key_str.lower()
    if k_lower in mapping:
        return mapping[k_lower]
    return k_lower

def map_pyautogui_key(key_str):
    mapping = {
        "arrowup": "up",
        "arrowdown": "down",
        "arrowleft": "left",
        "arrowright": "right",
        "space": "space",
        "spacebar": "space",
        "enter": "enter",
    }
    k_lower = key_str.lower()
    return mapping.get(k_lower, k_lower)

async def handler(websocket):
    print(f"[STAT] Połączono z przeglądarką z adresu: {websocket.remote_address}")
    active_keys = set()
    try:
        async for message in websocket:
            try:
                data = json.loads(message)
                action = data.get("action")
                key = data.get("key")
                
                if action == "press":
                    press_key_impl(key)
                    active_keys.add(key)
                elif action == "release":
                    release_key_impl(key)
                    active_keys.discard(key)
                elif action == "clear":
                    for k in list(active_keys):
                        release_key_impl(k)
                    active_keys.clear()
            except Exception as e:
                print(f"[ERROR] przetwarzanie: {e}")
    except websockets.exceptions.ConnectionClosed:
         print("[STAT] Połączenie z przeglądarką zamknięte.")
    finally:
        # Safety reset to avoid stuck key syndrome when connection drops
        for k in list(active_keys):
            release_key_impl(k)
        active_keys.clear()

async def process_request(*args, **kwargs):
    # args can be (path, headers) in old websockets, or (connection, request) in newer websockets.
    headers = None
    for arg in args:
        if hasattr(arg, "headers"):
            headers = arg.headers
            break
        if hasattr(arg, "get") or hasattr(arg, "get_all"):
            headers = arg
            break
            
    if headers is None:
        return None
        
    try:
        conn_val = ""
        upgrade_val = ""
        
        if hasattr(headers, "get_all"):
            conn_val = "".join(headers.get_all("Connection") or []).lower()
            upgrade_val = "".join(headers.get_all("Upgrade") or []).lower()
        elif hasattr(headers, "get"):
            conn_val = str(headers.get("Connection", "")).lower()
            upgrade_val = str(headers.get("Upgrade", "")).lower()
        elif hasattr(headers, "__getitem__"):
            conn_val = str(headers["Connection"]).lower() if "Connection" in headers else ""
            upgrade_val = str(headers["Upgrade"]).lower() if "Upgrade" in headers else ""

        if "upgrade" in conn_val or "websocket" in upgrade_val:
            return None
            
        return (
            http.HTTPStatus.OK,
            [
                ("Content-Type", "text/plain; charset=utf-8"),
                ("Access-Control-Allow-Origin", "*"),
                ("Access-Control-Allow-Headers", "*"),
                ("Access-Control-Allow-Methods", "GET, OPTIONS, POST")
            ],
            b"Guitar Key Mapper Python Bridge is active and listening!\\nPlease connect using WebSockets (ws://127.0.0.1:8765)."
        )
    except Exception:
        return None

async def main():
    print("[STAT] Uruchamianie serwera na ws://127.0.0.1:8765...")
    try:
        async with websockets.serve(handler, "127.0.0.1", 8765, process_request=process_request):
            print("[SUKCES] Serwer aktywny! Odegraj dźwięki w aplikacji webowej do emulacji klawiszy.")
            await asyncio.Future()  # Keep running indefinitely
    except Exception as e:
        print(f"[BŁĄD] Serwer napotkał problem: {e}")
        print("Upewnij się, że port 8765 nie jest zajęty.")

if __name__ == '__main__':
    asyncio.run(main())`;

export default function LocalBridgeGuide({ wsConnected, wsUrl }: LocalBridgeGuideProps) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(true);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(pythonBridgeCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Copy failed', err);
    }
  };

  return (
    <div id="local-bridge-guide" className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden shadow-2xl transition-all duration-300">
      <div 
        className="px-6 py-4 bg-neutral-950 border-b border-neutral-800 flex items-center justify-between cursor-pointer select-none"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-center gap-3">
          <div className={`w-3 h-3 rounded-full animate-pulse ${wsConnected ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]' : 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]'}`} />
          <div>
            <h3 className="font-sans font-medium text-neutral-100 text-sm">
              Połączenie Lokalnej Emulacji (Python Bridge)
            </h3>
            <p className="text-xs text-neutral-400 font-mono">
              Status: {wsConnected ? `POŁĄCZONO • ${wsUrl}` : 'OCZEKIWANIE NA SERWER LOKALNY'}
            </p>
          </div>
        </div>
        <div className="text-neutral-400 hover:text-neutral-200">
          {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </div>
      </div>

      {expanded && (
        <div className="p-6 font-sans text-sm text-neutral-300 space-y-5">
          <p className="text-neutral-400">
            Ponieważ przeglądarki ze względów bezpieczeństwa nie mogą symulować naciśnięć klawiszy systemowych w innych programach (np. w emulatorach gier pads/gamepady), stworzyliśmy **ultralekki, bezoporowy skrypt przekaźnikowy Python**. Skrypt odbiera sygnały w czasie rzeczywistym z tej witryny z zerowym opóźnieniem (<small className="font-mono text-emerald-400">~1ms</small>) i wciska fizyczne klawisze.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-neutral-950/60 p-4 rounded-lg border border-neutral-800/80 flex flex-col justify-between">
              <div>
                <span className="text-xs font-semibold text-emerald-400 font-mono uppercase bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-900/50">Krok 1</span>
                <h4 className="font-semibold text-neutral-200 mt-2">Zainstaluj biblioteki</h4>
                <p className="text-xs text-neutral-400 mt-1">Otwórz terminal na komputerze i wklej komendę instalującą pakiety:</p>
              </div>
              <div className="mt-3 bg-neutral-900 p-2 rounded text-xs font-mono select-all text-neutral-300 border border-neutral-800 break-all">
                pip install pynput websockets
              </div>
            </div>

            <div className="bg-neutral-950/60 p-4 rounded-lg border border-neutral-800/80 flex flex-col justify-between">
              <div>
                <span className="text-xs font-semibold text-emerald-400 font-mono uppercase bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-900/50">Krok 2</span>
                <h4 className="font-semibold text-neutral-200 mt-2">Utwórz skrypt</h4>
                <p className="text-xs text-neutral-400 mt-1">Stwórz na pulpicie plik o nazwie <code className="text-emerald-400 font-mono">guitar_bridge.py</code> i skopiuj do niego kod znajdujący się obok.</p>
              </div>
              <button 
                onClick={handleCopy}
                className="mt-3 w-full bg-neutral-800 hover:bg-neutral-700 active:bg-neutral-600 px-3 py-1.5 rounded text-xs font-mono font-medium text-neutral-200 flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                {copied ? 'Skopiowano!' : 'Kopiuj kod skryptu'}
              </button>
            </div>

            <div className="bg-neutral-950/60 p-4 rounded-lg border border-neutral-800/80 flex flex-col justify-between">
              <div>
                <span className="text-xs font-semibold text-emerald-400 font-mono uppercase bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-900/50">Krok 3</span>
                <h4 className="font-semibold text-neutral-200 mt-2">Uruchom serwer</h4>
                <p className="text-xs text-neutral-400 mt-1">Uruchom stworzony skrypt w terminalu:</p>
              </div>
              <div className="mt-3 bg-neutral-900 p-2 rounded text-xs font-mono select-all text-neutral-300 border border-neutral-800">
                python guitar_bridge.py
              </div>
            </div>
          </div>

          <div className="space-y-2 mt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-neutral-400 flex items-center gap-1">
                <Terminal size={14} /> KOD SKRYPTU (GUITAR_BRIDGE.PY)
              </span>
              <button 
                onClick={handleCopy}
                className="text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer transition-colors"
                title="Kopiuj cały kod"
              >
                {copied ? <Check size={12} /> : <Copy size={12} />}
                {copied ? 'Skopiowano!' : 'Kopiuj'}
              </button>
            </div>
            <div className="bg-neutral-950 rounded-lg p-4 font-mono text-xs overflow-x-auto max-h-60 border border-neutral-800 text-neutral-400 scrollbar-thin scrollbar-thumb-neutral-800 scrollbar-track-transparent">
              <pre>{pythonBridgeCode}</pre>
            </div>
          </div>

          <div className="bg-neutral-950/40 p-4 rounded-lg border border-neutral-800/50 text-xs leading-relaxed text-neutral-400">
            <h5 className="font-semibold text-neutral-300 mb-1 flex items-center gap-1.5">
              <Compass size={14} className="text-emerald-500" />
              Dlaczego Python Bridge jest genialny dla emulacji padów?
            </h5>
            Programy emulujące gamepady z klawiatury (takie jak <strong className="text-neutral-200">AntiMicroX</strong>, <strong className="text-neutral-205">VJoy</strong>, <strong className="text-neutral-200">X360CE</strong> lub wbudowane silniki w grach/systemach RetroArch) idealnie odczytują sygnały symulowane przez systemową bibliotekę <code className="text-emerald-400">pynput</code>, ponieważ przesyła ona klawisze bezpośrednio na poziomie sterowników OS. Zapewnia to natychmiastowe działanie bezzwłocznie po zagraniu dźwięku na instrumencie.
          </div>
        </div>
      )}
    </div>
  );
}
