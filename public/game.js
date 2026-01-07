const canvas = document.getElementById("pongCanvas");
const ctx = canvas.getContext("2d");
const rankingList = document.getElementById("ranking-list");
const streakDisplay = document.getElementById("streakDisplay");
const activeSounds = new Set();
// Configuração de performance
const FPS = 120;
const frameDelay = 1000 / FPS;
let lastTime = 0;
let animationFrameId = null;

let lastInputTime = 0;
const INPUT_COOLDOWN = 200;

const INITIAL_BALL_SPEED_X = 3.5;
const INITIAL_BALL_SPEED_Y = 1.2;
let ballIsFrozen = false;
let ballFreezeTime = 0;
const FREEZE_DURATION = 1000; 
let currentPlayer = 1;
let player1Sigla = "AAAAA";
let player2Sigla = "AAAAA";
let currentSigla = "AAAAA";
let currentCharIndex = 0;
let enteringInitials = true;
let siglasUsadasNaPartida = [];
let pendingSpeedX = 0;
let pendingSpeedY = 0;

// Variáveis do jogo
let player1Score = 0;
let player2Score = 0;
let consecutiveHits = 0;
let lastPlayer = null;
let streakVisible = false;

const paddleHeight = 80;
const paddleWidth = 10;
let paddle1Y = (canvas.height - paddleHeight) / 2;
let paddle2Y = (canvas.height - paddleHeight) / 2;
let ballX = canvas.width / 2;
let ballY = canvas.height / 2;

let ballSpeedX = 3;
let ballSpeedY = 1;

let moveUp1 = false;
let moveDown1 = false;
let moveUp2 = false;
let moveDown2 = false;
let enterPressed = false;

const player1Element = document.getElementById("player1");
const player2Element = document.getElementById("player2");

// WebSocket
let socket;
let isSocketConnected = false;

// Elementos pré-renderizados
const preloaded = {
    ballGradient: null,
    paddleGradient: null,
    centerLinePattern: null
};

// Efeitos visuais
const particles = [];
const hitEffects = [];

// Funções de áudio
function playSound(soundId, volume = 1.0, playbackRate = 1.0) {
    if (!window.audioContext || !window.audioBuffers?.[soundId]) return;
    
    const source = window.audioContext.createBufferSource();
    source.buffer = window.audioBuffers[soundId];
    source.playbackRate.value = playbackRate; // Controla o pitch/velocidade
    
    const gainNode = window.audioContext.createGain();
    gainNode.gain.value = volume;
    
    source.connect(gainNode);
    gainNode.connect(window.audioContext.destination);
    source.start(0);
}

// Conecta WebSocket
function connectWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    socket = new WebSocket(`${protocol}//${host}`);

    socket.onopen = () => {
        isSocketConnected = true;
        console.log('WebSocket conectado');
    };

    socket.onmessage = (event) => {
        const message = JSON.parse(event.data);
        
        if (message.type === 'controls') {
            handleControls(message.data);
        } else if (message.type === 'ranking') {
            updateRankingUI(message.data);
        }
    };

    socket.onclose = () => {
        isSocketConnected = false;
        console.log('WebSocket desconectado, tentando reconectar...');
        setTimeout(connectWebSocket, 3000);
    };

    socket.onerror = (error) => {
        console.error('Erro WebSocket:', error);
    };
}

// Manipula controles recebidos
function handleControls(data) {
    if (enteringInitials) {
        const player = currentPlayer === 1 ? data.player1 : data.player2;
        
        if (player.up) handleInitialsInput('up');
        if (player.down) handleInitialsInput('down');
        if (player.left) handleInitialsInput('left');
        if (player.right) handleInitialsInput('right');
        
        if ((player.btn1 || player.btn2) && !enterPressed) {
            enterPressed = true;
            handleInitialsInput('enter');
        } else if (!player.btn1 && !player.btn2) {
            enterPressed = false;
        }
    } else {
        moveUp1 = data.player1.up;
        moveDown1 = data.player1.down;
        moveUp2 = data.player2.up;
        moveDown2 = data.player2.down;
    }
}

// Atualiza UI do ranking
function updateRankingUI(players) {
    rankingList.innerHTML = '';
    
    if (players.length === 0) {
        const li = document.createElement("li");
        li.textContent = "Nenhum jogador registrado ainda";
        rankingList.appendChild(li);
    } else {
        players.slice(0, 10).forEach((jogador, index) => {
            const li = document.createElement("li");
            
            let prefix = '';
            if (index === 0) {
                prefix = '🥇 ';
                li.classList.add('ouro');
            } else if (index === 1) {
                prefix = '🥈 ';
                li.classList.add('prata');
            } else if (index === 2) {
                prefix = '🥉 ';
                li.classList.add('bronze');
            }
            
            li.textContent = `${prefix}${index + 1}. ${jogador.sigla}: ${jogador.pontuacao}`;
            rankingList.appendChild(li);
        });
    }
}

// Pré-renderização
function preRenderElements() {
    const ballGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, 8);
    ballGrad.addColorStop(0, '#fff');
    ballGrad.addColorStop(1, '#aaa');
    preloaded.ballGradient = ballGrad;

    const paddleGrad = ctx.createLinearGradient(0, 0, paddleWidth, 0);
    paddleGrad.addColorStop(0, '#ccc');
    paddleGrad.addColorStop(0.5, '#fff');
    paddleGrad.addColorStop(1, '#ccc');
    preloaded.paddleGradient = paddleGrad;

    const lineCanvas = document.createElement('canvas');
    lineCanvas.width = 10;
    lineCanvas.height = 10;
    const lineCtx = lineCanvas.getContext('2d');
    lineCtx.strokeStyle = '#333';
    lineCtx.setLineDash([3, 3]);
    lineCtx.beginPath();
    lineCtx.moveTo(5, 0);
    lineCtx.lineTo(5, 10);
    lineCtx.stroke();
    preloaded.centerLinePattern = ctx.createPattern(lineCanvas, 'repeat');
}

// Redimensionamento
function handleResize() {
    const maxWidth = Math.min(800, window.innerWidth - 40);
    const scale = maxWidth / 800;
    
    canvas.style.width = `${maxWidth}px`;
    canvas.style.height = `${400 * scale}px`;
    
    document.querySelector('.score-board').style.width = `${maxWidth}px`;
}

// Função para entrada de iniciais
function handleInitialsInput(key) {
    if (!enteringInitials) return;

    const now = performance.now();
    if (now - lastInputTime < INPUT_COOLDOWN) return;
    lastInputTime = now;
    
    if (key === "ArrowUp" || key === 'up') {
        let charCode = currentSigla.charCodeAt(currentCharIndex);
        if (charCode === 57) charCode = 63;
        else if (charCode === 63) charCode = 33;
        else if (charCode === 33) charCode = 65;
        else if (charCode === 90) charCode = 48;
        else charCode++;
        playSound('move', 0.3);
        currentSigla = currentSigla.substring(0, currentCharIndex) + 
                      String.fromCharCode(charCode) + 
                      currentSigla.substring(currentCharIndex + 1);
        
    } 
    else if (key === "ArrowDown" || key === 'down') {
        let charCode = currentSigla.charCodeAt(currentCharIndex);
        if (charCode === 33) charCode = 63;
        else if (charCode === 63) charCode = 57;
        else if (charCode === 48) charCode = 90;
        else if (charCode === 65) charCode = 33;
        else charCode--;
        playSound('move', 0.3);
        currentSigla = currentSigla.substring(0, currentCharIndex) + 
                      String.fromCharCode(charCode) + 
                      currentSigla.substring(currentCharIndex + 1);
        
    }
    else if (key === "ArrowLeft" || key === 'left') {
        playSound('move', 0.3);
        currentCharIndex = Math.max(0, currentCharIndex - 1);
        
    } 
    else if (key === "ArrowRight" || key === 'right') {
        playSound('move', 0.3);
        currentCharIndex = Math.min(4, currentCharIndex + 1);
        
    } 
    else if (key === "Enter" || key === 'enter') {
        if (siglasUsadasNaPartida.includes(currentSigla)) {
            alert("Esta sigla já está sendo usada nesta partida! Escolha outra.");
            return;
        }
        
        playSound('confirm', 0.7);
        
        if (currentPlayer === 1) {
            player1Sigla = currentSigla;
            siglasUsadasNaPartida.push(player1Sigla);
            player1Element.innerHTML = `${player1Sigla}: <span>${player1Score}</span>`; 
            currentPlayer = 2;
            currentSigla = "AAAAA";
            currentCharIndex = 0;
        } else {
            player2Sigla = currentSigla;
            siglasUsadasNaPartida.push(player2Sigla);
            player2Element.innerHTML = `${player2Sigla}: <span>${player2Score}</span>`; 
            enteringInitials = false;
            showCountdown();
        }
    }
    
    drawInitialsScreen();
}

function drawInitialsScreen() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Desenha "JOGADOR X" com cor condicional
    ctx.font = "30px 'Press Start 2P'";
    ctx.textAlign = "center";
    
    // Cor do jogador 1 (vermelho) e jogador 2 (azul)
    const playerColor = currentPlayer === 1 ? '#ff0000' : '#0066ff';
    const playerShadow = currentPlayer === 1 ? 'rgba(255, 0, 0, 0.5)' : 'rgba(0, 102, 255, 0.5)';
    
    // Texto do jogador com sombra
    ctx.shadowColor = playerShadow;
    ctx.shadowBlur = 10;
    ctx.fillStyle = playerColor;
    ctx.fillText(`JOGADOR ${currentPlayer}`, canvas.width/2, 80);
    
    // Reseta sombra para o resto dos textos
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#fff";
    ctx.fillText("INSIRA SUA SIGLA", canvas.width/2, 120);
    
    ctx.font = "40px 'Press Start 2P'";
    for (let i = 0; i < 5; i++) {
        if (i === currentCharIndex) {
            ctx.fillStyle = "#ff0";
        } else {
            ctx.fillStyle = "#fff";
        }
        ctx.fillText(currentSigla[i], canvas.width/2 - 100 + i*50, 180);
    }
    
    ctx.fillStyle = "#aaa";
    ctx.font = "16px 'Press Start 2P'";
    ctx.fillText("Analógico ↑↓: Muda caractere (A-Z, 0-9, ?!)", canvas.width/2, 250);
    ctx.fillText("Analógico ←→: Muda letra", canvas.width/2, 280);
    ctx.fillText("Push Button: Confirma", canvas.width/2, 310);
}

async function salvarPontuacao(sigla, pontos) {
    try {
        const response = await fetch("/salvar", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sigla, pontos })
        });
        return await response.json();
    } catch (err) {
        console.error("Erro ao salvar pontuação:", err);
        return null;
    }
}

function updateScoreAndSave(player) {
    const pontos = consecutiveHits > 0 ? consecutiveHits : 1;
    const sigla = player === 1 ? player1Sigla : player2Sigla;
    const novoScore = player === 1 ? (player1Score += pontos) : (player2Score += pontos);

    if (player === 1) {
        player1Element.innerHTML = `${sigla}: <span>${novoScore}</span>`; 
    } else {
        player2Element.innerHTML = `${sigla}: <span>${novoScore}</span>`;
    }

    salvarPontuacao(sigla, novoScore);
    consecutiveHits = 0;
}

function createGoalEffect(x, y, player) {
    const color = player === 1 ? 'rgba(255, 0, 0, 0.7)' : 'rgba(0, 102, 255, 0.7)';
    hitEffects.push({
        x: x,
        y: y,
        radius: 10,
        maxRadius: 200,
        alpha: 1,
        color: color,
        player: player
    });
    
    // Efeito de flash no canvas
    canvas.classList.add("flash-effect");
    setTimeout(() => canvas.classList.remove("flash-effect"), 300);
    
    // Som de gol
    playSound('goal', 0.8);
}

function resetBall() {
    ballX = canvas.width / 2;
    ballY = canvas.height / 2;
    ballSpeedX = 0;
    ballSpeedY = 0;
    consecutiveHits = 0;
    
    ballIsFrozen = true;
    ballFreezeTime = performance.now();

    pendingSpeedX = (Math.random() > 0.5 ? 1 : -1) * INITIAL_BALL_SPEED_X;
    pendingSpeedY = (Math.random() > 0.5 ? 1 : -1) * INITIAL_BALL_SPEED_Y;

    hideStreakDisplay();
}

function createPaddleParticles(paddleX, paddleY) {
    for (let i = 0; i < 10; i++) {
        particles.push({
            x: paddleX,
            y: paddleY + Math.random() * paddleHeight,
            radius: 1 + Math.random() * 2,
            color: '#fff',
            speedX: (Math.random() - 0.5) * 3,
            speedY: (Math.random() - 0.5) * 3,
            life: 30 + Math.random() * 20
        });
    }
}

function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.speedX;
        p.y += p.speedY;
        p.life--;
        
        if (p.life <= 0) {
            particles.splice(i, 1);
        }
    }
    
    for (let i = hitEffects.length - 1; i >= 0; i--) {
        const e = hitEffects[i];
        e.radius += 4;
        e.alpha -= 0.03;
        
        if (e.alpha <= 0 || e.radius >= e.maxRadius) {
            hitEffects.splice(i, 1);
        }
    }
}

function drawParticles() {
    particles.forEach(p => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.life / 50;
        ctx.fill();
        ctx.globalAlpha = 1;
    });
    
    hitEffects.forEach(e => {
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
        
        const gradient = ctx.createRadialGradient(
            e.x, e.y, 0,
            e.x, e.y, e.radius
        );
        gradient.addColorStop(0, e.color);
        gradient.addColorStop(1, 'transparent');
        
        ctx.fillStyle = gradient;
        ctx.globalAlpha = e.alpha * 0.7;
        ctx.fill();
        ctx.globalAlpha = 1;
    });
}

function update() {
    const paddleSpeed = 5;
    
    if (ballIsFrozen && (performance.now() - ballFreezeTime) > FREEZE_DURATION) {
        ballIsFrozen = false;
        ballSpeedX = pendingSpeedX;
        ballSpeedY = pendingSpeedY;
    }
    
    if (moveUp1) paddle1Y = Math.max(0, paddle1Y - paddleSpeed);
    if (moveDown1) paddle1Y = Math.min(canvas.height - paddleHeight, paddle1Y + paddleSpeed);
    if (moveUp2) paddle2Y = Math.max(0, paddle2Y - paddleSpeed);
    if (moveDown2) paddle2Y = Math.min(canvas.height - paddleHeight, paddle2Y + paddleSpeed);

    if (!ballIsFrozen) {
        ballX += ballSpeedX;
        ballY += ballSpeedY;

        if (ballY <= 8 || ballY >= canvas.height - 8) {
            ballSpeedY *= -1;
            playSound('wall-hit', 0.5);
            
            // Efeito visual ao bater nas paredes
            for (let i = 0; i < 5; i++) {
                particles.push({
                    x: ballX,
                    y: ballY,
                    radius: 1 + Math.random() * 2,
                    color: '#fff',
                    speedX: (Math.random() - 0.5) * 2,
                    speedY: (Math.random() - 0.5) * 2,
                    life: 20 + Math.random() * 10
                });
            }
        }

        if (ballX - 8 <= paddleWidth && 
            ballY + 8 >= paddle1Y && 
            ballY - 8 <= paddle1Y + paddleHeight) {
            ballSpeedX = Math.abs(ballSpeedX) * 1.08;
            consecutiveHits++;
            playSound('paddle-hit', 0.6);
            updateStreakDisplay();
            ballX = paddleWidth + 8;
            createPaddleParticles(paddleWidth, paddle1Y);
        } 
        else if (ballX + 8 >= canvas.width - paddleWidth && 
                 ballY + 8 >= paddle2Y && 
                 ballY - 8 <= paddle2Y + paddleHeight) {
            ballSpeedX = -Math.abs(ballSpeedX) * 1.08;
            consecutiveHits++;
            playSound('paddle-hit', 0.6);
            updateStreakDisplay(); 
            ballX = canvas.width - paddleWidth - 8;
            createPaddleParticles(canvas.width - paddleWidth, paddle2Y);
        }
        else if (ballX < 0) {
            createGoalEffect(0, ballY, 2); // Efeito no lado esquerdo
            hideStreakDisplay();
            updateScoreAndSave(2);
            resetBall();
        } 
        else if (ballX > canvas.width) {
            createGoalEffect(canvas.width, ballY, 1); // Efeito no lado direito
            hideStreakDisplay();
            updateScoreAndSave(1);
            resetBall();
        }
    }
    
    updateParticles();
}

function updateStreakDisplay() {
    if (consecutiveHits >= 2) {
        streakDisplay.textContent = `Streak: ${consecutiveHits}`;
        
        if (!streakVisible) {
            streakDisplay.classList.add("visible");
            streakVisible = true;
        }
        
        streakDisplay.classList.add("pop");
        
        // Calcula o pitch baseado no número de streaks (aumenta 0.1 a cada 5 hits)
        const pitch = 1.0 + Math.floor(consecutiveHits / 5) * 0.1;
        
        // Limita o pitch máximo para não ficar muito estridente
        const finalPitch = Math.min(pitch, 1.5); // Máximo de 1.5x o pitch original
        
        playSound('streak', 0.8, finalPitch);
        
        // Efeitos visuais
        for (let i = 0; i < 15; i++) {
            particles.push({
                x: canvas.width / 2,
                y: canvas.height + 20,
                radius: 1 + Math.random() * 3,
                color: '#aa00ff',
                speedX: (Math.random() - 0.5) * 4,
                speedY: -2 - Math.random() * 3,
                life: 40 + Math.random() * 20
            });
        }
        
        setTimeout(() => streakDisplay.classList.remove("pop"), 300);
    }
}

function hideStreakDisplay() {
    streakDisplay.classList.remove("visible", "pop");
    streakVisible = false;
}

let countdown = 4;
let gameStarted = false;

function showCountdown() {
    // Toca o som IMEDIATAMENTE quando a contagem começa (apenas na primeira chamada)
    if (countdown === 4) {
        setTimeout(() => playSound('countdown', 0.8), 300);
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    ctx.fillStyle = "#ff0";
    ctx.font = "50px 'Press Start 2P'";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(countdown > 0 ? countdown : "GO!", canvas.width / 2, canvas.height / 2);

    // Efeito visual no "GO!"
    if (countdown === 0) {
        for (let i = 0; i < 20; i++) {
            particles.push({
                x: canvas.width / 2,
                y: canvas.height / 2,
                radius: 2 + Math.random() * 4,
                color: '#ff0',
                speedX: (Math.random() - 0.5) * 12,
                speedY: (Math.random() - 0.5) * 12,
                life: 40 + Math.random() * 30
            });
        }
    }

    if (countdown > 0) {
        countdown--;
        setTimeout(showCountdown, 1000);
    } else {
        gameStarted = true;
        resetBall();
        lastTime = performance.now();
        animationFrameId = requestAnimationFrame(gameLoop);
    }
}

function draw() {
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Linha central
    ctx.beginPath();
    ctx.setLineDash([10, 10]);
    ctx.moveTo(canvas.width/2, 0);
    ctx.lineTo(canvas.width/2, canvas.height);
    ctx.strokeStyle = '#444';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.setLineDash([]);

    // Raquetes
    ctx.fillStyle = preloaded.paddleGradient;
    ctx.fillRect(0, paddle1Y, paddleWidth, paddleHeight);
    ctx.fillRect(canvas.width - paddleWidth, paddle2Y, paddleWidth, paddleHeight);
    
    // Bola
    ctx.save();
    ctx.translate(ballX, ballY);
    ctx.fillStyle = preloaded.ballGradient;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    
    // Partículas e efeitos
    drawParticles();
}

function gameLoop(timestamp) {
    if (!gameStarted) {
        cancelAnimationFrame(animationFrameId);
        return;
    }
    
    update();
    draw();
    animationFrameId = requestAnimationFrame(gameLoop);
}

// Inicialização
window.addEventListener('DOMContentLoaded', () => {
    // Resolve o estado suspenso do AudioContext em navegadores móveis
    document.addEventListener('click', () => {
        if (window.audioContext && window.audioContext.state === 'suspended') {
            window.audioContext.resume();
        }
    }, { once: true });
    
    connectWebSocket();
    preRenderElements();
    handleResize();
    window.addEventListener('resize', handleResize);
    hideStreakDisplay();
    drawInitialsScreen();
});