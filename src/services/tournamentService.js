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
        let byePlayer = null;
        let playersForMatches = [...players];

        // Sortear bye se número ímpar
        if (players.length % 2 !== 0) {
            const byeIndex = Math.floor(Math.random() * players.length);
            byePlayer = players[byeIndex];
            playersForMatches = players.filter((p, idx) => idx !== byeIndex);
        }

        for (let i = 0; i < playersForMatches.length; i += 2) {
            matches.push({
                id: `phase${phaseNumber}-match${i / 2 + 1}`,
                phaseNumber,
                player1: playersForMatches[i],
                player2: playersForMatches[i + 1],
                isFinal,
                // Ida
                goalsP1Ida: null,
                goalsP2Ida: null,
                idaCompleted: false,
                // Volta (null se for final)
                goalsP1Volta: isFinal ? null : null,
                goalsP2Volta: isFinal ? null : null,
                voltaCompleted: isFinal ? true : false, // Final não tem volta
                // Pênaltis
                decidedByPenalties: false,
                // Resultado
                winner: null,
                completed: false
            });
        }

        return {
            phaseNumber,
            isFinal,
            matches,
            byePlayer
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
            const hasWinner = this.determineWinner(match);
            
            // Só marca como completo se tiver vencedor definido
            if (hasWinner) {
                match.completed = true;
                
                // Se for final, finalizar torneio
                if (match.isFinal) {
                    this.finalizeTournament(match);
                }
                
                // Marcar fase como pronta para avançar (mas não avançar automaticamente)
                if (this.isPhaseComplete(currentPhase)) {
                    currentPhase.readyToAdvance = true;
                }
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
            match.decidedByPenalties = false;
            store.updatePlayerStats(match.player1.id, 0, true);
            return true;
        } else if (totalP2 > totalP1) {
            match.winner = match.player2;
            match.decidedByPenalties = false;
            store.updatePlayerStats(match.player2.id, 0, true);
            return true;
        } else {
            // Empate - aguarda decisão por pênaltis
            match.winner = null;
            match.decidedByPenalties = false;
            return false; // Não tem vencedor ainda
        }
    }

    // Finalizar torneio quando houver campeão
    finalizeTournament(match) {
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

    // Avançar para próxima fase (chamado manualmente)
    advanceToNextPhase() {
        const currentPhase = store.tournament.phases[store.tournament.currentPhase];
        
        if (!this.isPhaseComplete(currentPhase)) {
            throw new Error('Fase atual ainda não está completa');
        }
        
        const winners = currentPhase.matches.map(m => m.winner).filter(w => w !== null);

        // Adicionar bye da fase atual, se houver
        if (currentPhase.byePlayer) {
            winners.push(currentPhase.byePlayer);
        }

        // Se tinha bye na primeira fase, adicionar também (compatibilidade)
        if (store.tournament.currentPhase === 0 && store.tournament.byePlayer) {
            const alreadyAdded = winners.some(w => w.id === store.tournament.byePlayer.id);
            if (!alreadyAdded) {
                winners.push(store.tournament.byePlayer);
            }
        }

        if (winners.length === 1) {
            // Torneio finalizado
            return { message: 'Torneio finalizado', champion: winners[0] };
        }

        // Criar próxima fase
        const nextPhaseNumber = currentPhase.phaseNumber + 1;
        const nextPhase = this.createPhase(winners, nextPhaseNumber);
        store.tournament.phases.push(nextPhase);
        store.tournament.currentPhase += 1;
        
        return { 
            message: 'Avançado para próxima fase', 
            nextPhase: nextPhase,
            phaseNumber: nextPhaseNumber
        };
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

    // Definir vencedor manualmente (para casos de empate/pênaltis)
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
        match.decidedByPenalties = true;
        match.completed = true;

        store.updatePlayerStats(winner.id, 0, true);

        // Se for final, finalizar torneio
        if (match.isFinal) {
            this.finalizeTournament(match);
        }

        // Marcar fase como pronta para avançar (mas não avançar automaticamente)
        if (this.isPhaseComplete(currentPhase)) {
            currentPhase.readyToAdvance = true;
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
