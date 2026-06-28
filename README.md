# Sound Key Mapper

[Wersja polska (Polish version) na górze / English version below]

---

## 🇵🇱 Wersja Polska

### O Projekcie
**Sound Key Mapper** to ultralekka aplikacja internetowa oraz przekaźnik niskiego poziomu (Python Bridge) służący do sterowania grami i aplikacjami za pomocą dźwięków (np. głosu, gwizdania, klaskania, instrumentów muzycznych lub sygnałów z kart dźwiękowych). 

Dzięki zaawansowanej analizie częstotliwości podstawowej (pitch detection) oraz progu głośności (RMS), aplikacja potrafi zinterpretować docierający sygnał dźwiękowy w ułamkach sekund i przekonwertować go na fizyczne wciśnięcie klawisza klawiatury, ruch myszy, kliknięcie lub przewinięcie (scroll).

---

### Główne Funkcje
1. **Dwu-kanałowe wejście**:
   - **Kanał główny**: Analiza częstotliwości (np. konkretnych nut C3, E4 itp.) do precyzyjnego mapowania klawiszy.
   - **Kanał drugi**: Niezależne wyzwalanie głośnościowe (RMS), idealne do aktywacji głosem (np. głośniejszy okrzyk, klaśnięcie lub pstryknięcie).
2. **Pełne wsparcie dla myszy i klawiatury**:
   - Mapowanie nut na dowolny klawisz fizyczny (w tym kombinacje modyfikatorów).
   - Ruchy myszki w czterech kierunkach z płynną regulacją czułości (px).
   - Kliknięcia przyciskami myszy (lewy, prawy, środkowy).
   - Symulacja przewijania (scroll up / scroll down).
3. **Menedżer profili**: Możliwość tworzenia wielu zestawów ustawień i szybkiego przełączania między konfiguracjami pod różne gry.
4. **Local Python Bridge (`sound_bridge.py`)**: 
   - Ponieważ przeglądarki ze względów bezpieczeństwa nie mogą wysyłać symulacji sprzętowych do innych procesów w tle, zewnętrzny skrypt Python łączy się przez WebSockets z przeglądarką i wykonuje bez opóźnień realne operacje na poziomie jądra systemu operacyjnego.

---

### Instalacja i Uruchomienie Aplikacji (Web App)

Aby uruchomić aplikację lokalnie na swoim komputerze:

1. **Wymagania**: Upewnij się, że masz zainstalowane środowisko [Node.js](https://nodejs.org/) (zalecana wersja 18 lub nowsza).
2. **Pobranie kodu**: Pobierz kod źródłowy projektu lub sklonuj repozytorium na swój dysk.
3. **Instalacja zależności**: Otwórz terminal w katalogu projektu i zainstaluj wymagane pakiety:
   ```bash
   npm install
   ```
4. **Uruchomienie w trybie developerskim**: Uruchom lokalny serwer testowy:
   ```bash
   npm run dev
   ```
   Aplikacja będzie dostępna pod adresem `http://localhost:3000`.
5. **Budowanie wersji produkcyjnej**: Aby stworzyć zoptymalizowane pliki produkcyjne w katalogu `/dist`, uruchom:
   ```bash
   npm run build
   ```

---

### Instrukcja Użytkowania

#### Krok 1: Konfiguracja aplikacji webowej
1. Otwórz aplikację w przeglądarce i zezwól na dostęp do mikrofonu.
2. Kliknij **„Włącz Odczyt Dźwięku”**.
3. Wybierz odpowiednie urządzenie wejściowe (np. Twój mikrofon lub interfejs audio).
4. Przejdź do **Menedżera Przypisań Klawiszy** i stwórz własne powiązania dźwięków z akcjami (klawiszami/myszką).
5. Wyreguluj suwakiem **Czułość (RMS Threshold)**, aby odciąć szum otoczenia.

#### Krok 2: Uruchomienie lokalnego przekaźnika (Python Bridge)
Aby gra lub emulator poprawnie odczytywały wysyłane klawisze, uruchom skrypt pośredniczący:
1. Upewnij się, że masz zainstalowane środowisko **Python 3**.
2. Zainstaluj wymagane biblioteki w terminalu:
   ```bash
   pip install websockets pynput keyboard pyautogui
   ```
3. Pobierz lub skopiuj kod skryptu `sound_bridge.py` z sekcji instrukcji w aplikacji webowej.
4. **Ważne (Wymóg gier PC)**: Uruchom terminal (PowerShell lub CMD) **jako Administrator** i wpisz:
   ```bash
   python sound_bridge.py
   ```
5. Status WebSockets w dolnej części aplikacji webowej zmieni się na **POŁĄCZONO**. Od teraz każdy wydany dźwięk wywoła realne kliknięcie na Twoim komputerze!

---

#### 💡 Wskazówki dla graczy
- **Tryb okna**: Gry 3D i gry ze Steam odczytują klawiaturę niskopoziomowo. Zawsze uruchamiaj grę w trybie **„W oknie” (Windowed)** lub **„Okno bez ramek” (Borderless Window)**.
- **Uprawnienia**: Zawsze uruchamiaj skrypt `sound_bridge.py` z uprawnieniami Administratora.

Aplikacja utworzona za pomocą Google AiStudio.
---
---

## 🇬🇧 English Version

### About the Project
**Sound Key Mapper** is a lightweight web application and low-level relay (Python Bridge) designed to control games and desktop applications using sound signals (e.g., vocal tones, whistling, clapping, musical instruments, or live audio inputs).

By applying advanced fundamental frequency analysis (pitch detection) and volume thresholding (RMS), the app translates incoming acoustic events within milliseconds into physical, OS-level keyboard presses, mouse movements, clicks, or vertical scrolls.

---

### Key Features
1. **Dual-Channel Input Support**:
   - **Primary Channel**: Pitch-frequency analysis (e.g., specific notes like C3, E4) for precise, individual mappings.
   - **Secondary Channel**: Independent volume-based (RMS) trigger, ideal for voice activation (e.g., loud vocalization, snaps, or claps).
2. **Comprehensive Key & Mouse Simulation**:
   - Map pitches to any physical keyboard key (including modifiers).
   - Mouse movement in four directions with precise speed adjustments (px).
   - Mouse button clicks (left, right, middle).
   - Mouse scroll wheel simulation (up/down).
3. **Profile Manager**: Create and save multiple profile configurations for easy swapping between different games.
4. **Local Python Bridge (`sound_bridge.py`)**:
   - Browsers are sandboxed and cannot send keyboard/mouse inputs directly to external background processes. The companion Python script bypasses this restriction by subscribing to browser events via WebSockets and executing native hardware simulation.

---

### Web Application Installation & Setup

To run the web application locally on your computer:

1. **Prerequisites**: Ensure you have [Node.js](https://nodejs.org/) installed (version 18 or newer recommended).
2. **Download Code**: Download the project source code or clone the repository to your system.
3. **Install Dependencies**: Open a terminal window in the project's root directory and run:
   ```bash
   npm install
   ```
4. **Run Development Server**: Start the local development server:
   ```bash
   npm run dev
   ```
   The application will be accessible at `http://localhost:3000`.
5. **Build for Production**: To generate optimized, static production assets inside the `/dist` directory, run:
   ```bash
   npm run build
   ```

---

### Quick Start Guide

#### Step 1: Web UI Setup
1. Launch the web interface and allow microphone/audio permissions.
2. Click **"Włącz Odczyt Dźwięku"** (Enable Sound Capture).
3. Select your input device (e.g., active microphone or audio interface).
4. Go to the **Key Mapper Manager** to map notes and thresholds to keystrokes or mouse actions.
5. Use the **RMS Threshold** slider to filter out background ambient noise.

#### Step 2: Running the Python Bridge
To allow desktop games and emulators to intercept simulated keys, run the local relay:
1. Ensure **Python 3** is installed on your operating system.
2. Install the required dependencies using your command-line terminal:
   ```bash
   pip install websockets pynput keyboard pyautogui
   ```
3. Save or copy the `sound_bridge.py` code shown in the web manual panel.
4. **Crucial (Required by modern games)**: Open your terminal (PowerShell or CMD) **as Administrator** and execute:
   ```bash
   python sound_bridge.py
   ```
5. The WebSocket status bar at the bottom of the Web UI will turn into **POŁĄCZONO** (CONNECTED). Any mapped sound will now execute a real system input!

---

#### 💡 Gamers' Pro-Tips
- **Windowed Mode**: PC games (especially on platforms like Steam) intercept scancodes at a low level. Always run your target game in **Windowed** or **Borderless Window** mode.
- **Admin Rights**: Ensure your shell running `sound_bridge.py` has administrative privileges to write inputs directly to focus-locked application processes.

App made with Google AiStudio.
