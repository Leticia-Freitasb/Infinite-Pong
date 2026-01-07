const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const compression = require('compression');
const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');
const WebSocket = require('ws');

const app = express();
const PORT = 3000;

// Configuração do Express
app.use(compression());
app.use(express.static(path.join(__dirname, 'public'), {
    maxAge: '1d',
    etag: false
}));
app.use(express.json());

// Configuração da Porta Serial
const port = new SerialPort({ 
    path: '/dev/ttyACM0',
    baudRate: 9600,
    autoOpen: true
});

const parser = port.pipe(new ReadlineParser({ delimiter: '\n' }));

// Estado dos Controles
let controls = {
    player1: { up: 0, down: 0, left: 0, right: 0, btn1: 0, btn2: 0 },
    player2: { up: 0, down: 0, left: 0, right: 0, btn1: 0, btn2: 0 }
};

// Banco de Dados SQLite
const db = new sqlite3.Database('./pong.db', (err) => {
    if (err) console.error('Erro no banco de dados:', err.message);
    else console.log('Banco de dados conectado');
});

db.run(`CREATE TABLE IF NOT EXISTS jogadores (
    sigla TEXT PRIMARY KEY,
    pontuacao INTEGER
);`);

// Cache do Ranking
let rankingCache = null;
let lastCacheUpdate = 0;
const CACHE_DURATION = 10000;

// Inicia o servidor HTTP
const server = app.listen(PORT, () => {
    console.log(`Servidor rodando em http://localhost:${PORT}`);
});

// Cria servidor WebSocket
const wss = new WebSocket.Server({ server });

// Função para broadcast
function broadcast(data) {
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(data));
        }
    });
}

// Atualiza cache do ranking
async function updateRankingCache() {
    return new Promise((resolve) => {
        db.all(
            'SELECT sigla, pontuacao FROM jogadores ORDER BY pontuacao DESC LIMIT 100',
            (err, rows) => {
                if (!err) {
                    rankingCache = rows;
                    lastCacheUpdate = Date.now();
                    broadcast({
                        type: 'ranking',
                        data: rankingCache
                    });
                }
                resolve();
            }
        );
    });
}

// Conexões WebSocket
wss.on('connection', (ws) => {
    console.log('Nova conexão WebSocket');
    
    // Envia estado inicial
    ws.send(JSON.stringify({
        type: 'controls',
        data: controls
    }));

    // Envia ranking inicial
    if (rankingCache) {
        ws.send(JSON.stringify({
            type: 'ranking',
            data: rankingCache
        }));
    } else {
        updateRankingCache();
    }

    ws.on('close', () => {
        console.log('Conexão WebSocket fechada');
    });
});

// Parser dos dados do Arduino
parser.on('data', data => {
    try {
        const parts = data.trim().split(',');
        if (parts.length === 6 && parts[0].startsWith('J1:') && parts[3].startsWith('J2:')) {
            // Processa jogador 1
            const j1Dir = parseInt(parts[0].substring(3));
            controls.player1 = {
                up: j1Dir === 4 ? 1 : 0,
                down: j1Dir === 2 ? 1 : 0,
                left: j1Dir === 3 ? 1 : 0,
                right: j1Dir === 1 ? 1 : 0,
                btn1: parseInt(parts[1]),
                btn2: parseInt(parts[2])
            };
            
            // Processa jogador 2
            const j2Dir = parseInt(parts[3].substring(3));
            controls.player2 = {
                up: j2Dir === 4 ? 1 : 0,
                down: j2Dir === 2 ? 1 : 0,
                left: j2Dir === 3 ? 1 : 0,
                right: j2Dir === 1 ? 1 : 0,
                btn1: parseInt(parts[4]),
                btn2: parseInt(parts[5])
            };
            
            // Broadcast para todos os clientes
            broadcast({
                type: 'controls',
                data: controls
            });
        }
    } catch (err) {
        console.error('Erro ao processar dados:', err);
    }
});

// Tratamento de erros da porta serial
port.on('error', (err) => {
    console.error('Erro na porta serial:', err.message);
    setTimeout(() => port.open(), 5000);
});

port.on('open', () => {
    console.log('Arduino conectado!');
});

// Rotas da API
app.get('/controls', (req, res) => {
    res.json(controls);
});

app.get('/verificar-sigla', (req, res) => {
    const { sigla } = req.query;
    db.get('SELECT sigla FROM jogadores WHERE sigla = ?', [sigla], (err, row) => {
        if (err) return res.status(500).json({ erro: 'Erro no banco de dados' });
        res.json({ existe: !!row });
    });
});

app.post('/salvar', (req, res) => {
    const { sigla, pontos } = req.body;
    
    db.serialize(() => {
        db.get('SELECT pontuacao FROM jogadores WHERE sigla = ?', [sigla], (err, row) => {
            if (err) return res.status(500).send('Erro no banco de dados');
            
            const pontuacaoAtual = row ? row.pontuacao : 0;
            
            if (pontos > pontuacaoAtual) {
                db.run(
                    'INSERT OR REPLACE INTO jogadores (sigla, pontuacao) VALUES (?, ?)',
                    [sigla, pontos],
                    (err) => {
                        if (err) return res.status(500).send('Erro ao salvar');
                        updateRankingCache().then(() => {
                            res.json({ sucesso: true, atualizado: true });
                        });
                    }
                );
            } else {
                res.json({ sucesso: true, atualizado: false });
            }
        });
    });
});

app.get('/ranking', async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const offset = (page - 1) * limit;

        const [total, players] = await Promise.all([
            new Promise((resolve) => {
                db.get('SELECT COUNT(*) as total FROM jogadores', (err, row) => {
                    resolve(err ? 0 : row.total);
                });
            }),
            new Promise((resolve) => {
                db.all(
                    'SELECT sigla, pontuacao FROM jogadores ORDER BY pontuacao DESC LIMIT ? OFFSET ?',
                    [limit, offset],
                    (err, rows) => {
                        resolve(err ? [] : rows);
                    }
                );
            })
        ]);

        res.json({
            players,
            total,
            page,
            totalPages: Math.ceil(total / limit)
        });
    } catch (err) {
        res.status(500).send('Erro no servidor');
    }
});

// Encerramento adequado
process.on('SIGINT', () => {
    port.close();
    db.close();
    wss.close();
    server.close();
    process.exit();
});