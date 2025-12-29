// Initialize Socket.IO connection
const socket = io();

// State management
let thoughts = new Map();
let thoughtCounter = 0;
let streamingActive = false;
let thoughtTimestamps = [];
let animationFrameId = null;

// DOM elements
const promptInput = document.getElementById('promptInput');
const sendBtn = document.getElementById('sendBtn');
const streamBtn = document.getElementById('streamBtn');
const stopBtn = document.getElementById('stopBtn');
const clearBtn = document.getElementById('clearBtn');
const memoriesBtn = document.getElementById('memoriesBtn');
const thoughtsContainer = document.getElementById('thoughtsContainer');
const brainCanvas = document.getElementById('brainCanvas');
const ctx = brainCanvas.getContext('2d');
const activeThoughtsSpan = document.getElementById('activeThoughts');
const totalMemoriesSpan = document.getElementById('totalMemories');
const thoughtRateSpan = document.getElementById('thoughtRate');
const memoriesModal = document.getElementById('memoriesModal');
const memoriesList = document.getElementById('memoriesList');
const closeModal = document.querySelector('.close');

// Set canvas size
function resizeCanvas() {
    brainCanvas.width = thoughtsContainer.offsetWidth;
    brainCanvas.height = thoughtsContainer.offsetHeight;
    drawBrain();
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Draw brain background
function drawBrain() {
    ctx.clearRect(0, 0, brainCanvas.width, brainCanvas.height);
    
    // Draw brain-like shape
    const centerX = brainCanvas.width / 2;
    const centerY = brainCanvas.height / 2;
    const radius = Math.min(brainCanvas.width, brainCanvas.height) * 0.35;
    
    // Left hemisphere
    ctx.beginPath();
    ctx.arc(centerX - radius * 0.3, centerY, radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 2;
    ctx.stroke();
    
    // Right hemisphere
    ctx.beginPath();
    ctx.arc(centerX + radius * 0.3, centerY, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    
    // Draw neural network connections
    drawNeuralConnections();
}

function drawNeuralConnections() {
    const thoughtArray = Array.from(thoughts.values());
    if (thoughtArray.length < 2) return;
    
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1;
    
    // Connect nearby thoughts
    for (let i = 0; i < thoughtArray.length; i++) {
        for (let j = i + 1; j < thoughtArray.length; j++) {
            const thought1 = thoughtArray[i];
            const thought2 = thoughtArray[j];
            
            const dx = thought1.x - thought2.x;
            const dy = thought1.y - thought2.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            if (distance < 200) {
                ctx.beginPath();
                ctx.moveTo(thought1.x, thought1.y);
                ctx.lineTo(thought2.x, thought2.y);
                ctx.stroke();
            }
        }
    }
}

// Create a new thought element
function createThought(thoughtData) {
    const thought = document.createElement('div');
    thought.className = 'thought';
    thought.id = thoughtData.id;
    thought.textContent = thoughtData.content;
    
    // Random position within brain area
    const centerX = brainCanvas.width / 2;
    const centerY = brainCanvas.height / 2;
    const radius = Math.min(brainCanvas.width, brainCanvas.height) * 0.35;
    
    const angle = Math.random() * Math.PI * 2;
    const distance = Math.random() * radius;
    thoughtData.x = centerX + Math.cos(angle) * distance;
    thoughtData.y = centerY + Math.sin(angle) * distance;
    
    thought.style.left = thoughtData.x + 'px';
    thought.style.top = thoughtData.y + 'px';
    
    // Add floating animation
    animateThought(thought, thoughtData);
    
    thoughtsContainer.appendChild(thought);
    thoughts.set(thoughtData.id, thoughtData);
    
    // Track timestamp for rate calculation
    thoughtTimestamps.push(Date.now());
    updateStats();
    
    // Remove thought after lifespan
    setTimeout(() => {
        fadeThought(thoughtData.id);
    }, (thoughtData.lifespan || 5) * 1000);
    
    // Redraw connections
    drawBrain();
}

// Animate thought floating
function animateThought(element, thoughtData) {
    let startX = thoughtData.x;
    let startY = thoughtData.y;
    let offsetX = 0;
    let offsetY = 0;
    let time = 0;
    
    function animate() {
        if (!thoughts.has(thoughtData.id)) return;
        
        time += 0.02;
        offsetX = Math.sin(time) * 10;
        offsetY = Math.cos(time * 0.7) * 10;
        
        element.style.left = (startX + offsetX) + 'px';
        element.style.top = (startY + offsetY) + 'px';
        
        requestAnimationFrame(animate);
    }
    
    animate();
}

// Fade out thought
function fadeThought(thoughtId) {
    const thought = document.getElementById(thoughtId);
    if (thought) {
        thought.classList.add('fading');
        setTimeout(() => {
            if (thought.parentNode) {
                thought.parentNode.removeChild(thought);
            }
            thoughts.delete(thoughtId);
            updateStats();
            drawBrain();
        }, 1000);
    }
}

// Update statistics
function updateStats() {
    activeThoughtsSpan.textContent = thoughts.size;
    
    // Calculate thought rate (per minute)
    const oneMinuteAgo = Date.now() - 60000;
    const recentThoughts = thoughtTimestamps.filter(ts => ts > oneMinuteAgo);
    thoughtRateSpan.textContent = recentThoughts.length + '/min';
    
    // Clean old timestamps
    thoughtTimestamps = thoughtTimestamps.filter(ts => ts > oneMinuteAgo);
}

// Socket.IO event handlers
socket.on('connect', () => {
    console.log('Connected to server');
});

socket.on('new_thought', (thoughtData) => {
    createThought(thoughtData);
});

socket.on('memory_sync', (data) => {
    if (data.thoughts) {
        data.thoughts.forEach(thought => {
            if (!thoughts.has(thought.id)) {
                createThought(thought);
            }
        });
    }
});

// Event listeners
sendBtn.addEventListener('click', () => {
    const prompt = promptInput.value.trim();
    if (!prompt) return;
    
    fetch('/api/query', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ prompt })
    })
    .then(res => res.json())
    .then(data => {
        createThought(data);
        promptInput.value = '';
    })
    .catch(err => console.error('Error:', err));
});

promptInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        sendBtn.click();
    }
});

streamBtn.addEventListener('click', () => {
    const prompt = promptInput.value.trim() || 'Continue thinking...';
    
    fetch('/api/start_streaming', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ 
            prompt,
            interval: 3.0
        })
    })
    .then(res => res.json())
    .then(data => {
        streamingActive = true;
        streamBtn.disabled = true;
        stopBtn.disabled = false;
    })
    .catch(err => console.error('Error:', err));
});

stopBtn.addEventListener('click', () => {
    streamingActive = false;
    streamBtn.disabled = false;
    stopBtn.disabled = true;
});

clearBtn.addEventListener('click', () => {
    thoughts.forEach((thought, id) => {
        fadeThought(id);
    });
    thoughts.clear();
    updateStats();
    drawBrain();
});

memoriesBtn.addEventListener('click', () => {
    fetch('/api/memories')
        .then(res => res.json())
        .then(memories => {
            memoriesList.innerHTML = '';
            totalMemoriesSpan.textContent = memories.length;
            
            if (memories.length === 0) {
                memoriesList.innerHTML = '<p>No memories stored yet.</p>';
            } else {
                memories.forEach(memory => {
                    const memoryItem = document.createElement('div');
                    memoryItem.className = 'memory-item';
                    
                    const date = new Date(memory.timestamp * 1000);
                    memoryItem.innerHTML = `
                        <div class="memory-content">${memory.content}</div>
                        <div class="memory-meta">
                            <span>${memory.category}</span>
                            <span>${date.toLocaleString()}</span>
                        </div>
                    `;
                    memoriesList.appendChild(memoryItem);
                });
            }
            
            memoriesModal.style.display = 'block';
        })
        .catch(err => console.error('Error:', err));
});

closeModal.addEventListener('click', () => {
    memoriesModal.style.display = 'none';
});

window.addEventListener('click', (e) => {
    if (e.target === memoriesModal) {
        memoriesModal.style.display = 'none';
    }
});

// Continuous animation loop
function animate() {
    drawBrain();
    animationFrameId = requestAnimationFrame(animate);
}

animate();

