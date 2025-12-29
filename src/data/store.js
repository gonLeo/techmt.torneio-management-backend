// Armazenamento em memória para o torneio
class InMemoryStore {
    constructor() {
        this.players = [];
        this.nextPlayerId = 1;
        
        this.tournament = {
            status: 'pre-tournament', // 'pre-tournament', 'in-progress', 'finished'
            phases: [], // Array de fases com confrontos
            currentPhase: 0,
            byePlayer: null,
            champion: null,
            runnerUp: null,
            topScorer: null,
            entryFee: 10,
            phaseBonus: 2, // Bônus por passar de fase
            authCode: '1234' // Código para iniciar torneio
        };
    }

    // Métodos para jogadores
    getPlayers() {
        return this.players;
    }

    addPlayer(name) {
        const newPlayer = {
            id: this.nextPlayerId++,
            name: name.trim(),
            confirmed: true, // Novo jogador vem confirmado por padrão
            goals: 0,
            wins: 0,
            earnings: 0
        };
        this.players.push(newPlayer);
        return newPlayer;
    }

    deletePlayer(playerId) {
        const index = this.players.findIndex(p => p.id === playerId);
        if (index !== -1) {
            const deletedPlayer = this.players[index];
            this.players.splice(index, 1);
            return deletedPlayer;
        }
        return null;
    }

    togglePlayerConfirmation(playerId) {
        const player = this.players.find(p => p.id === playerId);
        if (player) {
            player.confirmed = !player.confirmed;
            return player;
        }
        return null;
    }

    getConfirmedPlayers() {
        return this.players.filter(p => p.confirmed);
    }

    // Métodos para torneio
    getTournamentStatus() {
        return {
            ...this.tournament,
            totalPrize: this.getConfirmedPlayers().length * this.tournament.entryFee,
            confirmedCount: this.getConfirmedPlayers().length
        };
    }

    resetStats() {
        this.players.forEach(player => {
            player.goals = 0;
            player.wins = 0;
            player.earnings = 0;
        });
    }

    updatePlayerStats(playerId, goals, won) {
        const player = this.players.find(p => p.id === playerId);
        if (player) {
            player.goals += goals;
            if (won) {
                player.wins += 1;
                player.earnings += this.tournament.phaseBonus; // Bônus configurável por confronto vencido
            }
        }
    }

    getRankings() {
        const confirmedPlayers = this.getConfirmedPlayers();
        
        return {
            byWins: [...confirmedPlayers].sort((a, b) => b.wins - a.wins),
            byGoals: [...confirmedPlayers].sort((a, b) => b.goals - a.goals),
            byEarnings: [...confirmedPlayers].sort((a, b) => b.earnings - a.earnings)
        };
    }
}

// Singleton
const store = new InMemoryStore();

module.exports = store;
