import os
import logging
from flask import Flask, render_template, request
from flask_socketio import SocketIO, emit, join_room, leave_room, disconnect
import random
import string
import threading

# Set up logging
logging.basicConfig(level=logging.DEBUG)

# Create Flask app
app = Flask(__name__)
app.secret_key = os.environ.get("SESSION_SECRET", "wordfortress-dev-key")

# Initialize SocketIO
socketio = SocketIO(app, cors_allowed_origins="*")

# In-memory storage for matches and players
matches = {}  # code: {players: {sid: name}, state: {...}, turn: sid, ...}
sid_to_code = {}  # sid: code

def generate_match_code():
    """Generate a unique 3-digit code as a string."""
    while True:
        code = ''.join(random.choices(string.digits, k=3))
        if code not in matches:
            return code

@app.route('/')
def index():
    """Render the main game page"""
    return render_template('index.html')

# --- SocketIO Events ---

@socketio.on('create_game')
def handle_create_game(data):
    name = data.get('name')
    grid = data.get('grid')  # Host may send grid
    settings = data.get('settings', {})
    logging.info(f"[CREATE_GAME] SID={request.sid} Name={name} Grid={grid} Settings={settings}")
    if not name:
        emit('error', {'message': 'Name required'})
        return
    code = generate_match_code()
    join_room(code)
    matches[code] = {
        'players': {request.sid: name},
        'player_names': {request.sid: name},
        'grid': grid,  # Store grid if provided
        'settings': settings,  # Store battle settings
        'state': None,  # Game state to be set later
        'turn': request.sid,
        'host': request.sid
    }
    sid_to_code[request.sid] = code
    logging.info(f"[CREATE_GAME] Created match code={code} Host SID={request.sid} Name={name} Settings={settings}")
    emit('game_created', {'code': code, 'name': name})

@socketio.on('join_game')
def handle_join_game(data):
    name = data.get('name')
    code = data.get('code')
    logging.info(f"[JOIN_GAME] SID={request.sid} Name={name} Code={code}")
    if not name or not code:
        emit('error', {'message': 'Name and code required'})
        return
    if code not in matches:
        emit('error', {'message': 'Invalid code'})
        return
    if len(matches[code]['players']) >= 2:
        emit('error', {'message': 'Game full'})
        return
    join_room(code)
    matches[code]['players'][request.sid] = name
    sid_to_code[request.sid] = code
    logging.info(f"[JOIN_GAME] Player joined match code={code} SID={request.sid} Name={name} Players={matches[code]['players']}")
    # Notify both players that the game is ready
    emit('game_joined', {'code': code, 'name': name}, room=request.sid)
    emit('player_joined', {'players': list(matches[code]['players'].values())}, room=code)
    # Broadcast the shared grid to both players
    grid = matches[code].get('grid')
    if grid:
        emit('shared_grid', {'grid': grid}, room=code)
    # If both players are present, initialize and broadcast game state
    if len(matches[code]['players']) == 2:
        if matches[code].get('state') is None:
            # Build initial state from grid
            matches[code]['state'] = {
                'grid': [[{'letter': l, 'owner': 0, 'fortified': False} for l in row] for row in matches[code]['grid']],
                'played_words': [],
                'turn': list(matches[code]['players'].keys())[0],  # First player starts
                'player_names': matches[code]['players'],
                'settings': matches[code].get('settings', {}),
                'current_player_sid': list(matches[code]['players'].keys())[0],
                'last_turn_passed': False,
                'game_over': False
            }
        logging.info(f"[JOIN_GAME] Broadcasting initial state to both players: {matches[code]['state']}")
        emit('state_synced', {'state': matches[code]['state']}, room=code)

@socketio.on('disconnect')
def handle_disconnect():
    sid = request.sid
    code = sid_to_code.get(sid)
    if code and code in matches:
        matches[code]['players'].pop(sid, None)
        if not matches[code]['players']:
            matches.pop(code)
        else:
            emit('player_left', {'sid': sid}, room=code)
    sid_to_code.pop(sid, None)

# Helper function to check and update fortification status on the server
def update_server_fortification(grid_state, grid_size):
    directions = [(-1, 0), (1, 0), (0, -1), (0, 1)] # Up, Down, Left, Right
    newly_fortified_tiles = []

    for r in range(grid_size):
        for c in range(grid_size):
            tile = grid_state[r][c]
            if tile['owner'] == 0: # Neutral tiles cannot be fortified
                tile['fortified'] = False
                continue

            is_fortified = True
            # A tile needs at least one neighbor to be potentially fortified by surrounding.
            # More importantly, it's fortified if ALL its orthogonal neighbors that EXIST are friendly.
            # If a tile is on an edge, it has fewer neighbors.
            # The core idea: are all *existing* orthogonal neighbors of the same color?

            has_at_least_one_orthogonal_neighbor = False
            for dr, dc in directions:
                nr, nc = r + dr, c + dc
                if 0 <= nr < grid_size and 0 <= nc < grid_size:
                    has_at_least_one_orthogonal_neighbor = True
                    if grid_state[nr][nc]['owner'] != tile['owner']:
                        is_fortified = False
                        break 
            
            if not has_at_least_one_orthogonal_neighbor and grid_size > 1: # Single tile on a 1x1 grid is not fortified by neighbors
                is_fortified = False


            # If it has no orthogonal neighbors (e.g. 1x1 grid), it cannot be fortified by them.
            # If it has neighbors, all must be friendly.
            if is_fortified and has_at_least_one_orthogonal_neighbor:
                 if not tile['fortified']: # Record if it just became fortified
                    newly_fortified_tiles.append({'row': r, 'col': c})
                 tile['fortified'] = True
            else:
                tile['fortified'] = False
    return newly_fortified_tiles


# --- Multiplayer Game Events ---

@socketio.on('submit_word')
def handle_submit_word(data):
    code = sid_to_code.get(request.sid)
    logging.info(f"[SUBMIT_WORD] SID={request.sid} Code={code} Data={data}")
    if not code or code not in matches:
        emit('error', {'message': 'Invalid match'})
        return
    match = matches[code]
    state = match['state']
    if not state:
        emit('error', {'message': 'Game state not initialized'})
        return
    # Use state['turn'] for turn validation
    if state['turn'] != request.sid:
        emit('error', {'message': 'Not your turn'})
        logging.info(f"[SUBMIT_WORD] Not your turn. SID={request.sid} Expected={state['turn']}")
        return

    move = data.get('move')
    word = move.get('word') if move else None
    tiles = move.get('tiles') if move else None

    # Validate move (basic: word length, not already played, etc.)
    if not word or len(word) < 2:
        emit('invalid_word', {'reason': 'too_short', 'message': 'Word too short'})
        logging.info(f"[SUBMIT_WORD] Invalid word (too short) SID={request.sid} Word={word}")
        return
    if word in state['played_words']:
        emit('invalid_word', {'reason': 'already_played', 'message': 'Word already played'})
        logging.info(f"[SUBMIT_WORD] Word already played SID={request.sid} Word={word}")
        return

    # Update grid with move (assign ownership)
    sids = list(match['players'].keys())
    current_player_sid = request.sid
    owner_num = 1 if current_player_sid == sids[0] else 2
    opponent_owner_num = 2 if owner_num == 1 else 1

    claimed_tiles_coords = [] # Keep track of successfully claimed tiles for this move

    for t in tiles:
        row, col = t.get('row'), t.get('col')
        if row is not None and col is not None:
            tile_to_claim = state['grid'][row][col]
            # Player can claim neutral tiles, their own tiles (no change),
            # or opponent's NON-FORTIFIED tiles.
            if tile_to_claim['owner'] == 0 or \
               tile_to_claim['owner'] == owner_num or \
               (tile_to_claim['owner'] == opponent_owner_num and not tile_to_claim['fortified']):
                tile_to_claim['owner'] = owner_num
                claimed_tiles_coords.append({'row': row, 'col': col})
            # If tile is opponent's and fortified, it's not claimed. No error, just word uses it.
    
    # If no tiles were actually claimable by the move (e.g., word only on opponent's fortified tiles)
    # this could be an edge case. For now, we assume a word implies intent to claim.
    # The game rules state "Claimed tiles change to your color (unless fortified by the opponent)."
    # This implies the word is still valid, but those specific tiles aren't captured.

    # Add word to played words
    state['played_words'].append(word)

    # Update fortification status for the entire grid
    # This must be done AFTER ownership changes from the current move are applied.
    grid_size = len(state['grid']) # Assuming square grid
    update_server_fortification(state['grid'], grid_size)

    # Check for game end condition: all tiles claimed
    all_tiles_claimed = True
    for r in range(grid_size):
        for c in range(grid_size):
            if state['grid'][r][c]['owner'] == 0: # 0 is NEUTRAL
                all_tiles_claimed = False
                break
        if not all_tiles_claimed:
            break
    
    if all_tiles_claimed:
        state['game_over'] = True
        logging.info(f"[SUBMIT_WORD] All tiles claimed. Game over. SID={request.sid} Code={code}")

    # Switch turn (only if game is not over)
    if not state.get('game_over', False):
        next_sid = [sid for sid in sids if sid != request.sid][0]
        state['turn'] = next_sid
        state['current_player_sid'] = next_sid
        state['last_turn_passed'] = False

    logging.info(f"[SUBMIT_WORD] SID={request.sid} played '{word}'. Next turn SID={state.get('turn')}. Game Over={state.get('game_over', False)}. State={state}")

    # Broadcast updated state to both players
    emit('state_synced', {'state': state}, room=code)

@socketio.on('pass_turn')
def handle_pass_turn():
    code = sid_to_code.get(request.sid)
    logging.info(f"[PASS_TURN] SID={request.sid} Code={code}")
    if not code or code not in matches:
        emit('error', {'message': 'Invalid match'})
        return
    match = matches[code]
    # Use state['turn'] for turn validation (not match['turn'])
    if match['state'] is None:
        match['state'] = {
            'grid': [[{'letter': l, 'owner': 0, 'fortified': False} for l in row] for row in match['grid']],
            'played_words': [],
            'turn': request.sid,
            'player_names': match['players'],
            'current_player_sid': request.sid,
            'last_turn_passed': False,
            'game_over': False
        }
    state = match['state']
    if state['turn'] != request.sid:
        emit('error', {'message': 'Not your turn'})
        return
    # Switch turn
    sids = list(match['players'].keys())
    next_sid = [sid for sid in sids if sid != request.sid][0]
    if state.get('last_turn_passed'):
        state['game_over'] = True
        logging.info(f"[PASS_TURN] Consecutive pass, game over. SID={request.sid} Code={code}")
    else:
        state['turn'] = next_sid
        state['current_player_sid'] = next_sid
        state['last_turn_passed'] = True
        logging.info(f"[PASS_TURN] SID={request.sid} passed. Next turn SID={next_sid}. State={state}")

    # Broadcast updated state to both players
    emit('state_synced', {'state': state}, room=code)

@socketio.on('sync_state')
def handle_sync_state(data):
    code = sid_to_code.get(request.sid)
    if not code or code not in matches:
        emit('error', {'message': 'Invalid match'})
        return
    # Broadcast the full game state to both players
    emit('state_synced', {'state': data.get('state')}, room=code)

@socketio.on('apply_penalty')
def handle_apply_penalty(data):
    code = sid_to_code.get(request.sid)
    logging.info(f"[APPLY_PENALTY] SID={request.sid} Code={code} Data={data}")
    if not code or code not in matches:
        emit('error', {'message': 'Invalid match for penalty'})
        return
    
    match = matches[code]
    state = match['state']
    if not state or state.get('game_over', False):
        emit('error', {'message': 'Game not active or already over'})
        return

    if state['turn'] != request.sid:
        emit('error', {'message': 'Not your turn to apply penalty'})
        return

    penalty_type = data.get('penalty_type')
    current_player_sid = request.sid
    sids = list(match['players'].keys())
    owner_num = 1 if current_player_sid == sids[0] else 2
    grid_size = len(state['grid'])

    if penalty_type == 'lose_tile':
        penalized = False
        player_tiles_coords = []
        for r_idx, row_data in enumerate(state['grid']):
            for c_idx, tile_data in enumerate(row_data):
                if tile_data['owner'] == owner_num and not tile_data['fortified']:
                    player_tiles_coords.append({'r': r_idx, 'c': c_idx})
        
        if player_tiles_coords:
            tile_to_lose = random.choice(player_tiles_coords)
            state['grid'][tile_to_lose['r']][tile_to_lose['c']]['owner'] = 0 # Set to NEUTRAL
            logging.info(f"[APPLY_PENALTY] Player {current_player_sid} lost tile at ({tile_to_lose['r']},{tile_to_lose['c']})")
            penalized = True
            # Recalculate fortifications as losing a tile might de-fortify others
            update_server_fortification(state['grid'], grid_size)
        
        if not penalized: # No tiles to lose, so they lose their turn instead
            logging.info(f"[APPLY_PENALTY] Player {current_player_sid} had no tiles to lose, will lose turn.")
            penalty_type = 'lose_turn' # Fall through to lose_turn logic

    if penalty_type == 'lose_turn':
        logging.info(f"[APPLY_PENALTY] Player {current_player_sid} loses turn.")
        # Effectively, this is a forced pass
        if state.get('last_turn_passed'): # Check if the *other* player passed last
            state['game_over'] = True
            logging.info(f"[APPLY_PENALTY] Forced pass results in consecutive pass. Game over. SID={request.sid} Code={code}")
        else:
            next_sid = [sid for sid in sids if sid != current_player_sid][0]
            state['turn'] = next_sid
            state['current_player_sid'] = next_sid
            state['last_turn_passed'] = True # This player's turn is now considered 'passed'
            # Do not reset last_turn_passed to False here, as it's a penalty pass.
            # It will be reset if the next player makes a valid word move.
    
    # Always broadcast the updated state
    emit('state_synced', {'state': state}, room=code)


# Additional events for game state sync, moves, etc. will be added in later milestones.
