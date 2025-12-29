# LLM Thought Process Visualization

A beautiful web-based visualization tool that displays LLM thoughts in a brain-like interface, featuring both short-term and long-term memory.

![Main View](screenshots/app-main-view.png)

![Memories View](screenshots/app-memories-view.png)

## Features

- 🧠 **Brain-like Visualization**: Thoughts appear and float around a brain-shaped canvas
- ⚡ **Real-time Updates**: WebSocket-based real-time thought streaming
- 💭 **Short-term Memory**: Thoughts fade away after a few seconds, simulating short-term memory
- 🗄️ **Long-term Memory**: SQLite database stores all thoughts for later retrieval
- 📊 **Statistics**: Track active thoughts, total memories, and thought rate
- 🎨 **Beautiful UI**: Modern, gradient-based design with smooth animations

## Requirements

- Python 3.7+
- An LLM server running on `http://127.0.0.1:1234`

## Installation

1. Install dependencies:
```bash
pip install -r requirements.txt
```

## Usage

1. Make sure your LLM server is running on `http://127.0.0.1:1234`

2. Start the visualization server:
```bash
python app.py
```

3. Open your browser and navigate to:
```
http://localhost:5000
```

4. Use the interface:
   - Enter a prompt and click "Send" to generate a single thought
   - Click "Start Streaming" to continuously generate thoughts
   - Click "View Memories" to see stored long-term memories
   - Click "Clear Thoughts" to remove all active thoughts

## How It Works

- **Short-term Memory**: Active thoughts appear on the canvas and automatically fade after 5 seconds
- **Long-term Memory**: All thoughts are saved to a SQLite database (`thoughts_memory.db`) with timestamps, categories, and importance scores
- **Neural Connections**: Nearby thoughts are visually connected, simulating neural pathways
- **Real-time Streaming**: Uses WebSocket (Socket.IO) for instant updates across all connected clients

## Configuration

You can modify the LLM server URL in `app.py`:
```python
LLM_SERVER_URL = "http://127.0.0.1:1234"
```

The server uses the LM Studio compatible endpoint:
- `/v1/chat/completions` (OpenAI-compatible format)

## Database

The SQLite database stores:
- **thoughts**: All generated thoughts with metadata
- **thought_connections**: Relationships between thoughts (for future expansion)

## License

MIT

