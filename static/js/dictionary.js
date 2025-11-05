 // Word Fortress - Full Word Dictionary
// This loads a comprehensive English dictionary for word validation
// Loading a complete dictionary ensures all valid English words are accepted

// Declare dictionary as a Set for faster lookups
let DICTIONARY = new Set();
let dictionaryLoaded = false;
let dictionaryLoading = false;

// Function to load dictionary asynchronously from CSV file
async function loadDictionary() {
    if (dictionaryLoaded || dictionaryLoading) {
        return;
    }
    
    dictionaryLoading = true;
    try {
        console.log("Loading dictionary...");
        const response = await fetch('/static/js/data/dictionary.csv');
        if (!response.ok) {
            throw new Error(`Failed to load dictionary: ${response.status} ${response.statusText}`);
        }
        
        const text = await response.text();
        const words = text.split('\n').filter(word => word.trim().length > 0);
        
        // Add all words to the dictionary Set
        words.forEach(word => DICTIONARY.add(word.toLowerCase().trim()));

        // Show dictionary status in the UI if present
        const statusEl = document.getElementById('dictionary-status');
        if (statusEl) {
            statusEl.textContent = `Dictionary loaded: ${DICTIONARY.size} words`;
            statusEl.classList.remove('bg-warning');
            statusEl.classList.add('bg-success');
        }

        console.log(`Dictionary loaded successfully with ${DICTIONARY.size} words`);
        dictionaryLoaded = true;
        dictionaryLoading = false;
    } catch (error) {
        console.error("Error loading dictionary:", error);
        const statusEl = document.getElementById('dictionary-status');
        if (statusEl) {
            statusEl.textContent = "Dictionary failed to load!";
            statusEl.classList.remove('bg-success');
            statusEl.classList.add('bg-danger');
        }
        dictionaryLoading = false;
        // Fallback to basic validation if dictionary fails to load
        DICTIONARY = new Set([
            "word", "play", "game", "letter", "press", "tile", "color", "defend", "capture", 
            "grid", "turn", "pass", "submit", "cancel", "adjacent", "diagonal", "horizontal", 
            "vertical", "strategy", "fortress", "battle", "territory", "claim"
        ]);
    }
}

// Start loading the dictionary immediately
loadDictionary();

// Function to check if a word is valid in the dictionary
function isValidWord(word) {
    // Convert the word to lowercase for case-insensitive comparison
    const lowercaseWord = word.toLowerCase();

    // Word must be at least 2 letters long
    if (lowercaseWord.length < 2) {
        console.log(`[isValidWord] "${word}" rejected: too short`);
        return false;
    }

    // If dictionary is still loading, block submission
    if (dictionaryLoading) {
        console.log(`[isValidWord] "${word}" rejected: dictionary is still loading`);
        return false;
    }

    // Use the dictionary if it's loaded
    if (dictionaryLoaded) {
        const result = DICTIONARY.has(lowercaseWord);
        console.log(`[isValidWord] "${word}" checked: ${result ? "valid" : "not in dictionary"}`);
        return result;
    }

    // If dictionary failed to load, fallback to basic validation (for dev/testing only)
    // You may want to disable this in production
    console.log(`[isValidWord] "${word}" fallback: dictionary not loaded, allowing for dev/testing`);
    return false;
}

// Function to check if a word is a prefix of another word in the played words list
function isPrefixOfPlayedWord(word, playedWords) {
    word = word.toLowerCase();
    for (let playedWord of playedWords) {
        playedWord = playedWord.toLowerCase();
        if (playedWord.startsWith(word) && playedWord !== word) {
            return true;
        }
    }
    return false;
}

// Function to check if a word has already been played
function isAlreadyPlayed(word, playedWords) {
    return playedWords.map(w => w.toLowerCase()).includes(word.toLowerCase());
}
