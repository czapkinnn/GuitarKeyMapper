# -*- coding: utf-8 -*-
"""
Guitar Key Mapper - Local Python Bridge
Real-time Websocket connection receiving pitch-triggers from the browser
and translating them into physical, OS-level, simulated keyboard presses.

Prerequisites:
    pip install pynput websockets

Usage:
    python guitar_bridge.py
"""

import asyncio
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
            print("\n[ERROR] Brak potrzebnych bibliotek do emulacji klawiatury!")
            print("Zainstaluj wymagane pakiety wpisując w terminalu:")
            print("  pip install pynput websockets")
            print("lub alternatywnie:")
            print("  pip install pyautogui websockets")
            print("A następnie uruchom ten skrypt ponownie omijając błędy.\n")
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
    # We inspect safely to locate the request headers dictionary or object.
    headers = None
    for arg in args:
        if hasattr(arg, "headers"):  # This is a Request object in newer websockets versions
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

        # If it's a standard WebSocket handshake upgrade, let websockets library handle it dynamically
        if "upgrade" in conn_val or "websocket" in upgrade_val:
            return None
            
        # If it's a web browser / HTTP poll, return a success status body
        return (
            http.HTTPStatus.OK,
            [
                ("Content-Type", "text/plain; charset=utf-8"),
                ("Access-Control-Allow-Origin", "*"),
                ("Access-Control-Allow-Headers", "*"),
                ("Access-Control-Allow-Methods", "GET, OPTIONS, POST")
            ],
            b"Guitar Key Mapper Python Bridge is active and listening!\nPlease connect using WebSockets (ws://127.0.0.1:8765)."
        )
    except Exception:
        # Prevent any crash during connection parsing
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
    asyncio.run(main())
