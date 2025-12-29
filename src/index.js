const express = require('express');
const cors = require('cors');
const path = require('path');

const store = require('./data/store');
const tournamentService = require('./services/tournamentService');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  credentials: true
}));
app.use(express.json());
app.use(express.static(path.join(__dirname, '../../frontend/build')));

// ============ ROTAS DE JOGADORES ============

// Listar todos os jogadores
app.get('/api/players', (req, res) => {
    res.json(store.getPlayers());
});

// Criar novo jogador
app.post('/api/players', (req, res) => {
    try {
        const { name } = req.body;
        if (!name || name.trim() === '') {
            return res.status(400).json({ error: 'Nome do jogador é obrigatório' });
        }
        const newPlayer = store.addPlayer(name);
        res.status(201).json(newPlayer);
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
});

// Toggle confirmação de jogador
app.post('/api/players/:id/toggle', (req, res) => {
    try {
        const player = store.togglePlayerConfirmation(parseInt(req.params.id));
        if (!player) {
            return res.status(404).json({ error: 'Jogador não encontrado' });
        }
        res.json(player);
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
});

// Deletar jogador
app.delete('/api/players/:id', (req, res) => {
    try {
        const { authCode } = req.body;
        if (authCode !== store.tournament.authCode) {
            return res.status(401).json({ error: 'Código de autorização inválido' });
        }
        const player = store.deletePlayer(parseInt(req.params.id));
        if (!player) {
            return res.status(404).json({ error: 'Jogador não encontrado' });
        }
        res.json({ message: 'Jogador deletado com sucesso', player });
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
});

// ============ ROTAS DE TORNEIO ============

// Obter status do torneio
app.get('/api/tournament/status', (req, res) => {
    res.json(store.getTournamentStatus());
});

// Iniciar torneio (com código)
app.post('/api/tournament/start', (req, res) => {
    try {
        const { authCode, entryFee, phaseBonus } = req.body;
        const result = tournamentService.startTournament(authCode, entryFee, phaseBonus);
        res.json(result);
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
});

// Obter todas as fases
app.get('/api/tournament/phases', (req, res) => {
    res.json(store.tournament.phases);
});

// Obter fase atual
app.get('/api/tournament/current-phase', (req, res) => {
    const currentPhase = store.tournament.phases[store.tournament.currentPhase];
    res.json(currentPhase || null);
});

// Obter próximos jogos
app.get('/api/tournament/next-matches', (req, res) => {
    const nextMatches = tournamentService.getNextMatches();
    res.json(nextMatches);
});

// Registrar placar
app.post('/api/tournament/register-score', (req, res) => {
    try {
        const { matchId, leg, goalsP1, goalsP2 } = req.body;
        const match = tournamentService.registerScore(matchId, leg, goalsP1, goalsP2);
        res.json(match);
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
});

// Definir vencedor manualmente (em caso de empate)
app.post('/api/tournament/set-winner', (req, res) => {
    try {
        const { matchId, winnerId } = req.body;
        const match = tournamentService.setWinner(matchId, winnerId);
        res.json(match);
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
});

// Obter rankings
app.get('/api/tournament/rankings', (req, res) => {
    res.json(store.getRankings());
});

// Avançar para próxima fase
app.post('/api/tournament/advance-phase', (req, res) => {
    try {
        const result = tournamentService.advanceToNextPhase();
        res.json(result);
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
});

// Resetar torneio
app.post('/api/tournament/reset', (req, res) => {
    try {
        const { authCode } = req.body;
        const result = tournamentService.resetTournament(authCode);
        res.json(result);
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
});

// Servir frontend em produção
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '../../frontend/build', 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ Servidor rodando na porta ${PORT}`);
    console.log(`📊 API disponível em http://localhost:${PORT}/api`);
});
