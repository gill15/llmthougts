from flask import Flask, render_template, request, jsonify
from flask_socketio import SocketIO, emit
import requests
import json
import sqlite3
import threading
import time
from datetime import datetime
from collections import deque
import uuid

app = Flask(__name__)
app.config['SECRET_KEY'] = 'llm-thought-process-secret'
socketio = SocketIO(app, cors_allowed_origins="*", async_mode='threading')

# Configuration
LLM_SERVER_URL = "http://127.0.0.1:1234"
DB_NAME = "thoughts_memory.db"

# Short-term memory (active thoughts)
short_term_memory = deque(maxlen=50)  # Last 50 thoughts

# Initialize database for long-term memory
def init_db():
    conn = sqlite3.connect(DB_NAME)
    c = conn.cursor()
    c.execute('''CREATE TABLE IF NOT EXISTS thoughts
                 (id TEXT PRIMARY KEY,
                  content TEXT,
                  timestamp REAL,
                  category TEXT,
                  importance REAL)''')
    c.execute('''CREATE TABLE IF NOT EXISTS thought_connections
                 (id1 TEXT,
                  id2 TEXT,
                  strength REAL,
                  FOREIGN KEY(id1) REFERENCES thoughts(id),
                  FOREIGN KEY(id2) REFERENCES thoughts(id))''')
    conn.commit()
    conn.close()

init_db()

def save_to_long_term_memory(thought_content, category="general", importance=0.5):
    """Save a thought to long-term memory database"""
    conn = sqlite3.connect(DB_NAME)
    c = conn.cursor()
    thought_id = str(uuid.uuid4())
    timestamp = time.time()
    
    c.execute('''INSERT INTO thoughts (id, content, timestamp, category, importance)
                 VALUES (?, ?, ?, ?, ?)''',
              (thought_id, thought_content, timestamp, category, importance))
    conn.commit()
    conn.close()
    return thought_id

def get_recent_long_term_memories(limit=100):
    """Retrieve recent thoughts from long-term memory"""
    conn = sqlite3.connect(DB_NAME)
    c = conn.cursor()
    c.execute('''SELECT id, content, timestamp, category, importance
                 FROM thoughts
                 ORDER BY timestamp DESC
                 LIMIT ?''', (limit,))
    results = c.fetchall()
    conn.close()
    return [{
        'id': r[0],
        'content': r[1],
        'timestamp': r[2],
        'category': r[3],
        'importance': r[4]
    } for r in results]

def query_llm(prompt):
    """Query the local LLM server (LM Studio)"""
    try:
        # LM Studio uses OpenAI-compatible API format
        # First, try to get available models to use the first one
        try:
            models_response = requests.get(f"{LLM_SERVER_URL}/v1/models", timeout=5)
            if models_response.status_code == 200:
                models_data = models_response.json()
                if 'data' in models_data and len(models_data['data']) > 0:
                    model_name = models_data['data'][0].get('id', '')
                else:
                    model_name = None
            else:
                model_name = None
        except:
            model_name = None
        
        # Build request payload
        payload = {
            "messages": [
                {
                    "role": "user",
                    "content": prompt
                }
            ],
            "max_tokens": 150,
            "temperature": 0.7,
            "stream": False
        }
        
        # Add model name if available (LM Studio will use default if not specified)
        if model_name:
            payload["model"] = model_name
        
        response = requests.post(
            f"{LLM_SERVER_URL}/v1/chat/completions",
            json=payload,
            timeout=30,
            headers={"Content-Type": "application/json"}
        )
        
        if response.status_code == 200:
            data = response.json()
            # Extract response from OpenAI-compatible format
            if 'choices' in data and len(data['choices']) > 0:
                message = data['choices'][0].get('message', {})
                content = message.get('content', '')
                if content:
                    return content.strip()
            
            # Fallback: try to extract any text response
            return str(data).strip()
        else:
            return f"LLM Error: {response.status_code} - {response.text[:100]}"
            
    except requests.exceptions.Timeout:
        return "LLM request timed out"
    except requests.exceptions.ConnectionError:
        return "Cannot connect to LLM server. Is it running on port 1234?"
    except Exception as e:
        return f"Error: {str(e)}"

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/query', methods=['POST'])
def api_query():
    """API endpoint to query the LLM and generate thoughts"""
    data = request.json
    prompt = data.get('prompt', 'Think about this...')
    
    # Query LLM
    response = query_llm(prompt)
    
    # Create thought object
    thought = {
        'id': str(uuid.uuid4()),
        'content': response,
        'timestamp': time.time(),
        'x': None,  # Will be set by frontend
        'y': None,  # Will be set by frontend
        'lifespan': 5.0,  # Seconds before fading
        'importance': 0.5
    }
    
    # Add to short-term memory
    short_term_memory.append(thought)
    
    # Save to long-term memory
    save_to_long_term_memory(response, importance=0.5)
    
    # Emit to all connected clients
    socketio.emit('new_thought', thought)
    
    return jsonify(thought)

@app.route('/api/memories', methods=['GET'])
def api_memories():
    """Get long-term memories"""
    limit = request.args.get('limit', 100, type=int)
    memories = get_recent_long_term_memories(limit)
    return jsonify(memories)

@app.route('/api/start_streaming', methods=['POST'])
def start_streaming():
    """Start continuous thought streaming"""
    data = request.json
    prompt = data.get('prompt', 'Continue thinking...')
    interval = data.get('interval', 3.0)  # seconds between thoughts
    
    def stream_thoughts():
        while True:
            response = query_llm(f"{prompt} (brief thought)")
            thought = {
                'id': str(uuid.uuid4()),
                'content': response[:100],  # Limit length
                'timestamp': time.time(),
                'x': None,
                'y': None,
                'lifespan': 5.0,
                'importance': 0.5
            }
            short_term_memory.append(thought)
            save_to_long_term_memory(response, importance=0.5)
            socketio.emit('new_thought', thought)
            time.sleep(interval)
    
    thread = threading.Thread(target=stream_thoughts, daemon=True)
    thread.start()
    
    return jsonify({'status': 'streaming_started'})

@socketio.on('connect')
def handle_connect():
    """Handle client connection"""
    emit('connected', {'message': 'Connected to thought stream'})
    # Send current short-term memory
    emit('memory_sync', {'thoughts': list(short_term_memory)})

@socketio.on('disconnect')
def handle_disconnect():
    print('Client disconnected')

if __name__ == '__main__':
    print(f"Starting Thought Process Visualization Server...")
    print(f"LLM Server: {LLM_SERVER_URL}")
    print(f"Open http://localhost:5000 in your browser")
    socketio.run(app, debug=True, port=5000)

