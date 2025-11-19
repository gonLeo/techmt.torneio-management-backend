const store = require('../data/store');

class TournamentService {
    // Sortear chaveamento
    startTournament(authCode) {
        if (authCode !== store.tournament.authCode) {
            throw new Error('Código de autorização inválido');
        }

        const confirmedPlayers = store.getConfirmedPlayers();
        
        if (confirmedPlayers.length < 2) {
            throw new Error('Número insuficiente de jogadores confirmados');
        }

        // Resetar estatísticas
        store.resetStats();

        // Sortear jogadores
        const shuffled = [...confirmedPlayers].sort(() => Math.random() - 0.5);
        
        // Verificar se precisa de bye
        let byePlayer = null;
        let playersForBracket = [...shuffled];
        
        if (shuffled.length % 2 !== 0) {
            byePlayer = shuffled[shuffled.length - 1];
            playersForBracket = shuffled.slice(0, -1);
            store.tournament.byePlayer = byePlayer;
        }

        // Criar confrontos da primeira fase
        const phases = [];
        const firstPhase = this.createPhase(playersForBracket, 1);
        phases.push(firstPhase);

        store.tournament.phases = phases;
        store.tournament.currentPhase = 0;
        store.tournament.status = 'in-progress';
        store.tournament.champion = null;
        store.tournament.runnerUp = null;

        return {
            message: 'Torneio iniciado com sucesso',
            byePlayer: byePlayer ? byePlayer.name : null,
            firstPhase: firstPhase
        };
    }

    // Criar fase com confrontos
    createPhase(players, phaseNumber) {
        const matches = [];
        const isFinal = players.length === 2;

        for (let i = 0; i < players.length; i += 2) {
            matches.push({
                id: `phase${phaseNumber}-match${i / 2 + 1}`,
                phaseNumber,
                player1: players[i],
                player2: players[i + 1],
                isFinal,
                // Ida
                goalsP1Ida: null,
                goalsP2Ida: null,
                idaCompleted: false,
                // Volta (null se for final)
                goalsP1Volta: isFinal ? null : null,
                goalsP2Volta: isFinal ? null : null,
                voltaCompleted: isFinal ? true : false, // Final não tem volta
                // Resultado
                winner: null,
                completed: false
            });
        }

        return {
            phaseNumber,
            isFinal,
            matches
        };
    }

    // Registrar placar de um jogo
    registerScore(matchId, leg, goalsP1, goalsP2) {
        const currentPhase = store.tournament.phases[store.tournament.currentPhase];
        const match = currentPhase.matches.find(m => m.id === matchId);

        if (!match) {
            throw new Error('Confronto não encontrado');
        }

        if (match.completed) {
            throw new Error('Confronto já finalizado');
        }

        if (leg === 'ida') {
            if (match.idaCompleted) {
                throw new Error('Jogo de ida já registrado');
            }
            match.goalsP1Ida = parseInt(goalsP1);
            match.goalsP2Ida = parseInt(goalsP2);
            match.idaCompleted = true;

            // Atualizar gols dos jogadores
            store.updatePlayerStats(match.player1.id, match.goalsP1Ida, false);
            store.updatePlayerStats(match.player2.id, match.goalsP2Ida, false);
        } else if (leg === 'volta') {
            if (!match.idaCompleted) {
                throw new Error('Jogo de ida ainda não foi registrado');
            }
            if (match.voltaCompleted) {
                throw new Error('Jogo de volta já registrado');
            }
            match.goalsP1Volta = parseInt(goalsP1);
            match.goalsP2Volta = parseInt(goalsP2);
            match.voltaCompleted = true;

            // Atualizar gols dos jogadores
            store.updatePlayerStats(match.player1.id, match.goalsP1Volta, false);
            store.updatePlayerStats(match.player2.id, match.goalsP2Volta, false);
        } else if (leg === 'final') {
            // Final é jogo único
            match.goalsP1Ida = parseInt(goalsP1);
            match.goalsP2Ida = parseInt(goalsP2);
            match.idaCompleted = true;
            match.voltaCompleted = true;

            // Atualizar gols dos jogadores
            store.updatePlayerStats(match.player1.id, match.goalsP1Ida, false);
            store.updatePlayerStats(match.player2.id, match.goalsP2Ida, false);
        }

        // Verificar se confronto está completo
        if (match.idaCompleted && match.voltaCompleted) {
            this.determineWinner(match);
            match.completed = true;

            // Verificar se fase está completa
            if (this.isPhaseComplete(currentPhase)) {
                this.advancePhase();
            }
        }

        return match;
    }

    // Determinar vencedor do confronto
    determineWinner(match) {
        let totalP1, totalP2;

        if (match.isFinal) {
            // Final: jogo único
            totalP1 = match.goalsP1Ida;
            totalP2 = match.goalsP2Ida;
        } else {
            // Placar agregado
            totalP1 = match.goalsP1Ida + match.goalsP1Volta;
            totalP2 = match.goalsP2Ida + match.goalsP2Volta;
        }

        if (totalP1 > totalP2) {
            match.winner = match.player1;
            store.updatePlayerStats(match.player1.id, 0, true);
        } else if (totalP2 > totalP1) {
            match.winner = match.player2;
            store.updatePlayerStats(match.player2.id, 0, true);
        } else {
            // Empate - precisa definir vencedor manualmente ou pênaltis
            match.winner = null; // Será definido posteriormente
        }

        // Se for final, definir campeão e vice
        if (match.isFinal && match.winner) {
            store.tournament.champion = match.winner;
            store.tournament.runnerUp = match.winner.id === match.player1.id ? match.player2 : match.player1;
            store.tournament.status = 'finished';

            // Calcular premiações finais
            const totalPrize = store.getConfirmedPlayers().length * store.tournament.entryFee;
            const championPrize = totalPrize * 0.7;
            const runnerUpPrize = totalPrize * 0.3;

            const championPlayer = store.players.find(p => p.id === store.tournament.champion.id);
            const runnerUpPlayer = store.players.find(p => p.id === store.tournament.runnerUp.id);

            if (championPlayer) championPlayer.earnings += championPrize;
            if (runnerUpPlayer) runnerUpPlayer.earnings += runnerUpPrize;

            // Definir artilheiro
            const rankings = store.getRankings();
            store.tournament.topScorer = rankings.byGoals[0];
        }
    }

    // Verificar se fase está completa
    isPhaseComplete(phase) {
        return phase.matches.every(m => m.completed);
    }

    // Avançar para próxima fase
    advancePhase() {
        const currentPhase = store.tournament.phases[store.tournament.currentPhase];
        const winners = currentPhase.matches.map(m => m.winner).filter(w => w !== null);

        // Se tinha bye, adicionar ele aos vencedores
        if (store.tournament.currentPhase === 0 && store.tournament.byePlayer) {
            winners.push(store.tournament.byePlayer);
        }

        if (winners.length === 1) {
            // Torneio finalizado
            return;
        }

        // Criar próxima fase
        const nextPhaseNumber = currentPhase.phaseNumber + 1;
        const nextPhase = this.createPhase(winners, nextPhaseNumber);
        store.tournament.phases.push(nextPhase);
        store.tournament.currentPhase += 1;
    }

    // Obter próximos jogos a serem disputados
    getNextMatches() {
        if (store.tournament.status !== 'in-progress') {
            return [];
        }

        const currentPhase = store.tournament.phases[store.tournament.currentPhase];
        
        // Primeiro, todos os jogos de ida
        const pendingIdas = currentPhase.matches.filter(m => !m.idaCompleted);
        if (pendingIdas.length > 0) {
            return pendingIdas.map(m => ({ ...m, nextLeg: 'ida' }));
        }

        // Depois, todos os jogos de volta
        const pendingVoltas = currentPhase.matches.filter(m => m.idaCompleted && !m.voltaCompleted);
        return pendingVoltas.map(m => ({ ...m, nextLeg: 'volta' }));
    }

    // Definir vencedor manualmente (para casos de empate)
    setWinner(matchId, winnerId) {
        const currentPhase = store.tournament.phases[store.tournament.currentPhase];
        const match = currentPhase.matches.find(m => m.id === matchId);

        if (!match) {
            throw new Error('Confronto não encontrado');
        }

        if (!match.idaCompleted || !match.voltaCompleted) {
            throw new Error('Confronto ainda não foi completado');
        }

        const winner = winnerId === match.player1.id ? match.player1 : match.player2;
        match.winner = winner;
        match.completed = true;

        store.updatePlayerStats(winner.id, 0, true);

        // Verificar se fase está completa
        if (this.isPhaseComplete(currentPhase)) {
            this.advancePhase();
        }

        return match;
    }

    // Resetar torneio
    resetTournament(authCode) {
        if (authCode !== store.tournament.authCode) {
            throw new Error('Código de autorização inválido');
        }

        store.tournament.status = 'pre-tournament';
        store.tournament.phases = [];
        store.tournament.currentPhase = 0;
        store.tournament.byePlayer = null;
        store.tournament.champion = null;
        store.tournament.runnerUp = null;
        store.tournament.topScorer = null;
        store.resetStats();

        return { message: 'Torneio resetado com sucesso' };
    }
}

module.exports = new TournamentService();
