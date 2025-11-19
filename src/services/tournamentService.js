const store = require('../data/store');

class TournamentService {
    // Função auxiliar: encontrar a maior potência de 2 menor ou igual a N
    findPowerOf2Below(n) {
        let power = 1;
        while (power * 2 <= n) {
            power *= 2;
        }
        return power;
    }

    // Sortear chaveamento com sistema de PRÉ-RODADA
    startTournament(authCode, entryFee, phaseBonus) {
        if (authCode !== store.tournament.authCode) {
            throw new Error('Código de autorização inválido');
        }

        const confirmedPlayers = store.getConfirmedPlayers();
        
        if (confirmedPlayers.length < 2) {
            throw new Error('Número insuficiente de jogadores confirmados');
        }

        // Configurar valores se fornecidos
        if (entryFee !== undefined && entryFee > 0) {
            store.tournament.entryFee = entryFee;
        }
        if (phaseBonus !== undefined && phaseBonus >= 0) {
            store.tournament.phaseBonus = phaseBonus;
        }

        // Resetar estatísticas
        store.resetStats();

        // Sortear jogadores
        const shuffled = [...confirmedPlayers].sort(() => Math.random() - 0.5);
        const N = shuffled.length;
        
        // Calcular potência de 2 abaixo de N
        const P = this.findPowerOf2Below(N);
        
        // Calcular quantos jogadores precisam ser eliminados na pré-rodada
        const PRE_ELIMINACOES = N - P;
        const PRE_CONFRONTOS = PRE_ELIMINACOES;
        
        const phases = [];
        let preRoundByePlayers = [];
        
        // Se precisa de pré-rodada (número não é potência de 2)
        if (PRE_CONFRONTOS > 0) {
            // Sortear jogadores para pré-rodada (2 × PRE_CONFRONTOS jogadores)
            const preRoundPlayers = shuffled.slice(0, PRE_CONFRONTOS * 2);
            
            // Os demais ganham bye da pré-rodada
            preRoundByePlayers = shuffled.slice(PRE_CONFRONTOS * 2);
            
            // Criar fase 0 (pré-rodada)
            const preRoundPhase = this.createPhase(preRoundPlayers, 0, false, true);
            preRoundPhase.isPreliminary = true;
            preRoundPhase.byePlayers = preRoundByePlayers;
            phases.push(preRoundPhase);
        } else {
            // Número já é potência de 2, não precisa de pré-rodada
            // Criar fase 1 diretamente
            const firstPhase = this.createPhase(shuffled, 1, false);
            phases.push(firstPhase);
        }

        store.tournament.phases = phases;
        store.tournament.currentPhase = 0;
        store.tournament.status = 'in-progress';
        store.tournament.champion = null;
        store.tournament.runnerUp = null;
        store.tournament.byePlayer = null; // Remover lógica antiga de bye

        return {
            message: 'Torneio iniciado com sucesso',
            totalPlayers: N,
            targetBracketSize: P,
            hasPreliminaryRound: PRE_CONFRONTOS > 0,
            preliminaryMatches: PRE_CONFRONTOS,
            preliminaryByePlayers: preRoundByePlayers.map(p => p.name),
            firstPhase: phases[0]
        };
    }

    // Criar fase com confrontos (SEM lógica de bye aleatório)
    createPhase(players, phaseNumber, isFinalOverride = false, isPreliminary = false) {
        const matches = [];
        const isFinal = isFinalOverride || players.length === 2;

        // IMPORTANTE: Não há mais lógica de bye aqui
        // Todas as fases sempre terão número PAR de jogadores
        for (let i = 0; i < players.length; i += 2) {
            matches.push({
                id: `phase${phaseNumber}-match${i / 2 + 1}`,
                phaseNumber,
                player1: players[i],
                player2: players[i + 1],
                isFinal,
                isPreliminary,
                // Ida
                goalsP1Ida: null,
                goalsP2Ida: null,
                idaCompleted: false,
                // Volta (null se for final ou pré-rodada)
                goalsP1Volta: (isFinal || isPreliminary) ? null : null,
                goalsP2Volta: (isFinal || isPreliminary) ? null : null,
                voltaCompleted: (isFinal || isPreliminary) ? true : false,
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
            isPreliminary,
            matches,
            byePlayer: null, // Removido: não há mais bye em fases
            byePlayers: [] // Para pré-rodada, será preenchido no startTournament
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

            // Atualizar gols dos jogadores (não conta na pré-rodada)
            if (!match.isPreliminary) {
                store.updatePlayerStats(match.player1.id, match.goalsP1Ida, false);
                store.updatePlayerStats(match.player2.id, match.goalsP2Ida, false);
            }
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

            // Atualizar gols dos jogadores (não conta na pré-rodada)
            if (!match.isPreliminary) {
                store.updatePlayerStats(match.player1.id, match.goalsP1Volta, false);
                store.updatePlayerStats(match.player2.id, match.goalsP2Volta, false);
            }
        } else if (leg === 'final') {
            // Final é jogo único (ou pré-rodada)
            match.goalsP1Ida = parseInt(goalsP1);
            match.goalsP2Ida = parseInt(goalsP2);
            match.idaCompleted = true;
            match.voltaCompleted = true;

            // Atualizar gols dos jogadores (não conta na pré-rodada)
            if (!match.isPreliminary) {
                store.updatePlayerStats(match.player1.id, match.goalsP1Ida, false);
                store.updatePlayerStats(match.player2.id, match.goalsP2Ida, false);
            }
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

        if (match.isFinal || match.isPreliminary) {
            // Final e Pré-rodada: jogo único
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
            // Vitória só conta após pré-rodada
            if (!match.isPreliminary) {
                store.updatePlayerStats(match.player1.id, 0, true);
            }
            return true;
        } else if (totalP2 > totalP1) {
            match.winner = match.player2;
            match.decidedByPenalties = false;
            // Vitória só conta após pré-rodada
            if (!match.isPreliminary) {
                store.updatePlayerStats(match.player2.id, 0, true);
            }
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
            const confirmedPlayers = store.getConfirmedPlayers();
            const totalArrecadado = confirmedPlayers.length * store.tournament.entryFee;
            
            // Calcular total de bônus já pagos durante o torneio
            const totalBonusPagos = confirmedPlayers.reduce((sum, p) => sum + p.earnings, 0);
            
            // Descontar os bônus do total arrecadado antes de dividir
            const totalParaDividir = totalArrecadado - totalBonusPagos;
            const championPrize = totalParaDividir * 0.7;
            const runnerUpPrize = totalParaDividir * 0.3;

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
        
        // Coletar vencedores dos confrontos
        const winners = currentPhase.matches.map(m => m.winner).filter(w => w !== null);

        // Se for pré-rodada, adicionar os jogadores que tiveram bye da pré
        if (currentPhase.isPreliminary && currentPhase.byePlayers) {
            winners.push(...currentPhase.byePlayers);
        }

        if (winners.length === 1) {
            // Torneio finalizado
            return { message: 'Torneio finalizado', champion: winners[0] };
        }

        // Determinar número da próxima fase
        const nextPhaseNumber = currentPhase.isPreliminary ? 1 : currentPhase.phaseNumber + 1;
        
        // Criar próxima fase (sempre com número PAR de jogadores)
        const nextPhase = this.createPhase(winners, nextPhaseNumber);
        store.tournament.phases.push(nextPhase);
        store.tournament.currentPhase += 1;
        
        return { 
            message: 'Avançado para próxima fase', 
            nextPhase: nextPhase,
            phaseNumber: nextPhaseNumber,
            playersCount: winners.length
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

        // Vitória só conta após pré-rodada
        if (!match.isPreliminary) {
            store.updatePlayerStats(winner.id, 0, true);
        }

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
