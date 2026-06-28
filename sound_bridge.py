# -*- coding: utf-8 -*-
"""
Sound Key Mapper - Local Python Bridge
Real-time Websocket connection receiving pitch-triggers from the browser
and translating them into physical, OS-level, simulated keyboard presses and mouse movements.

Prerequisites:
    pip install pynput websockets
"""

import asyncio
import websockets
import json
import sys
import http
import logging
import platform

# Silence verbose websocket handshakes and connection logs to prevent clogging stdout with tracebacks
logging.basicConfig(level=logging.CRITICAL)
logging.getLogger('websockets').setLevel(logging.CRITICAL)
logging.getLogger('websockets.server').setLevel(logging.CRITICAL)
logging.getLogger('websockets.protocol').setLevel(logging.CRITICAL)

print("=====================================================================")
print("             Sound Key Mapper - Local Python Bridge")
print("=====================================================================")
print("💡 PORADY DLA GRACZY PC (np. World of Tanks, Gothic, itp.):")
print("  1. URUCHOM TEN TERMINAL / SKRYPT JAKO ADMINISTRATOR!")
print("     System Windows blokuje symulację wciśnięć i ruchów w grach uruchomionych")
print("     z uprawnieniami Admina (np. przez Steam) lub na pełnym ekranie.")
print("  2. Uruchom grę w oknie lub w 'Oknie bez ramek' (Borderless Window).")
print("  3. Skrypt zawiera teraz zaawansowaną emulację sprzętową myszy (Win32 SendInput),")
print("     która pozwala na bezproblemowe obracanie kamery w grach 3D (np. World of Tanks).")
print("=====================================================================")

# Check operating system
is_windows = platform.system() == "Windows"

# Advanced Win32 Hardware-level Mouse Input Simulation (for 3D games camera support)
if is_windows:
    import ctypes
    PUL = ctypes.POINTER(ctypes.c_ulong)
    
    class MouseInput(ctypes.Structure):
        _fields_ = [
            ("dx", ctypes.c_long),
            ("dy", ctypes.c_long),
            ("mouseData", ctypes.c_ulong),
            ("dwFlags", ctypes.c_ulong),
            ("time", ctypes.c_ulong),
            ("dwExtraInfo", PUL)
        ]
        
    class KeyBdInput(ctypes.Structure):
        _fields_ = [
            ("wVk", ctypes.c_ushort),
            ("wScan", ctypes.c_ushort),
            ("dwFlags", ctypes.c_ulong),
            ("time", ctypes.c_ulong),
            ("dwExtraInfo", PUL)
        ]
        
    class HardwareInput(ctypes.Structure):
        _fields_ = [
            ("uMsg", ctypes.c_ulong),
            ("wParamL", ctypes.c_short),
            ("wParamH", ctypes.c_ushort)
        ]
        
    class Input_I(ctypes.Union):
        _fields_ = [
            ("ki", KeyBdInput),
            ("mi", MouseInput),
            ("hi", HardwareInput)
        ]
        
    class Input(ctypes.Structure):
        _fields_ = [
            ("type", ctypes.c_ulong),
            ("ii", Input_I)
        ]
        
    INPUT_MOUSE = 0
    MOUSEEVENTF_MOVE = 0x0001
    MOUSEEVENTF_LEFTDOWN = 0x0002
    MOUSEEVENTF_LEFTUP = 0x0004
    MOUSEEVENTF_RIGHTDOWN = 0x0008
    MOUSEEVENTF_RIGHTUP = 0x0010
    MOUSEEVENTF_MIDDLEDOWN = 0x0020
    MOUSEEVENTF_MIDDLEUP = 0x0040
    MOUSEEVENTF_WHEEL = 0x0800
    
    def win32_move_mouse_relative(dx, dy):
        """ Sends a low-level hardware relative mouse movement packet. """
        extra = ctypes.c_ulong(0)
        ii_ = Input_I()
        ii_.mi = MouseInput(int(dx), int(dy), 0, MOUSEEVENTF_MOVE, 0, ctypes.pointer(extra))
        x = Input(ctypes.c_ulong(INPUT_MOUSE), ii_)
        ctypes.windll.user32.SendInput(1, ctypes.pointer(x), ctypes.sizeof(x))

    def win32_scroll_mouse(dy):
        """ Sends a vertical scroll event. dy > 0 is up, dy < 0 is down. """
        extra = ctypes.c_ulong(0)
        ii_ = Input_I()
        wheel_amt = int(dy * 120)
        ii_.mi = MouseInput(0, 0, ctypes.c_ulong(wheel_amt).value, MOUSEEVENTF_WHEEL, 0, ctypes.pointer(extra))
        x = Input(ctypes.c_ulong(INPUT_MOUSE), ii_)
        ctypes.windll.user32.SendInput(1, ctypes.pointer(x), ctypes.sizeof(x))

    def win32_mouse_button(flags):
        """ Sends a mouse button down or up event. """
        extra = ctypes.c_ulong(0)
        ii_ = Input_I()
        ii_.mi = MouseInput(0, 0, 0, flags, 0, ctypes.pointer(extra))
        x = Input(ctypes.c_ulong(INPUT_MOUSE), ii_)
        ctypes.windll.user32.SendInput(1, ctypes.pointer(x), ctypes.sizeof(x))

# Try to import pynput (recommended for low-latency games and emulators)
try:
    from pynput.keyboard import Key, Controller as KeyboardController
    from pynput.mouse import Controller as MouseController
    keyboard = KeyboardController()
    mouse = MouseController()
    key_bridge_type = "pynput"
    print("[INIT] Sukces: Zaimportowano bibliotekę 'pynput' (klawiatura i mysz).")
except ImportError:
    try:
        import keyboard as kb_module
        key_bridge_type = "keyboard"
        print("[INIT] Sukces: Zaimportowano bibliotekę 'keyboard'.")
    except ImportError:
        pass
    
    try:
        import pyautogui
        pyautogui.FAILSAFE = False
        if 'key_bridge_type' not in locals() and 'key_bridge_type' not in globals():
            key_bridge_type = "pyautogui"
        print("[INIT] Zaimportowano 'pyautogui' do obsługi myszy/klawiatury.")
    except ImportError:
        if 'key_bridge_type' not in locals() and 'key_bridge_type' not in globals():
            print("\n[ERROR] Brak potrzebnych bibliotek do emulacji klawiatury/myszy!")
            print("Zainstaluj wymagane pakiety wpisując w terminalu:")
            print("  pip install pynput websockets")
            print("lub alternatywnie:")
            print("  pip install pyautogui websockets")
            sys.exit(1)

# Helper map to click physical keys via Python controllers
def press_key_impl(key_str):
    try:
        keys = key_str.split("+") if "+" in key_str else [key_str]
        for k in keys:
            k_trimmed = k.strip()
            if k_trimmed == "" or k_trimmed == " ":
                k_trimmed = "space"
            try:
                if key_bridge_type == "pynput":
                    key_obj = get_pynput_key(k_trimmed)
                    keyboard.press(key_obj)
                elif key_bridge_type == "keyboard":
                    kb_module.press(k_trimmed.lower())
                elif key_bridge_type == "pyautogui":
                    pyautogui.keyDown(map_pyautogui_key(k_trimmed))
            except Exception as single_err:
                print(f"[ERROR] Błąd klawisza '{k_trimmed}': {single_err}")
        print(f"[ACTION] Wciśnięty: {key_str}")
    except Exception as e:
        print(f"[ERROR] Błąd wciśnięcia {key_str}: {e}")

def release_key_impl(key_str):
    try:
        keys = key_str.split("+") if "+" in key_str else [key_str]
        for k in reversed(keys):
            k_trimmed = k.strip()
            if k_trimmed == "" or k_trimmed == " ":
                k_trimmed = "space"
            try:
                if key_bridge_type == "pynput":
                    key_obj = get_pynput_key(k_trimmed)
                    keyboard.release(key_obj)
                elif key_bridge_type == "keyboard":
                    kb_module.release(k_trimmed.lower())
                elif key_bridge_type == "pyautogui":
                    pyautogui.keyUp(map_pyautogui_key(k_trimmed))
            except Exception as single_err:
                print(f"[ERROR] Błąd klawisza '{k_trimmed}': {single_err}")
        print(f"[ACTION] Zwolniony: {key_str}")
    except Exception as e:
        print(f"[ERROR] Błąd zwolnienia {key_str}: {e}")

def press_mouse_button_impl(button_str):
    """ button_str is 'left', 'right' or 'middle' """
    try:
        if is_windows:
            flags = {
                "left": MOUSEEVENTF_LEFTDOWN,
                "right": MOUSEEVENTF_RIGHTDOWN,
                "middle": MOUSEEVENTF_MIDDLEDOWN
            }
            if button_str in flags:
                win32_mouse_button(flags[button_str])
        elif key_bridge_type == "pynput" and 'mouse' in globals():
            from pynput.mouse import Button
            btn_obj = {
                "left": Button.left,
                "right": Button.right,
                "middle": Button.middle
            }.get(button_str)
            if btn_obj:
                mouse.press(btn_obj)
        else:
            import pyautogui
            pyautogui.mouseDown(button=button_str)
        print(f"[ACTION] Mysz wciśnięty przycisk: {button_str}")
    except Exception as e:
        print(f"[ERROR] Błąd wciśnięcia przycisku myszy {button_str}: {e}")

def release_mouse_button_impl(button_str):
    try:
        if is_windows:
            flags = {
                "left": MOUSEEVENTF_LEFTUP,
                "right": MOUSEEVENTF_RIGHTUP,
                "middle": MOUSEEVENTF_MIDDLEUP
            }
            if button_str in flags:
                win32_mouse_button(flags[button_str])
        elif key_bridge_type == "pynput" and 'mouse' in globals():
            from pynput.mouse import Button
            btn_obj = {
                "left": Button.left,
                "right": Button.right,
                "middle": Button.middle
            }.get(button_str)
            if btn_obj:
                mouse.release(btn_obj)
        else:
            import pyautogui
            pyautogui.mouseUp(button=button_str)
        print(f"[ACTION] Mysz zwolniony przycisk: {button_str}")
    except Exception as e:
        print(f"[ERROR] Błąd zwolnienia przycisku myszy {button_str}: {e}")

def scroll_mouse_impl(direction, amount=1):
    """ direction is 'up' or 'down' """
    dy = amount if direction == "up" else -amount
    try:
        if is_windows:
            win32_scroll_mouse(dy)
        elif key_bridge_type == "pynput" and 'mouse' in globals():
            mouse.scroll(0, dy)
        else:
            import pyautogui
            pyautogui.scroll(dy * 100)
        print(f"[ACTION] Scroll: {direction} (ilość: {amount})")
    except Exception as e:
        print(f"[ERROR] Błąd scrollowania {direction}: {e}")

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
        "escape": Key.esc,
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
        "shift": "shift",
        "ctrl": "ctrl",
        "alt": "alt",
        "esc": "escape",
        "escape": "escape",
    }
    k_lower = key_str.lower()
    return mapping.get(k_lower, k_lower)

async def handler(websocket):
    print(f"[STAT] Połączono z przeglądarką z adresu: {websocket.remote_address}")
    active_keys = set()
    active_mouse_directions = {} # e.g. {"up": 15}
    active_mouse_scroll = {} # e.g. {"up": 1}
 
    async def mouse_loop():
        try:
            while True:
                # 1. Mouse movement
                dx = 0
                dy = 0
                if "left" in active_mouse_directions:
                    dx -= active_mouse_directions["left"]
                if "right" in active_mouse_directions:
                    dx += active_mouse_directions["right"]
                if "up" in active_mouse_directions:
                    dy -= active_mouse_directions["up"]
                if "down" in active_mouse_directions:
                    dy += active_mouse_directions["down"]
                
                if dx != 0 or dy != 0:
                    try:
                        if is_windows:
                            # Advanced raw Win32 SendInput for absolute 3D game camera support
                            win32_move_mouse_relative(dx, dy)
                        elif 'mouse' in globals():
                            mouse.move(dx, dy)
                        else:
                            import pyautogui
                            pyautogui.moveRel(dx, dy)
                    except Exception as e:
                        # Fallback
                        try:
                            if 'mouse' in globals():
                                mouse.move(dx, dy)
                        except Exception:
                            pass

                # 2. Mouse scroll
                scroll_dy = 0
                if "up" in active_mouse_scroll:
                    scroll_dy += active_mouse_scroll["up"]
                if "down" in active_mouse_scroll:
                    scroll_dy -= active_mouse_scroll["down"]
                
                if scroll_dy != 0:
                    try:
                        if is_windows:
                            win32_scroll_mouse(scroll_dy)
                        elif key_bridge_type == "pynput" and 'mouse' in globals():
                            mouse.scroll(0, scroll_dy)
                        else:
                            import pyautogui
                            pyautogui.scroll(scroll_dy * 100)
                    except Exception:
                        pass

                await asyncio.sleep(0.01) # 100 FPS mouse and scroll updates
        except asyncio.CancelledError:
            pass
 
    mouse_task = asyncio.create_task(mouse_loop())
 
    try:
        async for message in websocket:
            try:
                data = json.loads(message)
                action = data.get("action")
                key = data.get("key")
                
                if action == "press":
                    if key in ["mouse_up", "mouse_down", "mouse_left", "mouse_right"]:
                        direction = key.replace("mouse_", "")
                        speed = data.get("speed", 15)
                        active_mouse_directions[direction] = speed
                        print(f"[ACTION] Myszka w ruch: {direction} (czułość/szybkość: {speed})")
                    elif key in ["mouse_scroll_up", "mouse_scroll_down"]:
                        direction = key.replace("mouse_scroll_", "")
                        speed = data.get("speed", 1)
                        # Immediate scroll tick on first trigger for perfect responsiveness
                        scroll_mouse_impl(direction, speed)
                        # Add to loop for continuous scrolling
                        active_mouse_scroll[direction] = speed
                        print(f"[ACTION] Scroll w ruch: {direction} (szybkość/ilość: {speed})")
                    elif key in ["mouse_click_left", "mouse_click_right", "mouse_click_middle"]:
                        btn = key.replace("mouse_click_", "")
                        press_mouse_button_impl(btn)
                        active_keys.add(key)
                    else:
                        press_key_impl(key)
                        active_keys.add(key)
                elif action == "release":
                    if key in ["mouse_up", "mouse_down", "mouse_left", "mouse_right"]:
                        direction = key.replace("mouse_", "")
                        active_mouse_directions.pop(direction, None)
                        print(f"[ACTION] Myszka stop: {direction}")
                    elif key in ["mouse_scroll_up", "mouse_scroll_down"]:
                        direction = key.replace("mouse_scroll_", "")
                        active_mouse_scroll.pop(direction, None)
                        print(f"[ACTION] Scroll stop: {direction}")
                    elif key in ["mouse_click_left", "mouse_click_right", "mouse_click_middle"]:
                        btn = key.replace("mouse_click_", "")
                        release_mouse_button_impl(btn)
                        active_keys.discard(key)
                    else:
                        release_key_impl(key)
                        active_keys.discard(key)
                elif action == "clear":
                    active_mouse_directions.clear()
                    active_mouse_scroll.clear()
                    for k in list(active_keys):
                        if k in ["mouse_click_left", "mouse_click_right", "mouse_click_middle"]:
                            release_mouse_button_impl(k.replace("mouse_click_", ""))
                        else:
                            release_key_impl(k)
                    active_keys.clear()
            except Exception as e:
                print(f"[ERROR] przetwarzanie: {e}")
    except websockets.exceptions.ConnectionClosed:
         print("[STAT] Połączenie z przeglądarką zamknięte.")
    finally:
        mouse_task.cancel()
        active_mouse_directions.clear()
        active_mouse_scroll.clear()
        # Safety reset to avoid stuck key syndrome when connection drops
        for k in list(active_keys):
            if k in ["mouse_click_left", "mouse_click_right", "mouse_click_middle"]:
                release_mouse_button_impl(k.replace("mouse_click_", ""))
            else:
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
            b"Sound Key Mapper Python Bridge is active and listening!\nPlease connect using WebSockets (ws://127.0.0.1:8765)."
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
    asyncio.run(main())
