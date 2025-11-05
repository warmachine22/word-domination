# Word Fortress: Game Documentation

## 1. Game Overview

*   **Name:** Word Fortress
*   **Concept:** A strategic multiplayer word game where two players (Red vs. Blue) battle for territory on a letter grid by forming words.
*   **Objective:** Conquer the most territory by the end of the game.

## 2. Technology Stack

*   **Backend:** Python 3.11+
    *   **Framework:** Flask (`Flask==2.3.3`)
    *   **Real-time Communication:** Flask-SocketIO (`Flask-SocketIO==5.3.6`)
    *   **WSGI Server:** Werkzeug (dependency of Flask, `Werkzeug==2.3.7`)
    *   **Purpose:** Primarily serves the static HTML/CSS/JS files, manages multiplayer game rooms, player connections (create/join), and synchronizes the authoritative game state between clients.
*   **Frontend:**
    *   **HTML5:** Structures the web page (`templates/index.html`).
    *   **CSS3:** Styles the application (`static/css/styles.css`).
        *   **Framework:** Bootstrap 5 (via CDN) for layout, components, and modals.
    *   **JavaScript (ES6+):** Handles all core client-side game logic, UI rendering, user interactions, and communication with the Socket.IO server.
        *   `static/js/game.js`: Main game logic.
        *   `static/js/dictionary.js`: Dictionary loading and word validation functions.
        *   **Real-time Communication:** Socket.IO Client (via CDN).
*   **Data:**
    *   **Dictionary:** A CSV file (`static/js/data/dictionary.csv`) containing a list of English words. This is loaded and processed entirely client-side by `static/js/dictionary.js`.

## 3. User Workflow & Gameplay

The game revolves around a multiplayer setup managed by a Flask-SocketIO backend.

### A. Starting a Game (Multiplayer Workflow)

1.  **Initial Screen:**
    *   Upon loading, the "Multiplayer Matchmaking" modal (`matchmakingModal`) is displayed.
    *   Players are presented with two options: "Create Game" or "Join Game".

2.  **Option 1: Create Game**
    *   The player clicks the "Create Game" button.
    *   This action opens the "New Battle" modal (`gridSizeModal`).
    *   **Configuration:**
        *   **Player Name:** The player enters their desired name (e.g., "Player1").
        *   **Grid Size:** The player selects a battlefield size from options: 5×5, 6×6, 7×7, or 8×8.
        *   **Optional Rules (Toggles):**
            *   **Invalid Word Penalty:** If enabled, submitting an invalid word results in the player losing one of their random, non-fortified territory tiles. If the player has no tiles to lose, their turn is skipped (effectively a forced pass).
            *   **Turn Timer:** If enabled, each player has a limited time (default 30 seconds, configurable between 5 and 120 seconds) to complete their turn. If the timer expires, the player's turn is automatically passed.
    *   The player clicks the "Create Game" button within the "New Battle" modal.
    *   **Client-Side Action (`static/js/game.js`):**
        *   The client (host) generates the letter grid locally using a Scrabble-based letter frequency distribution (`generateRandomGridForMultiplayer()`).
        *   A `create_game` Socket.IO event is emitted to the server (`app.py`). This event includes the host's name, the generated grid data, and the chosen game settings (grid size, penalties, timer).
    *   **Server-Side Action (`app.py`):**
        *   The server receives the `create_game` event.
        *   It generates a unique 3-digit `matchCode`.
        *   The game details (host SID, name, grid, settings) are stored in an in-memory `matches` dictionary, keyed by the `matchCode`.
        *   The host player (identified by their `request.sid`) automatically joins the Socket.IO room associated with the `matchCode`.
    *   **Client-Side Update (Host):**
        *   The host receives a `game_created` event from the server, containing the `matchCode`.
        *   The "Multiplayer Matchmaking" modal updates to show the `matchCode` and a "Waiting for second player to join..." message.

3.  **Option 2: Join Game**
    *   From the initial "Multiplayer Matchmaking" modal, the player clicks the "Join Game" button.
    *   A form appears prompting for:
        *   **Player Name:** The joining player's desired name (e.g., "Player2").
        *   **Match Code:** The 3-digit code obtained from the game host.
    *   The player clicks the "Join Game" button in this form.
    *   **Client-Side Action (`static/js/game.js`):**
        *   A `join_game` Socket.IO event is emitted to the server, including the player's name and the entered `matchCode`.
    *   **Server-Side Action (`app.py`):**
        *   The server receives the `join_game` event.
        *   It validates the `matchCode` against the active `matches`.
        *   It checks if the game room is already full (maximum 2 players).
        *   If valid and not full, the joining player is added to the `matches[code]['players']` list and joins the Socket.IO room.
    *   **Client-Side Update (Joining Player):**
        *   The joining player receives a `game_joined` event. Their matchmaking modal updates to show the match code and a waiting message.

4.  **Game Initialization (Both Players)**
    *   **Server-Side Action (`app.py`):**
        *   Once two players are present in a match room:
            *   The server emits a `player_joined` event to all clients in the room, typically containing the list of player names.
            *   The server sends the `shared_grid` (the grid initially generated by the host and stored) to both players in the room.
            *   The server constructs the initial `state` object for the game. This includes:
                *   The `grid` structure (letters, initial neutral ownership for all tiles, no fortifications).
                *   An empty `played_words` array.
                *   The `turn` set to the host's SID (first player to join).
                *   `player_names` mapping SIDs to names.
                *   The game `settings`.
                *   `last_turn_passed` set to `false`.
                *   `game_over` set to `false`.
            *   This complete initial `state` is broadcast to all players in the room via a `state_synced` event.
    *   **Client-Side Action (Both Players - `static/js/game.js`):**
        *   Upon receiving `player_joined`, `shared_grid`, and critically `state_synced`:
            *   The matchmaking modal is hidden.
            *   The local game state variables (`grid`, `playedWords`, `currentPlayer`, `myTurn`, settings, etc.) are initialized based on the received server state.
            *   `renderBoard()` is called to display the game grid.
            *   UI elements like score displays (`updateScores()`) and turn indicators (`updateTurnIndicator()`) are updated.
            *   The game is now ready to begin. The player whose `socket.id` matches the `state.turn` SID will have `myTurn` set to true.

### B. During Gameplay (Turn-Based)

1.  **Turn Indication:**
    *   The UI (`turn-indicator`, `battle-log-turn`) clearly displays whose turn it is (e.g., "Red Territory's Turn").
    *   The game board (`game-board`) may be visually "locked" (CSS class `locked`) for the player whose turn it is not, preventing tile clicks. Action buttons (`btn-submit`, `btn-pass`) are disabled if it's not the player's turn.

2.  **Player Action: Forming a Word**
    *   The player whose turn it is clicks on letter tiles on the grid. Letters can be selected from any position on the grid; they do not need to be adjacent.
    *   As tiles are selected, the letters appear in the "Attack Pattern" area (`current-word` display).
    *   The player can click the "Undo Selection" button (`btn-cancel`) to deselect the last selected tile or clear the entire current selection if clicked repeatedly or if only one tile was selected.
    *   Once satisfied with the word, the player clicks the "Claim Territory" button (`btn-submit`).

3.  **Word Submission & Validation:**
    *   **Client-Side Pre-Validation (`static/js/game.js` before emitting to server):**
        *   Ensures the dictionary (`DICTIONARY` in `static/js/dictionary.js`) has finished loading.
        *   **Length Check:** Word must be at least 2 letters long.
        *   **Dictionary Check:** `isValidWord(word)` (from `dictionary.js`) checks if the lowercase version of the word exists in the `DICTIONARY` Set.
        *   **Already Played Check:** `isAlreadyPlayed(word, playedWords)` (from `dictionary.js`) checks if the word (case-insensitive) is already in the `playedWords` array for the current game.
        *   **Prefix Check:** `isPrefixOfPlayedWord(word, playedWords)` (from `dictionary.js`) checks if the submitted word is a prefix of any word already in `playedWords` (e.g., if "GAMES" was played, "GAME" is invalid).
    *   **If Invalid (Client-Side Handling):**
        *   An "Invalid Word" modal (`invalidWordModal`) is displayed with an appropriate error message.
        *   **Penalty (If `invalidWordPenaltyEnabled` is true):**
            *   The game attempts to find a random, non-fortified tile owned by the current player.
            *   If such a tile exists, its ownership is reverted to `NEUTRAL`. The board and scores are updated immediately. A message about losing territory is added to the modal.
            *   If the player owns no non-fortified tiles, their turn is automatically skipped (passed) after the modal is closed. A message about losing the turn is added.
        *   The current tile selection (`selectedTiles`) is cleared, and the `current-word` display is reset.
    *   **If Valid (Client-Side Emits to Server):**
        *   If all client-side checks pass, a `submit_word` Socket.IO event is emitted to the server (`app.py`). The event payload includes the `move` object, containing the `word` string and an array of `tiles` (each with `row`, `col`, `letter`).
    *   **Server-Side Processing (`app.py` - `handle_submit_word`):**
        *   Receives the `submit_word` event.
        *   Validates that it is indeed the sender's turn (`state['turn'] == request.sid`).
        *   Performs basic server-side validation on the word (e.g., length, if word is in `state['played_words']`).
        *   **Updates the Authoritative Game `state`:**
            *   For each tile in the submitted word:
                *   Checks if the tile is owned by the opponent and is `fortified`. If so, ownership is **not** changed for that tile.
                *   Otherwise, the `owner` property of the tile object in `state['grid']` is changed to the current player's number.
            *   The submitted `word` is added to `state['played_words']`.
            *   Calls `update_server_fortification(state['grid'], grid_size)` to recalculate and update the `fortified` status for all tiles on the board based on the new ownerships.
            *   Checks if all tiles are now claimed. If so, `state['game_over']` is set to `true`.
            *   If the game is not over, the `state['turn']` is switched to the other player's SID, and `state['last_turn_passed']` is set to `false`.
        *   The server broadcasts the entirely updated `state` object (including new ownerships and `fortified` statuses) to all players in the room via a `state_synced` event.
    *   **If Invalid (Client-Side Handling in Multiplayer):**
        *   An "Invalid Word" modal (`invalidWordModal`) is displayed with an appropriate error message.
        *   **Penalty (If `invalidWordPenaltyEnabled` is true):**
            *   The client determines if the penalty should be `lose_tile` (if the player has unfortified tiles) or `lose_turn`.
            *   It then emits an `apply_penalty` event to the server with the `penalty_type`.
            *   The client does **not** modify its local grid or turn state directly for the penalty; it waits for the server's `state_synced` update.
        *   The current tile selection (`selectedTiles`) is cleared, and the `current-word` display is reset.


4.  **State Synchronization & UI Update (Post-Move / Post-Penalty):**
    *   **Client-Side (`static/js/game.js` - on `state_synced` event):**
        *   Both clients receive the new authoritative `state` from the server.
        *   Local game variables (`grid`, `playedWords`, `myTurn` flag, `currentPlayer`, scores, game settings, `gameOver` status, etc.) are updated to match the server's state. This includes the `fortified` status for each tile, which is now authoritatively set by the server.
        *   `renderBoard()` is called to redraw the game grid, reflecting new tile ownerships and fortification statuses as received from the server.
        *   Scores (`updateScores()`), turn indicator (`updateTurnIndicator()`), and the battle log (`updateBattleLogFromPlayedWords()`) are updated.
        *   The `selectedTiles` array and `current-word` display are cleared.
        *   Action buttons are enabled/disabled based on whether it's now `myTurn`.
        *   A "Turn Change" modal (`turnChangeModal`) appears, informing players of the change, showing the word that was just played (if any), and prompting the next player to click "OK" to begin their turn.
        *   If the `turnTimerEnabled` setting is active, the timer starts for the new current player once they dismiss the "Turn Change" modal.

5.  **Player Action: Passing Turn**
    *   The current player can choose to click the "Yield Turn" button (`btn-pass`).
    *   **Turn Timer Expiry:** If the `turnTimerEnabled` is active and the countdown reaches zero:
        *   `handleTimeUp()` is triggered.
        *   The "Time's Up!" modal (`timeUpModal`) is shown.
        *   Clicking "Pass Turn" in this modal (or if it auto-passes) will execute `passTurn()`.
    *   **Client-Side Action (`static/js/game.js`):**
        *   A `pass_turn` Socket.IO event is emitted to the server.
    *   **Server-Side Processing (`app.py` - `handle_pass_turn`):**
        *   Receives the `pass_turn` event.
        *   Validates that it's the sender's turn.
        *   **Game End Check:** If `state.get('last_turn_passed')` is currently `true` (meaning the *other* player passed on their immediately preceding turn), then this pass is consecutive. The server sets `state['game_over'] = true`.
        *   **Normal Pass:** If not a consecutive pass, the server updates the `state`:
            *   Switches `state['turn']` to the other player's SID.
            *   Sets `state['last_turn_passed'] = true`.
        *   The server broadcasts the updated `state` to all players via `state_synced`.
    *   **Client-Side Update (Both Players):**
        *   Clients receive the `state_synced` event and update their local game state and UI as described above.
        *   The "Turn Change" modal will indicate the turn was passed.

### C. Ending the Game

1.  **Conditions for Game End (Server-Driven):**
    *   **All Tiles Claimed:**
        *   After a successful word submission, the server (`app.py` in `handle_submit_word`) checks if all tiles on the board are owned by either Player 1 or Player 2.
        *   If true, the server sets `state['game_over'] = true` in the broadcasted `state`.
    *   **Consecutive Passes:**
        *   If one player passes, and then the other player also passes on their subsequent turn (or their turn is skipped due to a penalty), the server (`app.py` in `handle_pass_turn` or `handle_apply_penalty`) detects this and sets `state['game_over'] = true` in the broadcasted `state`.
    *   Clients trigger their `endGame()` function upon receiving a `state_synced` event where `state.game_over` is true.

2.  **Game Over Process (`endGame()` in `static/js/game.js`):**
    *   The local `gameOver` flag is set to `true`.
    *   Any active turn timer is cleared, and the timer display is hidden.
    *   The "Battle Concluded" modal (`gameOverModal`) is displayed.
    *   **Score Calculation:** Final tile counts for Player 1 (`p1Count`) and Player 2 (`p2Count`) are determined by iterating through the local `grid` (which reflects the final server state).
    *   **Winner Determination:**
        *   If `p1Count > p2Count`, Player 1 (Red Territory) wins.
        *   If `p2Count > p1Count`, Player 2 (Blue Territory) wins.
        *   If `p1Count == p2Count`, the game is a draw (stalemate).
    *   The modal displays the final scores and a message declaring the winner or a draw.
    *   The modal contains one button:
        *   **"Exit to Main Menu" (`#btn-exit-to-main-menu`):** Clicking this button refreshes the web page (`location.reload()`), effectively returning the user to the initial matchmaking screen.

## 4. Game Rules Summary

*   **Objective:** Conquer the most territory tiles by the end of the game.
*   **Players:** Two players, designated as Red Territory and Blue Territory.
*   **Game Board:** A grid of letters, customizable in size (5×5, 6×6, 7×7, or 8×8).
*   **Turns:** Players take turns.
*   **Word Formation:**
    *   Letters can be selected from any position on the grid to form a word.
    *   Words must be at least 2 letters long.
    *   Words must be valid English words found in the game's dictionary.
    *   Words cannot be repeated within the same game.
    *   Words cannot be prefixes of words already played in the same game (e.g., if "STRONG" is played, "STRON" cannot be played later).
*   **Tile Claiming:**
    *   When a valid word is submitted, the letter tiles used in that word are claimed by the current player and change to their color.
    *   However, if a tile used in the word is already fortified by the opponent, it cannot be claimed.
*   **Fortification:**
    *   A tile becomes "fortified" (marked with a 🛡️ icon) when all of its four orthogonal neighbors (up, down, left, right) are owned by the same friendly player.
    *   Fortified tiles cannot be captured or have their ownership changed by the opponent.
*   **Passing a Turn:**
    *   A player may choose to pass their turn.
    *   If both players pass their turns consecutively, the game ends immediately.
*   **End of Game:** The game concludes under one of two conditions:
    1.  All tiles on the board have been claimed by either player.
    2.  Both players pass their turns consecutively.
*   **Winning:** The player who controls the most territory tiles at the end of the game is declared the winner. If tile counts are equal, the game is a draw.
*   **Optional Rules:**
    *   **Invalid Word Penalty:** If enabled, submitting an invalid word (non-dictionary, too short, already played, prefix) results in the offending player losing one of their randomly selected, non-fortified territory tiles. If the player has no such tiles to lose, they forfeit their turn instead.
    *   **Turn Timer:** If enabled, players have a set amount of time (e.g., 30 seconds) to complete their turn. If the timer expires, their turn is automatically passed.

## 5. Key Code Sections & Scripts

### Backend (`app.py` - Python/Flask/SocketIO)

*   **`matches = {}`**: An in-memory Python dictionary storing the state and player information for all active games, keyed by a 3-digit `matchCode`.
*   **`sid_to_code = {}`**: Maps a player's Socket.IO session ID (`request.sid`) to their `matchCode` for quick lookup.
*   **`generate_match_code()`**: Creates a unique 3-digit code for new games.
*   **`@app.route('/')`**: Serves the main `index.html` page.
*   **SocketIO Event Handlers:**
    *   **`@socketio.on('create_game')`**:
        *   Handles requests from a client to create a new game.
        *   Requires player `name`, host-generated `grid`, and `settings`.
        *   Generates `matchCode`, stores game data in `matches`, adds host to the room, and emits `game_created` back to the host with the code.
    *   **`@socketio.on('join_game')`**:
        *   Handles requests from a client to join an existing game.
        *   Requires player `name` and `code`.
        *   Validates code and checks if game is full (max 2 players).
        *   Adds player to `matches` and the Socket.IO room.
        *   Emits `game_joined` to the joining player and `player_joined` to the room.
        *   If two players are now present, it constructs the initial game `state` (grid, turn, etc.) and broadcasts it to the room via `state_synced`.
    *   **`@socketio.on('disconnect')`**:
        *   Handles player disconnections, removing them from `matches` and notifying the other player in the room via `player_left` if applicable. Cleans up empty matches.
    *   **`update_server_fortification(grid_state, grid_size)` (Helper Function):**
        *   Calculates and updates the `fortified` status for every tile in the provided `grid_state`. Called by `handle_submit_word` and `handle_apply_penalty`.
    *   **`@socketio.on('submit_word')`**:
        *   Core gameplay event. Receives a `move` (word and tiles) from a client.
        *   Validates turn and basic word validity.
        *   Updates tile ownership in `state['grid']`, respecting opponent's fortified tiles.
        *   Calls `update_server_fortification` to refresh all fortification statuses.
        *   Checks if all tiles are claimed; if so, sets `state['game_over'] = true`.
        *   If game not over, switches turn and resets `last_turn_passed`.
        *   Broadcasts the updated `state` via `state_synced`.
    *   **`@socketio.on('pass_turn')`**:
        *   Handles a player passing their turn.
        *   Validates turn.
        *   Checks `state.get('last_turn_passed')`: if `true` (other player passed previously), sets `state['game_over'] = true`.
        *   Otherwise, switches turn and sets `state['last_turn_passed'] = true`.
        *   Broadcasts updated `state` via `state_synced`.
    *   **`@socketio.on('apply_penalty')` (New Handler):**
        *   Receives `penalty_type` from client.
        *   Validates turn and game status.
        *   If `penalty_type == 'lose_tile'`:
            *   Finds a random, non-fortified tile owned by the player and sets its owner to neutral.
            *   Calls `update_server_fortification`.
            *   If no tile could be lost, converts penalty to `lose_turn`.
        *   If `penalty_type == 'lose_turn'`:
            *   Simulates a forced pass, including checking for game over by consecutive passes and updating turn/`last_turn_passed` status.
        *   Broadcasts updated `state` via `state_synced`.
    *   **`@socketio.on('sync_state')`**:
        *   General event to broadcast a provided state. (Not actively used by client for sending full state).

### Frontend (`static/js/game.js` - JavaScript)

*   **Socket.IO Setup & Connection (`socket`, `connectSocket()`):**
    *   Initializes the Socket.IO client and establishes a connection to the server.
    *   Sets up listeners for server-emitted events (`game_created`, `game_joined`, `player_joined`, `shared_grid`, `state_synced`, `invalid_word` (server-side), `player_left`, `error`, `disconnect`).
*   **DOM Element References:** Numerous variables hold references to HTML elements for UI manipulation (e.g., `gameBoard`, `currentWordDisplay`, modals, buttons).
*   **Game State Variables:** Local client-side representation of the game state (e.g., `grid`, `currentPlayer`, `selectedTiles`, `playedWords`, `gameOver`, `myTurn`, `myName`, `matchCode`, settings like `invalidWordPenaltyEnabled`, `turnTimerEnabled`). These are primarily updated based on `state_synced` from the server.
*   **Initialization & Setup:**
    *   **`initGame()`**: Resets local game state variables, clears timers, ensures dictionary is loaded, generates the initial random grid (if not multiplayer host receiving it), renders the board, and updates UI elements.
    *   **`generateRandomGridForMultiplayer()` / `generateRandomGrid()`**: Creates the letter grid using a Scrabble-based letter frequency distribution. The multiplayer version returns the grid data for the host to send.
*   **UI Rendering & Updates:**
    *   **`renderBoard()`**: Dynamically creates/updates the HTML `div` elements for each tile on the game board, applying CSS classes based on ownership (`tile-neutral`, `tile-player1`, `tile-player2`), fortification (`tile-fortified`), and selection (`tile-selected`).
    *   **`updateCurrentWord()`**: Updates the "Attack Pattern" display with the letters of the currently selected tiles.
    *   **`updateTurnIndicator()`**: Updates the UI to show whose turn it is.
    *   **`updateScores()`**: Recalculates and displays the tile counts for each player and neutral tiles.
    *   **`addWordToHistory()` / `resetWordHistory()` / `updateBattleLogFromPlayedWords()`**: Manages the "Battle Log" display.
    *   **Modal Management Functions** (e.g., `showGridSizeModal`, `showTurnChangeModal`, `endGame` which shows `gameOverModal`, `handleInvalidWord` which shows `invalidWordModal`): Control the display and content of various Bootstrap modals.
*   **Player Interaction & Game Logic:**
    *   **`selectTile(row, col)`**: Handles click events on grid tiles, adding/removing them from `selectedTiles` and re-rendering.
    *   **Event Listeners for Buttons (`btnSubmit`, `btnCancel`, `btnPass`, etc.)**:
        *   `btnSubmit`: Triggers client-side validation. If valid and multiplayer, emits `submit_word` to server. If single-player (legacy or not fully removed), calls local `submitWord()`.
        *   `btnPass`: If multiplayer, emits `pass_turn` to server. If single-player, calls local `passTurn()`.
    *   **`submitWord()` (local version, potentially for single-player or fallback):** Contains detailed client-side validation (length, dictionary, already played, prefix) and logic to update local grid, played words, scores, and handle turn changes. *In the multiplayer context, the server's `state_synced` becomes the primary driver after emitting the move.*
    *   **`updateGridWithWord()`**: Client-side logic to change tile ownership locally.
    *   **`updateTileFortificationStatus()` & `checkIfTileIsFortified()`**: Implements the fortification rule by checking orthogonal neighbors.
    *   **`passTurn()` (local version):** Handles local turn passing logic, including checking for consecutive passes to end the game.
    *   **`handleInvalidWord(message, type)`**: Displays the invalid word modal. If `invalidWordPenaltyEnabled` and connected to multiplayer, it determines the penalty type (`lose_tile` or `lose_turn`) and emits `apply_penalty` to the server. For non-connected mode, it applies penalties locally (this part is a fallback).
    *   **`endGame()`**: Calculates final scores, determines the winner, displays the `gameOverModal`. Attaches a click listener to the `#btn-exit-to-main-menu` button within this modal to reload the page.
*   **Turn Timer Logic (`startTurnTimer()`, `clearTurnTimer()`, `handleTimeUp()`):** Manages the optional turn timer countdown and actions when time expires.
*   **Multiplayer Specific Logic:**
    *   Handlers for `create_game` and `join_game` form submissions, emitting data to the server.
    *   The `state_synced` event handler is paramount: it takes the server's authoritative state and updates all relevant client-side variables and UI elements. This ensures consistency between players.
    *   `myTurn` flag: Determined by comparing `socket.id` with `state.turn` from the server, used to enable/disable controls.

### Frontend (`static/js/dictionary.js` - JavaScript)

*   **`DICTIONARY = new Set()`**: A JavaScript `Set` to store all valid words for fast lookups (O(1) average time complexity).
*   **`dictionaryLoaded`, `dictionaryLoading`**: Flags to manage the loading state.
*   **`async function loadDictionary()`**:
    *   Called automatically when the script loads.
    *   Uses `fetch` to asynchronously request `/static/js/data/dictionary.csv`.
    *   Parses the CSV text (splitting by newline) and adds each word (trimmed, lowercase) to the `DICTIONARY` Set.
    *   Updates a UI element (`#dictionary-status`) to show loading progress/completion.
    *   Includes a basic fallback word list if the CSV fails to load.
*   **`function isValidWord(word)`**:
    *   Converts input `word` to lowercase.
    *   Checks if `word.length < 2` (returns `false`).
    *   Checks if dictionary is still loading (returns `false` to prevent premature validation).
    *   If dictionary is loaded, returns `DICTIONARY.has(lowercaseWord)`.
    *   Includes a fallback for development if dictionary failed (returns `false` in the provided code, effectively making only fallback words valid if main dictionary fails).
*   **`function isPrefixOfPlayedWord(word, playedWords)`**: Checks if the given `word` is a prefix of any word in the `playedWords` array (but not the word itself).
*   **`function isAlreadyPlayed(word, playedWords)`**: Checks if the `word` (case-insensitive) exists in the `playedWords` array.

### HTML Structure (`templates/index.html`)

*   **Bootstrap 5:** Used for overall layout, styling, and components like modals, buttons, cards, and forms.
*   **Modals:**
    *   `matchmakingModal`: Initial modal for creating/joining games.
    *   `gridSizeModal` ("New Battle"): For game setup (name, grid size, rules).
    *   `rulesModal`: Displays detailed game rules.
    *   `gameOverModal`: Shows at the end of the game with scores and winner.
    *   `invalidWordModal`: For displaying errors on invalid word submissions.
    *   `timeUpModal`: Appears if the turn timer expires.
    *   `turnChangeModal`: Notifies players when the turn changes and whose turn it is next.
*   **Main Game Layout:**
    *   **Left Column (or top on smaller screens):**
        *   `game-board-container` > `game-board`: The main grid where letter tiles are rendered by `game.js`.
        *   `word-formation-area`: Contains `current-word` (displays selected letters) and action buttons (`btn-pass`, `btn-cancel`, `btn-submit`).
    *   **Right Column (or bottom on smaller screens):**
        *   `game-info-panel`:
            *   `turn-indicator`: Shows current player's turn.
            *   Score displays (`player1-score`, `player2-score`, `neutral-score`).
            *   `game-message`: For temporary messages (e.g., "Word claimed!").
            *   Fortress tiles explanation.
            *   `dictionary-status`: Shows dictionary loading status.
        *   `word-history-panel` ("Battle Log"):
            *   `turn-timer-display`: Shows countdown if timer is active.
            *   `battle-log-turn`: Another turn indicator within the log.
            *   `word-history`: An unordered list where played words are added.
*   **Script Includes:** Loads Bootstrap JS, `dictionary.js`, Socket.IO client library (CDN), and `game.js`. Cache-busting query strings (`?t={{ range(1, 100000) | random }}`) are added to `dictionary.js` and `game.js` to help ensure fresh versions are loaded during development.
    *   Includes a `<link rel="icon" ...>` tag for a favicon, pointing to `static/img/favicon.svg`.

This documentation provides a comprehensive understanding of the Word Fortress game's architecture, user flow, rules, and key code components.
