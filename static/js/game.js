document.addEventListener('DOMContentLoaded', function() {
    // --- Multiplayer Socket.IO Setup ---
    let socket = null;
    let myName = null;
    let matchCode = null;
    let isHost = false;
    let isConnected = false;

    // --- DOM Elements and Modals Initialization ---
    const matchmakingModal = document.getElementById('matchmakingModal');
    const btnCreateGame = document.getElementById('btn-create-game');
    const btnJoinGame = document.getElementById('btn-join-game');
    const newBattleForm = document.getElementById('new-battle-form');
    const joinGameForm = document.getElementById('join-game-form');
    const backToSelect2 = document.getElementById('back-to-select-2');
    const matchmakingStepSelect = document.getElementById('matchmaking-step-select');
    const waitingForPlayer = document.getElementById('waiting-for-player');
    const displayMatchCode = document.getElementById('display-match-code');
    const matchmakingError = document.getElementById('matchmaking-error');
    // Modal initialization
    const gridSizeModal = new bootstrap.Modal(document.getElementById('gridSizeModal'));

    // --- Event Listeners ---
    btnCreateGame.addEventListener('click', () => {
        gridSizeModal.show();
    });
    btnJoinGame.addEventListener('click', () => {
        matchmakingStepSelect.classList.add('d-none');
        joinGameForm.classList.remove('d-none');
        waitingForPlayer.classList.add('d-none');
        matchmakingError.classList.add('d-none');
    });
    backToSelect2.addEventListener('click', () => {
        matchmakingStepSelect.classList.remove('d-none');
        joinGameForm.classList.add('d-none');
        matchmakingError.classList.add('d-none');
    });

    // Multiplayer: store grid for sharing
    let multiplayerGrid = null;

    // Handle unified New Battle form submit
    newBattleForm.addEventListener('submit', function(e) {
        e.preventDefault();
        const name = document.getElementById('create-player-name').value.trim();
        if (!name) return;
        myName = name;
        isHost = true;
        // Gather battle settings
        const selectedSize = document.querySelector('.grid-size-option.selected')?.getAttribute('data-size') || '5';
        const gridSize = parseInt(selectedSize);
        GRID_SIZE = gridSize; // Set global before generating grid
        // Generate the grid now and store it for sharing
        multiplayerGrid = generateRandomGridForMultiplayer();
        const invalidWordPenalty = invalidWordPenaltyToggle.checked;
        const turnTimer = turnTimerToggle.checked;
        const turnTimerSecondsValueInt = parseInt(turnTimerSeconds.value) || 30;
        if (!socket) connectSocket();
        socket.emit('create_game', {
            name,
            grid: multiplayerGrid,
            settings: {
                gridSize,
                invalidWordPenalty,
                turnTimer,
                turnTimerSeconds: turnTimerSecondsValueInt
            }
        });
        gridSizeModal.hide();
        // Show code/waiting state in matchmaking modal
        matchmakingStepSelect.classList.add('d-none');
        joinGameForm.classList.add('d-none');
        waitingForPlayer.classList.remove('d-none');
        displayMatchCode.textContent = '...';
        matchmakingError.classList.add('d-none');
        // Show the matchmaking modal (if not already visible)
        matchmakingModal.style.display = 'block';
        document.body.classList.add('modal-open');
    });

    // Helper: generate a random grid and return its data (for multiplayer sync)
    function generateRandomGridForMultiplayer() {
        // Letter distribution based on Scrabble
        const letterDistribution = [
            'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A',
            'B', 'B',
            'C', 'C',
            'D', 'D', 'D', 'D',
            'E', 'E', 'E', 'E', 'E', 'E', 'E', 'E', 'E', 'E', 'E', 'E',
            'F', 'F',
            'G', 'G', 'G',
            'H', 'H',
            'I', 'I', 'I', 'I', 'I', 'I', 'I', 'I', 'I',
            'J',
            'K',
            'L', 'L', 'L', 'L',
            'M', 'M',
            'N', 'N', 'N', 'N', 'N', 'N',
            'O', 'O', 'O', 'O', 'O', 'O', 'O', 'O',
            'P', 'P',
            'Q',
            'R', 'R', 'R', 'R', 'R', 'R',
            'S', 'S', 'S', 'S',
            'T', 'T', 'T', 'T', 'T', 'T',
            'U', 'U', 'U', 'U',
            'V', 'V',
            'W', 'W',
            'X',
            'Y', 'Y',
            'Z'
        ];
        let availableLetters = [...letterDistribution];
        for (let i = availableLetters.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [availableLetters[i], availableLetters[j]] = [availableLetters[j], availableLetters[i]];
        }
        let gridData = [];
        for (let row = 0; row < GRID_SIZE; row++) {
            let rowArr = [];
            for (let col = 0; col < GRID_SIZE; col++) {
                let letter;
                if (availableLetters.length > 0) {
                    letter = availableLetters.pop();
                } else {
                    const commonLetters = 'ETAOINSHRDLU';
                    letter = commonLetters[Math.floor(Math.random() * commonLetters.length)];
                }
                rowArr.push(letter);
            }
            gridData.push(rowArr);
        }
        return gridData;
    }

    // Handle join game form submit
    joinGameForm.addEventListener('submit', function(e) {
        e.preventDefault();
        const name = document.getElementById('join-player-name').value.trim();
        const code = document.getElementById('join-match-code').value.trim();
        if (!name || !code) return;
        myName = name;
        matchCode = code;
        isHost = false;
        if (!socket) connectSocket();
        socket.emit('join_game', { name, code });
        joinGameForm.classList.add('d-none');
        waitingForPlayer.classList.remove('d-none');
        displayMatchCode.textContent = code;
        matchmakingError.classList.add('d-none');
    });

    function connectSocket() {
        socket = io();
        // Handle server responses
        socket.on('game_created', (data) => {
            console.log('[SOCKET] game_created:', data);
            matchCode = data.code;
            displayMatchCode.textContent = matchCode;
        });
        socket.on('game_joined', (data) => {
            console.log('[SOCKET] game_joined:', data);
            matchCode = data.code;
            displayMatchCode.textContent = matchCode;
        });
        socket.on('player_joined', (data) => {
            console.log('[SOCKET] player_joined:', data);
            // Both players are connected, hide modal and start game
            isConnected = true;
            if (matchmakingModal) matchmakingModal.style.display = 'none';
            document.body.classList.remove('modal-open');
            // Wait for shared_grid event to initialize the board
        });
        socket.on('shared_grid', (data) => {
            console.log('[SOCKET] shared_grid:', data);
            // Use the received grid for both players
            if (data && data.grid) {
                GRID_SIZE = data.grid.length;
                grid = [];
                for (let row = 0; row < GRID_SIZE; row++) {
                    grid[row] = [];
                    for (let col = 0; col < GRID_SIZE; col++) {
                        grid[row][col] = {
                            letter: data.grid[row][col],
                            owner: NEUTRAL,
                            fortified: false,
                            row: row,
                            col: col
                        };
                    }
                }
                renderBoard();
                updateTurnIndicator();
                updateScores();
                resetWordHistory();
                hideGameMessage();
            }
        });
        socket.on('error', (data) => {
            console.log('[SOCKET] error:', data);
            matchmakingError.textContent = data.message || 'An error occurred';
            matchmakingError.classList.remove('d-none');
            waitingForPlayer.classList.add('d-none');
            createGameForm.classList.add('d-none');
            joinGameForm.classList.add('d-none');
            matchmakingStepSelect.classList.remove('d-none');
        });
        socket.on('disconnect', () => {
            console.log('[SOCKET] disconnect');
            isConnected = false;
            showGameMessage('Disconnected from server. Please refresh the page.', 'danger');
            // Optionally reload or reset UI
        });
        socket.on('player_left', (data) => {
            console.log('[SOCKET] player_left:', data);
            showGameMessage('The other player has left the game.', 'warning');
            // Optionally lock the UI or prompt for a new game
        });
    }

    // Game constants
    let GRID_SIZE = 5; // Default grid size, can be changed by user
    const MIN_GRID_SIZE = 5;
    const MAX_GRID_SIZE = 8;
    const PLAYER_1 = 1;
    const PLAYER_2 = 2;
    const NEUTRAL = 0;
    
    // DOM Elements
    const gameBoard = document.getElementById('game-board');
    const currentWordDisplay = document.getElementById('current-word');
    const btnSubmit = document.getElementById('btn-submit');

    // Ensure dictionary status indicator is present
    let dictionaryStatus = document.getElementById('dictionary-status');
    if (!dictionaryStatus) {
        dictionaryStatus = document.createElement('div');
        dictionaryStatus.id = 'dictionary-status';
        dictionaryStatus.className = 'alert bg-warning mb-2';
        dictionaryStatus.textContent = 'Loading dictionary...';
        // Insert at the top of the main game container or body
        const mainContainer = document.querySelector('.main-container') || document.body;
        mainContainer.insertBefore(dictionaryStatus, mainContainer.firstChild);
    }
    const btnCancel = document.getElementById('btn-cancel');
    const btnPass = document.getElementById('btn-pass');
    const turnIndicator = document.getElementById('turn-indicator');
    const player1Score = document.getElementById('player1-score');
    const player2Score = document.getElementById('player2-score');
    const neutralScore = document.getElementById('neutral-score');
    const wordHistory = document.getElementById('word-history');
    const gameMessage = document.getElementById('game-message');
    // const btnNewGame = document.getElementById('btn-new-game'); // This ID is no longer used in gameOverModal
    const btnRestartGame = document.getElementById('btn-restart-game'); // This is in the hamburger menu
    const btnStartGame = document.getElementById('btn-start-game'); // This is in the New Battle modal
    const gameOverModal = new bootstrap.Modal(document.getElementById('gameOverModal'));
    // const gridSizeModal = new bootstrap.Modal(document.getElementById('gridSizeModal')); // Already initialized at the top
    const invalidWordModal = new bootstrap.Modal(document.getElementById('invalidWordModal'));
    const timeUpModal = new bootstrap.Modal(document.getElementById('timeUpModal'));
    const turnChangeModal = new bootstrap.Modal(document.getElementById('turnChangeModal'));
    const invalidWordMessage = document.getElementById('invalid-word-message');
    const gameOverMessage = document.getElementById('game-over-message');
    const finalP1Score = document.getElementById('final-p1-score');
    const finalP2Score = document.getElementById('final-p2-score');
    const gridSizeButtons = document.querySelectorAll('.grid-size-option');
    const invalidWordPenaltyToggle = document.getElementById('invalidWordPenaltyToggle');
    const turnTimerToggle = document.getElementById('turnTimerToggle');
    const turnTimerSeconds = document.getElementById('turnTimerSeconds');
    const timerSettingsContainer = document.getElementById('timerSettingsContainer');
    const timerDisplay = document.getElementById('turn-timer-display');
    const timerCountdown = document.getElementById('timer-countdown');
    const btnTimeUpPass = document.getElementById('btn-time-up-pass');
    const btnStartMyTurn = document.getElementById('btn-start-my-turn');
    const turnChangeHeader = document.getElementById('turn-change-header');
    const turnChangeIcon = document.getElementById('turn-change-icon');
    const turnChangeTitle = document.getElementById('turn-change-title');
    const turnChangeMessage = document.getElementById('turn-change-message');
    
    // Game state variables
    let grid = [];
    let currentPlayer = PLAYER_1;
    let selectedTiles = [];
    let playedWords = [];
    let lastTurnPassed = false;
    let gameOver = false;
    let dictionaryReady = false;
    let invalidWordPenaltyEnabled = false;
    
    // Timer variables
    let turnTimerEnabled = false;
    let turnTimerSecondsValue = 30; // Default timer value
    let turnTimer = null; // Holds the interval ID

    // Initialize the game
    initGame();

    // Multiplayer: Track if it's my turn
    let myTurn = false;
    let myPlayerNum = 1; // 1 or 2

    // Event listeners for game controls
    btnSubmit.addEventListener('click', function() {
        if (gameOver) return;
        if (!dictionaryLoaded) {
            showGameMessage('Dictionary is still loading. Please wait...', 'warning');
            return;
        }
        console.log('[UI] Submit button clicked. isConnected:', isConnected, 'myTurn:', myTurn, 'selectedTiles:', selectedTiles);
        if (isConnected && !myTurn) {
            console.log('[UI] Not my turn, submit ignored.');
            return; // Only allow if it's my turn
        }
        // Always validate the word before submission (single or multiplayer)
        const word = selectedTiles.map(tile => tile.letter).join('');
        if (!isValidWord(word)) {
            // Fun messages for invalid words
            const invalidWordMessages = [
                "Oops! That word isn't in our dictionary. Maybe it's from another planet?",
                "Nice try, but that word doesn't exist... yet. Maybe you should invent it!",
                "Hmm, that word seems to be on vacation. Try another one!",
                "Are you sure about that spelling? My spellchecker is laughing.",
                "That word is as real as a unicorn. Try again!",
                "Wow, that's a creative word! Too bad it's not in the dictionary.",
                "Impressive! But unfortunately, it's not a valid word.",
                "That's a word only in your dreams. Wake up and try again!",
                "Did you just make that up? Because it's not in our word list.",
                "That's a bold move, but it's not a valid word. Nice effort though!",
                "Invalid word. Try again!",
                "Not a valid word. Keep trying!",
                "That word doesn't work. Give it another shot!",
                "Oops, that's not a word. Try something else!",
                "Not quite! Check your spelling and try again.",
                "That word is like a mirage—it looks real but isn't. Try again!",
                "Your word is in the 'almost' category. Close, but not quite!",
                "That word is playing hide and seek. It's hiding from our dictionary!",
                "Your word is on strike. It refuses to be recognized. Try another!",
                "That word doesn't fit the puzzle. Try a different one!"
            ];
            const randomMessage = invalidWordMessages[Math.floor(Math.random() * invalidWordMessages.length)];
            handleInvalidWord(randomMessage, 'invalid_word');
            return;
        }
        if (isConnected) {
            // Multiplayer: send move to server
            const moveTiles = selectedTiles.map(tile => ({
                letter: tile.letter,
                row: tile.row,
                col: tile.col
            }));
            console.log('[SOCKET] Emitting submit_word:', { move: { word, tiles: moveTiles } });
            socket.emit('submit_word', { move: { word, tiles: moveTiles } });
        } else {
            submitWord();
        }
    });

    // Disable submit button until dictionary is loaded
    if (!dictionaryLoaded) {
        btnSubmit.disabled = true;
    }
    const origLoadDictionary = loadDictionary;
    loadDictionary = async function() {
        await origLoadDictionary();
        btnSubmit.disabled = false;
    };
    btnCancel.addEventListener('click', function() {
        console.log('[UI] Cancel button clicked.');
        cancelSelection();
    });
    btnPass.addEventListener('click', function() {
        if (gameOver) return;
        console.log('[UI] Pass button clicked. isConnected:', isConnected, 'myTurn:', myTurn);
        if (isConnected && !myTurn) {
            console.log('[UI] Not my turn, pass ignored.');
            return;
        }
        if (isConnected) {
            console.log('[SOCKET] Emitting pass_turn');
            socket.emit('pass_turn');
        } else {
            passTurn();
        }
    });

    function updateTurnLockUI() {
        // Lock/unlock controls based on myTurn
        btnSubmit.disabled = !myTurn;
        // Always enable Yield Turn for current player unless game is over
        btnPass.disabled = !myTurn || gameOver;
        gameBoard.classList.toggle('locked', !myTurn);
    }

    // Multiplayer: Listen for server events
    if (typeof io !== "undefined") {
        // Only set up listeners if socket.io is loaded
        function setMultiplayerListeners() {
            if (!socket) return;
            socket.on('word_submitted', (data) => {
                // Update local state with move (to be implemented)
                // For now, just show a message
                showGameMessage(`Word played: ${data.move.word}`, 'success');
                // TODO: Update board and state
            });
            socket.on('invalid_word', (data) => {
                console.log('[SOCKET] Received invalid_word event:', data);
                // Show a clear error message for already played or other invalid words
                if (data && data.reason === 'already_played') {
                    handleInvalidWord('This word has already been claimed. Please try a different word.', 'already_played');
                } else {
                    handleInvalidWord('Invalid word. Please try again.', 'invalid_word');
                }
                // Re-enable controls for the player
                updateTurnLockUI();
            });

            // Fallback: If no response after submit, show a generic error after 2 seconds
            let lastSubmitTime = 0;
            btnSubmit.addEventListener('click', function() {
                if (isConnected && myTurn) {
                    lastSubmitTime = Date.now();
                    setTimeout(() => {
                        // If no modal is shown, it's still my turn, AND game is not over, show a fallback error
                        const modalShown = document.getElementById('invalidWordModal').classList.contains('show');
                        if (!gameOver && !modalShown && myTurn && Date.now() - lastSubmitTime >= 1900) {
                            handleInvalidWord('No response from server. Please try a different word or yield your turn.', 'timeout');
                            updateTurnLockUI();
                        }
                    }, 2000);
                }
            });
            socket.on('turn_changed', (data) => {
                // Only allow input if it's my turn
                myTurn = (socket.id === data.turn);
                updateTurnLockUI();
            });
            socket.on('turn_passed', (data) => {
                showGameMessage('Opponent passed their turn', 'info');
            });
            socket.on('state_synced', (data) => {
                // Update full game state from server
                if (data && data.state) {
                    // Debug: log the full state and socket id
                    console.log('[SOCKET] state_synced:', data.state);
                    console.log('[DEBUG] socket.id:', socket.id);
                    if (data.state.player_names) {
                        console.log('[DEBUG] player_names:', data.state.player_names);
                        console.log('[DEBUG] player_name_keys:', Object.keys(data.state.player_names));
                    }
                    if (data.state.turn) {
                        console.log('[DEBUG] state.turn:', data.state.turn);
                    }
                    // Update grid, played words, turn, player names, etc.
                    const state = data.state;
                    // Apply received settings (host and guest)
                    if (state.settings) {
                        if (typeof state.settings.gridSize === "number") {
                            GRID_SIZE = state.settings.gridSize;
                        }
                        if (typeof state.settings.invalidWordPenalty === "boolean") {
                            invalidWordPenaltyEnabled = state.settings.invalidWordPenalty;
                        }
                        if (typeof state.settings.turnTimer === "boolean") {
                            turnTimerEnabled = state.settings.turnTimer;
                        }
                        if (typeof state.settings.turnTimerSeconds === "number") {
                            turnTimerSecondsValue = state.settings.turnTimerSeconds;
                        }
                    }
                    // Update grid
                    grid = [];
                    GRID_SIZE = state.grid.length;
                    for (let row = 0; row < GRID_SIZE; row++) {
                        grid[row] = [];
                        for (let col = 0; col < GRID_SIZE; col++) {
                            grid[row][col] = {
                                letter: state.grid[row][col].letter,
                                owner: state.grid[row][col].owner,
                                fortified: state.grid[row][col].fortified,
                                row: row,
                                col: col
                            };
                        }
                    }
                    // Update played words
                    playedWords = state.played_words || [];
                    // Update turn
                    myTurn = (socket.id === state.turn);
                    console.log('[DEBUG] myTurn:', myTurn);
                    // Update player names
                    window._playerNames = state.player_names || {};
                    // Update UI
                    renderBoard();
                    // Always update player names and UI after state sync
                    updateTurnIndicator();
                    updateScores();
                    // Force refresh of player name displays in score panel, etc.
                    if (typeof updatePlayerNameDisplays === "function") {
                        updatePlayerNameDisplays();
                    }
                    // Update battle log from playedWords (most recent at top)
                    updateBattleLogFromPlayedWords(playedWords);
                    selectedTiles = []; // Clear selection after every state sync
                    updateCurrentWord(); // Clear the current word display after state sync
                    hideGameMessage();
                    updateTurnLockUI(); // Ensure controls are enabled/disabled after state sync
                    hideNewBattleMenu(); // Hide "New Battle" in hamburger menu after game starts
                    // Disable new game buttons after game starts
                    // btnNewGame.disabled = true; // btnNewGame is no longer a defined const
                    if (btnRestartGame) {
                        btnRestartGame.disabled = true;
                    }

                    // --- FIX: Handle game over and "Your Turn" modal on every state sync ---
                    if (state.game_over) {
                        gameOver = true;
                        endGame();
                        return;
                    }
                    // If it's my turn and the game is not over, always show the "Your Turn" modal
                    if (myTurn && !gameOver) {
                        showTurnChangeModal(null, false);
                    }
                }
            });
        }
        // Wait for connection before setting listeners
        const origConnectSocket = connectSocket;
        connectSocket = function() {
            origConnectSocket();
            setTimeout(setMultiplayerListeners, 500);
        };
    }

    function updateTurnLockUI() {
        // Lock/unlock controls based on myTurn
        btnSubmit.disabled = !myTurn;
        btnPass.disabled = !myTurn;
        gameBoard.classList.toggle('locked', !myTurn);
    }
    // btnNewGame.addEventListener('click', showGridSizeModal); // Removed as btnNewGame ID is no longer used for this
    if (btnRestartGame) { // This button is in the hamburger menu
        btnRestartGame.addEventListener('click', showGridSizeModal);
    } else {
        console.error("Button 'btn-restart-game' not found.");
    }

    // Hide "New Battle" in hamburger menu after game starts
    function hideNewBattleMenu() {
        const btnRestartGameMenu = document.getElementById('btn-restart-game');
        if (btnRestartGameMenu) {
            btnRestartGameMenu.style.display = 'none';
        }
    }
    function showNewBattleMenu() {
        const btnRestartGameMenu = document.getElementById('btn-restart-game');
        if (btnRestartGameMenu) {
            btnRestartGameMenu.style.display = '';
        }
    }
    
    // Initialize tooltips for the info icons
    const tooltipTriggerList = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'));
    tooltipTriggerList.map(function (tooltipTriggerEl) {
        return new bootstrap.Tooltip(tooltipTriggerEl);
    });
    
    // Remove old btnStartGame event listener (handled by newBattleForm submit)
    
    // Event listeners for grid size selection
    gridSizeButtons.forEach(button => {
        button.addEventListener('click', () => {
            // Remove selected class from all buttons
            gridSizeButtons.forEach(btn => btn.classList.remove('selected'));
            
            // Add selected class to clicked button
            button.classList.add('selected');
        });
        
        // Add visual effects for grid preview
        const preview = button.querySelector('.grid-preview');
        if (preview) {
            const size = parseInt(button.getAttribute('data-size'));
            for (let i = 0; i < size * size; i++) {
                const cell = document.createElement('div');
                cell.style.width = '100%';
                cell.style.height = '100%';
                cell.style.backgroundColor = 'white';
                cell.style.borderRadius = '2px';
                preview.appendChild(cell);
            }
        }
    });
    
    // Turn timer toggle event listener
    if (turnTimerToggle && timerSettingsContainer) {
        turnTimerToggle.addEventListener('change', () => {
            if (turnTimerToggle.checked) {
                timerSettingsContainer.classList.remove('d-none');
            } else {
                timerSettingsContainer.classList.add('d-none');
            }
        });
    } else {
        if (!turnTimerToggle) console.error("Element with ID 'turnTimerToggle' not found.");
        if (!timerSettingsContainer) console.error("Element with ID 'timerSettingsContainer' not found.");
    }
    
    // Time's up modal button
    // Ensure btnTimeUpPass exists before adding listener
    if (btnTimeUpPass) {
        btnTimeUpPass.addEventListener('click', passTurn);
    } else {
        console.error("Button 'btn-time-up-pass' not found.");
    }
    
    // Start my turn button listener will be attached in showTurnChangeModal

    /**
     * Initialize a new game
     */
    async function initGame() { // Made async
        // Reset game state
        grid = [];
        currentPlayer = PLAYER_1;
        selectedTiles = [];
        playedWords = [];
        lastTurnPassed = false;
        gameOver = false;
        
        // Clear any existing timers
        clearTurnTimer();
        
        // Ensure dictionary is loaded before proceeding
        await loadDictionary(); // Wait for the dictionary to load
        dictionaryReady = true; // Set flag now that it's loaded

        // Update dictionary status indicator
        if (dictionaryStatus) {
            dictionaryStatus.textContent = "Dictionary Loaded";
            dictionaryStatus.classList.remove("bg-warning");
            dictionaryStatus.classList.add("bg-success");
        }

        // Show timer if enabled
        if (turnTimerEnabled) {
            // Initially set timer display but hide it
            timerDisplay.classList.add('d-none');
            timerCountdown.textContent = turnTimerSecondsValue;
            
            // Add timer info to game settings display
            const timerSettingsInfo = document.createElement('div');
            timerSettingsInfo.className = 'mt-1 mb-0 small text-info';
            timerSettingsInfo.innerHTML = `<i class="fas fa-clock me-1"></i> Turn Timer (${turnTimerSecondsValue}s) is active!`;
            
            // Check if the info already exists, if not add it
            if (!document.querySelector('.text-info.small i.fa-clock')) {
                document.querySelector('.score-container').after(timerSettingsInfo);
            }
        } else {
            // Hide timer display if disabled
            timerDisplay.classList.add('d-none');
        }
        
        // Show the active game settings in the UI
        if (invalidWordPenaltyEnabled) {
            const gameSettingsInfo = document.createElement('div');
            gameSettingsInfo.className = 'mt-1 mb-0 small text-warning';
            gameSettingsInfo.innerHTML = '<i class="fas fa-exclamation-triangle me-1"></i> Invalid Word Penalty is active!';
            
            // Check if the info already exists, if not add it
            if (!document.querySelector('.text-warning.small i.fa-exclamation-triangle')) {
                document.querySelector('.score-container').after(gameSettingsInfo);
            }
        }
        
        // Generate random letters for the grid
        generateRandomGrid();
        
        // Render the game board
        renderBoard();
        
        // Update UI elements
        updateTurnIndicator();
        updateScores();
        resetWordHistory();
        hideGameMessage();
        
        // Hide game over modal if it's open
        if (document.getElementById('gameOverModal').classList.contains('show')) {
            gameOverModal.hide();
        }
        
        // Set default selected grid size for the modal
        document.querySelectorAll('.grid-size-option').forEach(btn => {
            const size = parseInt(btn.getAttribute('data-size'));
            if (size === GRID_SIZE) {
                btn.classList.add('selected');
            } else {
                btn.classList.remove('selected');
            }
        });
    }

    /**
     * Generate a random 5x5 grid of letters
     * Uses a Scrabble-based letter distribution
     * to create a more playable grid with higher chance of 
     * forming valid words
     */
    function generateRandomGrid() {
        // Letter distribution based on Scrabble
        // Each letter appears in the array according to its frequency in the game
        const letterDistribution = [
            'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A',             // 9 A's
            'B', 'B',                                                 // 2 B's
            'C', 'C',                                                 // 2 C's
            'D', 'D', 'D', 'D',                                       // 4 D's
            'E', 'E', 'E', 'E', 'E', 'E', 'E', 'E', 'E', 'E', 'E', 'E', // 12 E's
            'F', 'F',                                                 // 2 F's
            'G', 'G', 'G',                                           // 3 G's
            'H', 'H',                                                 // 2 H's
            'I', 'I', 'I', 'I', 'I', 'I', 'I', 'I', 'I',             // 9 I's
            'J',                                                      // 1 J
            'K',                                                      // 1 K
            'L', 'L', 'L', 'L',                                       // 4 L's
            'M', 'M',                                                 // 2 M's
            'N', 'N', 'N', 'N', 'N', 'N',                             // 6 N's
            'O', 'O', 'O', 'O', 'O', 'O', 'O', 'O',                   // 8 O's
            'P', 'P',                                                 // 2 P's
            'Q',                                                      // 1 Q
            'R', 'R', 'R', 'R', 'R', 'R',                             // 6 R's
            'S', 'S', 'S', 'S',                                       // 4 S's
            'T', 'T', 'T', 'T', 'T', 'T',                             // 6 T's
            'U', 'U', 'U', 'U',                                       // 4 U's
            'V', 'V',                                                 // 2 V's
            'W', 'W',                                                 // 2 W's
            'X',                                                      // 1 X
            'Y', 'Y',                                                 // 2 Y's
            'Z'                                                       // 1 Z
        ];
        
        // Create a copy of the distribution to draw from
        let availableLetters = [...letterDistribution];
        
        // Fisher-Yates shuffle to randomize the letters
        for (let i = availableLetters.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [availableLetters[i], availableLetters[j]] = [availableLetters[j], availableLetters[i]];
        }
        
        // Fill the grid with randomly selected letters
        for (let row = 0; row < GRID_SIZE; row++) {
            grid[row] = [];
            for (let col = 0; col < GRID_SIZE; col++) {
                // Pick a random letter from the shuffled distribution
                // If we run out (shouldn't happen with 100+ letters in distribution), use a common letter
                let letter;
                if (availableLetters.length > 0) {
                    // Take a letter from the shuffled distribution
                    letter = availableLetters.pop();
                } else {
                    // Fallback to common letters (should never happen)
                    const commonLetters = 'ETAOINSHRDLU';
                    letter = commonLetters[Math.floor(Math.random() * commonLetters.length)];
                }
                
                grid[row][col] = {
                    letter: letter,
                    owner: NEUTRAL,
                    fortified: false,
                    row: row,
                    col: col
                };
            }
        }
    }

    /**
     * Render the game board based on current grid state
     */
    function renderBoard() {
        // Clear the game board
        gameBoard.innerHTML = '';
        
        // Set the appropriate grid size class
        gameBoard.className = 'game-board';
        gameBoard.classList.add(`grid-size-${GRID_SIZE}`);
        
        // Adjust font size for larger grids
        const fontSizeClass = GRID_SIZE > 6 ? 'smaller-tiles' : '';
        if (fontSizeClass) {
            gameBoard.classList.add(fontSizeClass);
        }
        
        // Create tiles for each cell in the grid
        for (let row = 0; row < GRID_SIZE; row++) {
            for (let col = 0; col < GRID_SIZE; col++) {
                const tile = document.createElement('div');
                const cell = grid[row][col];
                
                // Set tile classes based on state
                tile.className = 'tile';
                if (cell.owner === NEUTRAL) {
                    tile.classList.add('tile-neutral');
                } else if (cell.owner === PLAYER_1) {
                    tile.classList.add('tile-player1');
                } else if (cell.owner === PLAYER_2) {
                    tile.classList.add('tile-player2');
                }
                
                // Add fortified class if tile is fortified
                if (cell.fortified) {
                    tile.classList.add('tile-fortified');
                }
                
                // Add selected class if tile is currently selected
                const isSelected = selectedTiles.some(t => t.row === row && t.col === col);
                if (isSelected) {
                    tile.classList.add('tile-selected');
                }
                
                // Set letter content
                tile.textContent = cell.letter;
                
                // Add data attributes for easier access
                tile.dataset.row = row;
                tile.dataset.col = col;
                
                // Add click event listener
                tile.addEventListener('click', () => selectTile(row, col));
                
                // Append tile to the board
                gameBoard.appendChild(tile);
            }
        }
        
        // Show current grid size in the UI if desired
        // document.getElementById('current-grid-size').textContent = `${GRID_SIZE}×${GRID_SIZE}`;
    }

    /**
     * Handle tile selection
     */
    function selectTile(row, col) {
        // Ignore clicks if game is over
        if (gameOver) return;

        const tile = grid[row][col];

        // Check if tile is already selected
        const tileIndex = selectedTiles.findIndex(t => t.row === row && t.col === col);

        if (tileIndex !== -1) {
            // If it's the last selected tile, deselect it
            if (tileIndex === selectedTiles.length - 1) {
                selectedTiles.pop();
                updateCurrentWord();
                renderBoard();
            }
        } else {
            // Select the tile
            selectedTiles.push(tile);
            updateCurrentWord();
            renderBoard();

            // Add animation to the newly selected tile
            const tileElement = document.querySelector(`.tile[data-row="${row}"][data-col="${col}"]`);
            if (tileElement) {
                // Add animation class
                tileElement.classList.add('tile-pop-animation');

                // Remove animation class after it completes to allow it to be triggered again
                setTimeout(() => {
                    tileElement.classList.remove('tile-pop-animation');
                }, 300); // match animation duration
            }
        }
    }

    /**
     * Update the current word display based on selected tiles
     */
    function updateCurrentWord() {
        // Clear the current word display
        currentWordDisplay.innerHTML = '';
        
        if (selectedTiles.length === 0) {
            currentWordDisplay.textContent = 'Select tiles to form a word';
        } else {
            // Create styled letters for each selected tile
            for (let i = 0; i < selectedTiles.length; i++) {
                const letter = selectedTiles[i].letter;
                
                // Create the letter span with styling
                const letterSpan = document.createElement('span');
                letterSpan.textContent = letter;
                letterSpan.className = 'letter-tile';
                
                // Add player-specific styling
                if (currentPlayer === PLAYER_1) {
                    letterSpan.classList.add('letter-player1');
                } else {
                    letterSpan.classList.add('letter-player2');
                }
                
                // Add animation class with delay based on position
                letterSpan.style.animationDelay = `${i * 0.05}s`;
                
                // Add to the current word display
                currentWordDisplay.appendChild(letterSpan);
                
                // Add a small space between letters, except for the last one
                if (i < selectedTiles.length - 1) {
                    const spacer = document.createElement('span');
                    spacer.innerHTML = '&nbsp;';
                    spacer.className = 'letter-spacer';
                    currentWordDisplay.appendChild(spacer);
                }
            }
        }
    }

    /**
     * Submit the current word
     */
    function submitWord() {
        // Ignore if game is over
        if (gameOver) return;
        
        // Get the current word
        const word = selectedTiles.map(tile => tile.letter).join('');
        
        // Validate word length
        if (word.length < 2) {
            const errorMessage = 'Words must be at least 2 letters long to claim territory.';
            handleInvalidWord(errorMessage, 'too_short');
            return;
        }
        
        // Validate word in dictionary
        if (!isValidWord(word)) {
            // Fun messages for invalid words
            const invalidWordMessages = [
                "Oops! That word isn't in our dictionary. Maybe it's from another planet?",
                "Nice try, but that word doesn't exist... yet. Maybe you should invent it!",
                "Hmm, that word seems to be on vacation. Try another one!",
                "Are you sure about that spelling? My spellchecker is laughing.",
                "That word is as real as a unicorn. Try again!",
                "Wow, that's a creative word! Too bad it's not in the dictionary.",
                "Impressive! But unfortunately, it's not a valid word.",
                "That's a word only in your dreams. Wake up and try again!",
                "Did you just make that up? Because it's not in our word list.",
                "That's a bold move, but it's not a valid word. Nice effort though!",
                "Invalid word. Try again!",
                "Not a valid word. Keep trying!",
                "That word doesn't work. Give it another shot!",
                "Oops, that's not a word. Try something else!",
                "Not quite! Check your spelling and try again.",
                "That word is like a mirage—it looks real but isn't. Try again!",
                "Your word is in the 'almost' category. Close, but not quite!",
                "That word is playing hide and seek. It's hiding from our dictionary!",
                "Your word is on strike. It refuses to be recognized. Try another!",
                "That word doesn't fit the puzzle. Try a different one!"
            ];
            
            // Select a random message
            const randomMessage = invalidWordMessages[Math.floor(Math.random() * invalidWordMessages.length)];
            
            // Handle invalid word
            handleInvalidWord(randomMessage, 'invalid_word');
            return;
        }
        
        // Check if word was already claimed
        if (isAlreadyPlayed(word, playedWords)) {
            const alreadyPlayedMessages = [
                `"${word}" has already been claimed by another territory. Try a new word!`,
                `That word is already on the battlefield. Choose a different one!`,
                `Oops! "${word}" was already played. No double-dipping!`,
                `This word has been conquered. Find another to claim!`
            ];
            const errorMessage = alreadyPlayedMessages[Math.floor(Math.random() * alreadyPlayedMessages.length)];
            handleInvalidWord(errorMessage, 'already_played');
            return;
        }
        
        // Check if word is a prefix of a previously played word
        if (isPrefixOfPlayedWord(word, playedWords)) {
            const errorMessage = `"${word}" is a prefix of a previously played word. Try a different word.`;
            handleInvalidWord(errorMessage, 'prefix');
            return;
        }
        
        // Clear the turn timer if it's running
        if (turnTimerEnabled) {
            clearTurnTimer();
        }
        
        // Word is valid - update the grid
        updateGridWithWord();
        
        // Add word to played words list
        playedWords.push(word);
        
        // Add word to history display
        addWordToHistory(word);
        
        // Update fortification status of all tiles
        updateTileFortificationStatus();
        
        // Check if game is over (all tiles colored)
        if (isAllTilesColored()) {
            endGame();
            return;
        }
        
        // Reset selection
        selectedTiles = [];
        updateCurrentWord();
        lastTurnPassed = false;
        
        // Update scores and board
        updateScores();
        renderBoard();
        
        // Show success message
        showGameMessage(`"${word}" claimed successfully!`, 'success');
        
        // Show turn change modal
        showTurnChangeModal(word);
    }

    /**
     * Update the grid with the current player's color for the selected word
     */
    function updateGridWithWord() {
        for (const tile of selectedTiles) {
            // Only update color if tile is not fortified
            if (!tile.fortified) {
                grid[tile.row][tile.col].owner = currentPlayer;
            }
        }
    }

    /**
     * Update the fortification status of all tiles
     */
    function updateTileFortificationStatus() {
        for (let row = 0; row < GRID_SIZE; row++) {
            for (let col = 0; col < GRID_SIZE; col++) {
                const tile = grid[row][col];
                
                // Only owned tiles can be fortified
                if (tile.owner === NEUTRAL) {
                    tile.fortified = false;
                    continue;
                }
                
                // Check if all neighboring tiles have the same owner
                const isFortified = checkIfTileIsFortified(row, col);
                grid[row][col].fortified = isFortified;
            }
        }
    }

    /**
     * Check if a tile at the given position is fortified
     * A tile is fortified if all of its orthogonal neighbors (up, down, left, right)
     * are owned by the same player
     */
    function checkIfTileIsFortified(row, col) {
        const tileOwner = grid[row][col].owner;
        
        // If neutral, it's not fortified
        if (tileOwner === NEUTRAL) return false;
        
        // Check only the 4 orthogonal neighboring positions (not diagonals)
        const directions = [
            [-1, 0],  // up
            [0, -1],  // left
            [0, 1],   // right
            [1, 0]    // down
        ];
        
        // A tile is fortified if all of its orthogonal neighbors are the same color
        for (const [dRow, dCol] of directions) {
            const newRow = row + dRow;
            const newCol = col + dCol;
            
            // Skip positions outside the grid
            if (newRow < 0 || newRow >= GRID_SIZE || newCol < 0 || newCol >= GRID_SIZE) {
                continue;
            }
            
            // If any orthogonal neighbor has a different owner, the tile is not fortified
            if (grid[newRow][newCol].owner !== tileOwner) {
                return false;
            }
        }
        
        return true;
    }

    /**
     * Cancel the current selection
     */
    function cancelSelection() {
        selectedTiles = [];
        updateCurrentWord();
        renderBoard();
        hideGameMessage();
    }

    /**
     * Pass the current turn
     */
    function passTurn(showModal = true) {
        // Ignore if game is over
        if (gameOver) return;
        
        // Hide the time's up modal if it's open
        if (timeUpModal._isShown) {
            timeUpModal.hide();
        }
        
        // Clear the turn timer if it's running
        if (turnTimerEnabled) {
            clearTurnTimer();
        }
        
        // Check if this is the second consecutive pass
        if (lastTurnPassed) {
            endGame();
            return;
        }
        
        // Set last turn passed flag
        lastTurnPassed = true;
        
        // Reset selection
        selectedTiles = [];
        updateCurrentWord();
        
        // Update UI
        renderBoard();
        
        // Show message
        showGameMessage('Turn yielded to opponent', 'info');
        
        // Show turn change modal for passing, unless suppressed
        if (showModal) {
            showTurnChangeModal(null, true);
        }
    }

    /**
     * Update the turn indicator
     */
    function getPlayerNames() {
        // Returns [player1Name, player2Name] based on socket IDs
        let p1Name = "Player 1";
        let p2Name = "Player 2";
        if (window._playerNames && socket && socket.id && Object.keys(window._playerNames).length === 2) {
            const sids = Object.keys(window._playerNames);
            p1Name = window._playerNames[sids[0]];
            p2Name = window._playerNames[sids[1]];
        }
        return [p1Name, p2Name];
    }

    function getMyPlayerNum() {
        if (window._playerNames && socket && socket.id && Object.keys(window._playerNames).length === 2) {
            const sids = Object.keys(window._playerNames);
            return (socket.id === sids[0]) ? 1 : 2;
        }
        return 1;
    }

    function updateTurnIndicator() {
        const [p1Name, p2Name] = getPlayerNames();
        let myPlayerNum = getMyPlayerNum();
        let turnPlayerNum = myTurn ? myPlayerNum : (myPlayerNum === 1 ? 2 : 1);
        let turnName = turnPlayerNum === 1 ? p1Name : p2Name;

        // Update main turn indicator
        turnIndicator.textContent = `${turnName}'s Turn`;
        turnIndicator.className = 'turn-indicator mb-0';
        turnIndicator.classList.add(turnPlayerNum === 1 ? 'player1' : 'player2');
        
        // Update battle log turn indicator
        const battleLogTurn = document.getElementById('battle-log-turn');
        if (battleLogTurn) {
            const badgeColor = turnPlayerNum === 1 ? 'bg-danger' : 'bg-primary';
            battleLogTurn.innerHTML = `<span class="badge ${badgeColor} pulse-animation">${turnName}'s Turn</span>`;
        }
        
        if (turnTimerEnabled) {
            startTurnTimer();
        }
    }
    
    /**
     * Start the turn timer
     */
    function startTurnTimer() {
        // Clear any existing timer
        clearTurnTimer();
        
        // Show the timer display
        timerDisplay.classList.remove('d-none');
        
        // Set initial timer value
        let remainingSeconds = turnTimerSecondsValue;
        timerCountdown.textContent = remainingSeconds;
        
        // Update timer color based on remaining time
        updateTimerColor(remainingSeconds);
        
        // Start the countdown
        turnTimer = setInterval(() => {
            remainingSeconds--;
            timerCountdown.textContent = remainingSeconds;
            
            // Update timer color based on remaining time
            updateTimerColor(remainingSeconds);
            
            // Check if time is up
            if (remainingSeconds <= 0) {
                handleTimeUp();
            }
        }, 1000);
    }
    
    /**
     * Clear the turn timer
     */
    function clearTurnTimer() {
        if (turnTimer) {
            clearInterval(turnTimer);
            turnTimer = null;
        }
    }
    
    /**
     * Update the timer color based on remaining time
     */
    function updateTimerColor(seconds) {
        const timerBadge = timerDisplay.querySelector('.badge');
        
        // Remove existing color classes
        timerBadge.classList.remove('bg-success', 'bg-warning', 'bg-danger', 'bg-secondary');
        
        // Add appropriate color class based on time remaining
        if (seconds > turnTimerSecondsValue * 0.6) {
            timerBadge.classList.add('bg-success');
        } else if (seconds > turnTimerSecondsValue * 0.3) {
            timerBadge.classList.add('bg-warning');
        } else {
            timerBadge.classList.add('bg-danger');
            
            // Add pulse animation for urgency when time is running low
            if (!timerBadge.classList.contains('pulse-animation')) {
                timerBadge.classList.add('pulse-animation');
            }
        }
    }
    
    /**
     * Handle when the timer reaches zero
     */
    function handleTimeUp() {
        // Clear the timer
        clearTurnTimer();
        
        // Show the time's up modal
        timeUpModal.show();
    }

    /**
     * Update the score display
     */
    function updateScores() {
        let p1Count = 0;
        let p2Count = 0;
        let neutralCount = 0;
        
        // Count tiles for each player
        for (let row = 0; row < GRID_SIZE; row++) {
            for (let col = 0; col < GRID_SIZE; col++) {
                const owner = grid[row][col].owner;
                if (owner === PLAYER_1) p1Count++;
                else if (owner === PLAYER_2) p2Count++;
                else neutralCount++;
            }
        }
        
        // Update score displays
        player1Score.textContent = `${p1Count} tiles`;
        player2Score.textContent = `${p2Count} tiles`;
        neutralScore.textContent = `${neutralCount} tiles`;
    }

    /**
     * Add a word to the battle log
     */
    function addWordToHistory(word) {
        // Remove "No words claimed yet" message if it exists
        if (wordHistory.querySelector('.text-muted')) {
            wordHistory.innerHTML = '';
        }
        
        // Create a new list item for the word
        const listItem = document.createElement('li');
        listItem.className = 'list-group-item';
        listItem.classList.add(currentPlayer === PLAYER_1 ? 'word-history-player1' : 'word-history-player2');
        listItem.textContent = word;
        
        // Add to the top of the list
        wordHistory.prepend(listItem);
    }

    /**
     * Reset the battle log display
     */
    function resetWordHistory() {
        wordHistory.innerHTML = '<li class="list-group-item text-muted">No words claimed yet</li>';
    }

    /**
     * Update the battle log from the playedWords array (most recent at top)
     */
    function updateBattleLogFromPlayedWords(words) {
        if (!words || words.length === 0) {
            resetWordHistory();
            return;
        }
        wordHistory.innerHTML = '';
        // Show most recent at top
        for (let i = words.length - 1; i >= 0; i--) {
            const listItem = document.createElement('li');
            listItem.className = 'list-group-item';
            listItem.textContent = words[i];
            wordHistory.appendChild(listItem);
        }
    }

    /**
     * Show a game message with the specified type
     */
    function showGameMessage(message, type) {
        gameMessage.textContent = message;
        gameMessage.className = `game-message alert alert-${type}`;
        gameMessage.classList.remove('d-none');
        
        // Hide message after 3 seconds
        setTimeout(hideGameMessage, 3000);
    }

    /**
     * Hide the game message
     */
    function hideGameMessage() {
        gameMessage.classList.add('d-none');
    }

    /**
     * Check if all tiles on the board are colored (no neutral tiles)
     */
    function isAllTilesColored() {
        for (let row = 0; row < GRID_SIZE; row++) {
            for (let col = 0; col < GRID_SIZE; col++) {
                if (grid[row][col].owner === NEUTRAL) {
                    return false;
                }
            }
        }
        return true;
    }
    
    /**
     * Handle invalid word submissions
     * @param {string} message - The error message to display
     * @param {string} type - The type of error (used for analytics)
     */
    function handleInvalidWord(message, type) {
        // First, show the error message in the modal
        invalidWordMessage.textContent = message;
        
        // Apply penalty if enabled
        if (invalidWordPenaltyEnabled) {
            let playerTiles = [];
            
            // Find all tiles owned by the current player (not fortified)
            for (let row = 0; row < GRID_SIZE; row++) {
                for (let col = 0; col < GRID_SIZE; col++) {
                    if (grid[row][col].owner === currentPlayer && !grid[row][col].fortified) {
                        playerTiles.push({ row, col });
                    }
                }
            }
            
            // If the player has tiles, remove one randomly
            if (playerTiles.length > 0) {
                // Choose a random tile to lose
                const randomIndex = Math.floor(Math.random() * playerTiles.length);
                const tileToLose = playerTiles[randomIndex];
                
                // Remove the tile by setting it back to neutral
                grid[tileToLose.row][tileToLose.col].owner = NEUTRAL;
                
                // Add penalty message to the modal
                invalidWordMessage.innerHTML += `<div class="alert alert-danger mt-2 mb-0">
                    <i class="fas fa-exclamation-triangle me-1"></i> <strong>Penalty!</strong> You lost a random territory tile!
                </div>`;

                // Add penalty message to the modal
                invalidWordMessage.innerHTML += `<div class="alert alert-danger mt-2 mb-0">
                    <i class="fas fa-exclamation-triangle me-1"></i> <strong>Penalty!</strong> You lost a random territory tile!
                </div>`;
                // In multiplayer, emit an event to the server to apply the penalty
                if (isConnected && socket) {
                    console.log('[SOCKET] Emitting apply_penalty (lose_tile)');
                    socket.emit('apply_penalty', { penalty_type: 'lose_tile' });
                } else {
                    // Fallback for local/non-connected mode (though game is primarily multiplayer)
                    grid[tileToLose.row][tileToLose.col].owner = NEUTRAL;
                    renderBoard(); // Update UI immediately for local feedback
                    updateScores();
                }
            } else {
                // If no tiles to lose, add message about skipping turn
                invalidWordMessage.innerHTML += `<div class="alert alert-warning mt-2 mb-0">
                    <i class="fas fa-exclamation-triangle me-1"></i> <strong>Penalty!</strong> No territory to lose, your turn will be skipped!
                </div>`;
                // In multiplayer, emit an event to the server to apply the penalty
                if (isConnected && socket) {
                    console.log('[SOCKET] Emitting apply_penalty (lose_turn)');
                    socket.emit('apply_penalty', { penalty_type: 'lose_turn' });
                } else {
                     // Fallback for local/non-connected mode
                    document.getElementById('invalidWordModal').addEventListener('hidden.bs.modal', function skipTurnHandler() {
                        passTurn(false); // Skip turn locally
                        document.getElementById('invalidWordModal').removeEventListener('hidden.bs.modal', skipTurnHandler);
                    }, { once: true });
                }
            }
        }
        
        // Show the modal
        invalidWordModal.show();
        
        // Reset selection
        selectedTiles = [];
        updateCurrentWord();
    }

    /**
     * Show the grid size selection modal
     */
    function showGridSizeModal() {
        // Reset selection state
        document.querySelectorAll('.grid-size-option').forEach(btn => {
            btn.classList.remove('selected');
            
            // Highlight the current grid size
            if (parseInt(btn.getAttribute('data-size')) === GRID_SIZE) {
                btn.classList.add('selected');
            }
        });
        
        // Show the modal
        gridSizeModal.show();
    }
    
    /**
     * Show turn change modal with the played word
     * @param {string} word - The word that was played, or null if the turn was passed
     * @param {boolean} passed - Whether the turn was passed
     */
    function showTurnChangeModal(word, passed = false) {
        // Switch to the next player before showing the modal
        const prevPlayer = currentPlayer;
        currentPlayer = (currentPlayer === PLAYER_1) ? PLAYER_2 : PLAYER_1;

        const [p1Name, p2Name] = getPlayerNames();

        // Set header color based on the next player
        turnChangeHeader.className = 'modal-header';
        if (currentPlayer === PLAYER_1) {
            turnChangeHeader.classList.add('bg-danger', 'text-white');
        } else {
            turnChangeHeader.classList.add('bg-primary', 'text-white');
        }

        // Set icon color and icon
        turnChangeIcon.innerHTML = '';
        const icon = document.createElement('i');
        icon.className = passed ? 'fas fa-forward fa-3x' : 'fas fa-exchange-alt fa-3x';

        if (currentPlayer === PLAYER_1) {
            icon.classList.add('text-danger');
        } else {
            icon.classList.add('text-primary');
        }

        turnChangeIcon.appendChild(icon);

        // Set turn title and message for "Your Turn" modal
        const playerName = currentPlayer === PLAYER_1 ? p1Name : p2Name;
        turnChangeTitle.textContent = `It's your turn!`;
        if (passed) {
            const prevPlayerName = prevPlayer === PLAYER_1 ? p1Name : p2Name;
            turnChangeMessage.textContent = `${prevPlayerName} passed their turn. Click OK to begin your turn.`;
        } else if (word) {
            const prevPlayerName = prevPlayer === PLAYER_1 ? p1Name : p2Name;
            turnChangeMessage.textContent = `${prevPlayerName} played "${word}". Click OK to begin your turn.`;
        } else {
            turnChangeMessage.textContent = `Click OK to begin your turn.`;
        }

        // Show the modal
        turnChangeModal.show();

        // Add listener for the OK button within this specific modal instance
        // This ensures it's only active when this modal is relevant
        const modalOkButton = document.getElementById('btn-start-my-turn');
        if (modalOkButton) {
            // Use .onclick to ensure only one listener if function is called multiple times
            // or manage listeners more carefully if using addEventListener.
            modalOkButton.onclick = () => {
                startMyTurn();
                // Bootstrap should handle dismissing the modal via data-bs-dismiss
            };
        } else {
            console.error("Button 'btn-start-my-turn' not found in showTurnChangeModal.");
        }
    }

    /**
     * Start the current player's turn
     */
    function startMyTurn() {
        updateTurnIndicator();
        // Start the timer only after the player clicks OK to begin their turn
        if (turnTimerEnabled) {
            startTurnTimer();
        }
        const [p1Name, p2Name] = getPlayerNames();
        const playerName = currentPlayer === PLAYER_1 ? p1Name : p2Name;
        showGameMessage(`${playerName}'s turn has begun!`, 'info');
    }

    /**
     * End the game and show the game over modal
     */
    function endGame() {
        gameOver = true;

        // Game Over Modal - Exit to Main Menu button
        // Get the button and attach listener when game actually ends
        const btnExitToMainMenu = document.getElementById('btn-exit-to-main-menu');
        if (btnExitToMainMenu) {
            // It's possible the listener was already added if endGame is called multiple times.
            // To be safe, clone and replace to remove old listeners, then add new one.
            // Or, more simply, ensure this part of endGame runs only once, or use a flag.
            // For now, let's assume endGame is structured not to cause multiple listener attachments issues.
            // A simple approach if multiple calls are an issue:
            // if (!btnExitToMainMenu.dataset.listenerAttached) {
            //     btnExitToMainMenu.addEventListener('click', () => { location.reload(); });
            //     btnExitToMainMenu.dataset.listenerAttached = 'true';
            // }
            // Simpler for now, assuming Bootstrap handles modal button interactions cleanly:
             btnExitToMainMenu.onclick = () => { location.reload(); }; // Direct assignment, replaces previous
        } else {
            console.error("Button 'btn-exit-to-main-menu' not found in endGame.");
        }

        if (turnTimerEnabled) {
            clearTurnTimer();
            timerDisplay.classList.add('d-none');
        }

        if (timeUpModal._isShown) {
            timeUpModal.hide();
        }

        let p1Count = 0;
        let p2Count = 0;

        for (let row = 0; row < GRID_SIZE; row++) {
            for (let col = 0; col < GRID_SIZE; col++) {
                const owner = grid[row][col].owner;
                if (owner === PLAYER_1) p1Count++;
                else if (owner === PLAYER_2) p2Count++;
            }
        }

        const [p1Name, p2Name] = getPlayerNames();

        let winner;
        if (p1Count > p2Count) {
            winner = p1Name;
        } else if (p2Count > p1Count) {
            winner = p2Name;
        } else {
            winner = null; // Draw
        }

        finalP1Score.textContent = `${p1Count} tiles`;
        finalP2Score.textContent = `${p2Count} tiles`;

        if (winner) {
            gameOverMessage.innerHTML = `<div class="alert alert-success">
                <h4 class="alert-heading">${winner} Wins!</h4>
                <p>Congratulations! ${winner} has conquered the battlefield with the most tiles.</p>
            </div>`;
        } else {
            gameOverMessage.innerHTML = `<div class="alert alert-info">
                <h4 class="alert-heading">Battle Ended in Stalemate!</h4>
                <p>Both players captured the same number of tiles. The battle is a draw.</p>
            </div>`;
        }

        gameOverModal.show();
    }
}); // End of DOMContentLoaded handler
