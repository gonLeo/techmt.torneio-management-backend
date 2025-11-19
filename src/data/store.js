// Armazenamento em memória para o torneio
class InMemoryStore {
    constructor() {
        this.players = [
            { id: 1, name: 'Wéliton Barreto', confirmed: false, goals: 0, wins: 0, earnings: 0 },
            { id: 2, name: 'James', confirmed: false, goals: 0, wins: 0, earnings: 0 },
            { id: 3, name: 'Lucas', confirmed: false, goals: 0, wins: 0, earnings: 0 },
            { id: 4, name: 'Rodrigo', confirmed: false, goals: 0, wins: 0, earnings: 0 },
            { id: 5, name: 'Thiago Luiz', confirmed: false, goals: 0, wins: 0, earnings: 0 },
            { id: 6, name: 'Magaywer', confirmed: false, goals: 0, wins: 0, earnings: 0 },
            { id: 7, name: 'Guilherme', confirmed: false, goals: 0, wins: 0, earnings: 0 },
            { id: 8, name: 'Pedro Zenere', confirmed: false, goals: 0, wins: 0, earnings: 0 },
            { id: 9, name: 'Arthur de Souza', confirmed: false, goals: 0, wins: 0, earnings: 0 },
            { id: 10, name: 'Diego Batista', confirmed: false, goals: 0, wins: 0, earnings: 0 },
            { id: 11, name: 'Leonardo', confirmed: false, goals: 0, wins: 0, earnings: 0 }
        ];
        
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
