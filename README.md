# Word Fortress

A strategic multiplayer word game where players battle for territory by forming words on a letter grid.

## Overview

Word Fortress is a web-based implementation of a word-building strategy game inspired by games like Letterpress. The objective is to conquer territory by forming words from a grid of letters. Each valid word claim turns those letter tiles to your color, with strategic elements like territory fortification adding depth to the gameplay.

This application uses a Python/Flask backend with Flask-SocketIO for real-time multiplayer communication. The backend serves the static HTML, CSS, and JavaScript files, manages game rooms, player connections, and maintains the authoritative game state (including tile ownership, fortification status, turn management, and game end conditions). Core client-side game logic (UI rendering, user input handling, initial word validation) resides in JavaScript, which interacts with the server to process moves and synchronize state.

## Features

- **Customizable Grid Sizes**: Play on 5×5, 6×6, 7×7, or 8×8 letter grids.
- **Strategic Gameplay**: Fortify your territory by surrounding tiles orthogonally. Fortified tiles cannot be captured.
- **Comprehensive Dictionary**: Uses a large dictionary (`static/js/data/dictionary.csv`) loaded client-side for word validation.
- **Battle-Themed Interface**: Conquer territory and build your fortress.
- **Optional Rules**:
    - **Invalid Word Penalty**: Risk losing a random territory tile (or your turn if you have no territory) when submitting invalid words.
    - **Turn Timer**: Adds a time limit per turn, forcing a pass if time expires.
- **Responsive Design**: Plays reasonably well on different screen sizes.

## Game Rules

1.  **Objective**: Conquer the most territory by forming words to claim letter tiles.
2.  **Gameplay**:
    *   Players (Red vs. Blue) take turns selecting letters from anywhere on the grid to form words.
    *   Valid words must be 2+ letters long and found in the loaded dictionary.
    *   Words cannot be repeated or be prefixes of previously played words.
    *   Claimed tiles change to your color (unless fortified by the opponent).
    *   Fortified tiles (marked with 🛡️) cannot be captured. A tile becomes fortified when all its orthogonal neighbors (up, down, left, right) are the same friendly color.
3.  **End Game**:
    *   The game ends when all tiles are claimed or both players pass consecutively.
    *   The winner is the player who controls the most territory tiles.

## Local Setup and Running

Follow these steps to run the game on your local machine:

1.  **Prerequisites**: Ensure you have Python 3.11 or newer installed.
2.  **Clone/Download**: Get the project code onto your computer.
3.  **Navigate**: Open your terminal or command prompt and navigate into the project directory (`Word-Domination`).
4.  **Create Virtual Environment** (Recommended):
    ```bash
    python -m venv .venv
    ```
5.  **Activate Virtual Environment**:
    *   Windows (PowerShell): `.\.venv\Scripts\Activate.ps1`
    *   Windows (Command Prompt): `.\.venv\Scripts\activate.bat`
    *   macOS/Linux: `source .venv/bin/activate`
6.  **Install Dependencies**:
    ```bash
    pip install -r project_requirements.txt
    ```
7.  **Run the Application**:
    ```bash
    python main.py
    ```
8.  **Access the Game**: Open your web browser and go to `http://127.0.0.1:5000`. The Flask server output may also show a network IP (like `http://192.168.x.x:5000`) which you can use to access the game from other devices (like an iPad) on the same local network.

## Project Structure

```
├── app.py                  # Flask application setup (routes, configuration).
├── main.py                 # Entry point to run the Flask development server.
├── project_requirements.txt # Python dependencies for pip.
├── pyproject.toml          # Project metadata and dependencies (alternative format).
├── README.md               # This documentation file.
├── ENHANCEMENTS.md         # Ideas for future improvements (you are here).
├── static/                 # Static assets served directly to the browser.
│   ├── css/
│   │   └── styles.css      # Custom CSS rules for the game interface.
│   ├── js/
│   │   ├── dictionary.js   # Handles loading and validating words against the dictionary.
│   │   ├── game.js         # Core client-side game logic (state, interactions, rules).
│   │   └── data/
│   │       └── dictionary.csv # The word list used for validation.
│   └── (other assets like images if added)
└── templates/
    └── index.html          # Main HTML structure for the game page.
```

## Technical Details

- **Backend**: Python 3.11+ with Flask and Flask-SocketIO. Handles game room management, authoritative game state, turn progression, validation of moves, fortification logic, penalty application, game end conditions, and serves the `index.html` template and static files.
- **Frontend**: HTML5, CSS3 (using Bootstrap 5 for layout and components), and vanilla JavaScript (ES6+). Handles UI rendering, user input, client-side validation, and communication with the backend via Socket.IO.
- **Game Logic**: Distributed between server-side Python (`app.py`) for authoritative state changes and rule enforcement, and client-side JavaScript (`static/js/game.js`) for UI interactions and preliminary validation.
- **Dictionary**: Loaded asynchronously via `fetch` in `static/js/dictionary.js` from `static/js/data/dictionary.csv`.
- **Letter Distribution**: `generateRandomGrid` function in `game.js` uses a Scrabble-based frequency distribution for more playable grids.

## License

This project is available for personal, non-commercial use.
