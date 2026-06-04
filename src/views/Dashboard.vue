<script setup lang="ts">
import { useRouter } from 'vue-router'
import { store } from '../store/billiardStore'
import { 
  Users, 
  Clock, 
  Trophy, 
  Tv, 
  ArrowRight,
  Activity
} from '@lucide/vue'

const router = useRouter()

// Format elapsed seconds to HH:MM:SS
const formatTime = (totalSeconds: number): string => {
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  
  return [
    hours.toString().padStart(2, '0'),
    minutes.toString().padStart(2, '0'),
    seconds.toString().padStart(2, '0')
  ].join(':')
}

const formatMatchDuration = (startTime: number, endTime: number): string => {
  const diffSeconds = Math.floor((endTime - startTime) / 1000)
  return formatTime(diffSeconds)
}

const formatDate = (timestamp: number): string => {
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const goToTable = (id: number) => {
  router.push(`/table/${id}`)
}

// Calculate some general stats for the header cards
const getActiveTablesCount = () => {
  return store.tables.filter(t => t.status === 'occupied').length
}

const getTotalPlayersCount = () => {
  return store.tables.reduce((acc, t) => acc + (t.status === 'occupied' ? t.players.length : 0), 0)
}
</script>

<template>
  <div class="dashboard-page">
    <!-- Header Summary Cards -->
    <div class="stats-row mb-8">
      <div class="glass-card stat-card">
        <div class="stat-icon-wrapper felt-glow">
          <Tv class="brand-icon" />
        </div>
        <div class="stat-info">
          <span class="stat-label">Mesas Activas</span>
          <span class="stat-value">{{ getActiveTablesCount() }} / {{ store.tables.length }}</span>
        </div>
      </div>
      
      <div class="glass-card stat-card">
        <div class="stat-icon-wrapper cyan-glow">
          <Users class="brand-icon text-cyan" />
        </div>
        <div class="stat-info">
          <span class="stat-label">Jugadores Activos</span>
          <span class="stat-value">{{ getTotalPlayersCount() }}</span>
        </div>
      </div>
      
      <div class="glass-card stat-card">
        <div class="stat-icon-wrapper gold-glow">
          <Trophy class="brand-icon text-gold" />
        </div>
        <div class="stat-info">
          <span class="stat-label">Historial de Partidas</span>
          <span class="stat-value">
            {{ store.tables.reduce((acc, t) => acc + t.matchHistory.length, 0) }}
          </span>
        </div>
      </div>
    </div>

    <!-- Main Section -->
    <h2 class="section-title">
      <Activity class="inline-icon" /> Monitoreo en Tiempo Real
    </h2>
    <p class="section-description">Seleccione una mesa para iniciar una partida, registrar jugadores o ver las cámaras de repetición.</p>

    <!-- Tables Grid -->
    <div class="grid-tables mb-12">
      <div 
        v-for="table in store.tables" 
        :key="table.id" 
        class="glass-card table-card"
        :class="{ 'occupied-card': table.status === 'occupied' }"
      >
        <div class="table-header">
          <div>
            <h3 class="table-title">{{ table.name }}</h3>
            <span v-if="table.status === 'occupied'" class="game-type-indicator">
              {{ table.gameType }}
            </span>
          </div>
          <span 
            class="table-status" 
            :class="table.status === 'occupied' ? 'status-occupied' : 'status-free'"
          >
            {{ table.status === 'occupied' ? 'En Juego' : 'Disponible' }}
          </span>
        </div>

        <div class="table-details">
          <!-- Active Game Details -->
          <div v-if="table.status === 'occupied'">
            <div class="detail-row mb-2">
              <Users class="detail-icon" />
              <span class="font-semibold text-white">Jugadores:</span>
            </div>
            <div class="player-chips">
              <div 
                v-for="(player, pIdx) in table.players" 
                :key="pIdx"
                class="player-chip"
                :class="{ 'active-turn-chip': table.currentTurnIndex === pIdx }"
              >
                <span class="player-chip-name">{{ player.name }}</span>
                <span class="player-chip-score">{{ player.score }}</span>
              </div>
            </div>
          </div>
          
          <!-- Free Table Details -->
          <div v-else class="free-table-placeholder">
            <p>Lista para una nueva partida</p>
            <p class="text-sm text-muted">Configure los jugadores y active la cámara de grabación.</p>
          </div>
        </div>

        <div class="table-footer">
          <div class="time-container">
            <span v-if="table.status === 'occupied'" class="flex items-center gap-1">
              <Clock class="w-4 h-4 text-cyan animate-pulse" />
              <span class="time-counter">{{ formatTime(table.elapsedSeconds) }}</span>
            </span>
            <span v-else class="text-muted text-sm">Sin cronómetro</span>
          </div>
          
          <button 
            @click="goToTable(table.id)"
            class="btn btn-sm"
            :class="table.status === 'occupied' ? 'btn-accent' : 'btn-primary'"
          >
            <span>{{ table.status === 'occupied' ? 'Administrar' : 'Iniciar' }}</span>
            <ArrowRight class="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>

    <!-- Match History Log -->
    <div class="glass-card match-history-card">
      <h3 class="history-title mb-4">
        <Trophy class="text-gold inline-icon" /> Registro de Partidas Recientes
      </h3>
      
      <div class="history-table-container">
        <table class="history-table">
          <thead>
            <tr>
              <th>Mesa</th>
              <th>Tipo de Juego</th>
              <th>Jugadores (Puntaje)</th>
              <th>Ganadores (Top 1,2,3)</th>
              <th>Fecha/Hora</th>
              <th>Duración</th>
            </tr>
          </thead>
          <tbody>
            <template v-if="store.tables.some(t => t.matchHistory.length > 0)">
              <template v-for="table in store.tables" :key="'hist-' + table.id">
                <tr v-for="match in table.matchHistory" :key="match.id">
                  <td><span class="badge-table">{{ table.name }}</span></td>
                  <td>{{ match.gameType }}</td>
                  <td>
                    <div class="player-scores-list">
                      <span v-for="p in match.players" :key="p.name" class="player-score-tag">
                        {{ p.name }} ({{ p.score }})
                      </span>
                    </div>
                  </td>
                  <td>
                    <div class="winners-podium-list">
                      <span class="winner-gold">🥇 {{ match.winners[0] }}</span>
                      <span v-if="match.winners[1]" class="winner-silver">🥈 {{ match.winners[1] }}</span>
                      <span v-if="match.winners[2]" class="winner-bronze">🥉 {{ match.winners[2] }}</span>
                    </div>
                  </td>
                  <td>{{ formatDate(match.startTime) }}</td>
                  <td>{{ formatMatchDuration(match.startTime, match.endTime) }}</td>
                </tr>
              </template>
            </template>
            <tr v-else>
              <td colspan="6" class="text-center text-muted py-6">
                No hay partidas registradas en el historial. ¡Comience un juego para guardar registros!
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mb-8 { margin-bottom: 2rem; }
.mb-12 { margin-bottom: 3rem; }
.mb-4 { margin-bottom: 1rem; }
.mb-2 { margin-bottom: 0.5rem; }

.stats-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 1.5rem;
}

.stat-card {
  display: flex;
  align-items: center;
  gap: 1.25rem;
  padding: 1.25rem 1.5rem;
}

.stat-icon-wrapper {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 50px;
  height: 50px;
  border-radius: var(--radius-sm);
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border-light);
}

.felt-glow {
  border-color: rgba(16, 185, 129, 0.3);
  box-shadow: 0 0 10px rgba(16, 185, 129, 0.1);
}
.cyan-glow {
  border-color: rgba(6, 182, 212, 0.3);
  box-shadow: 0 0 10px rgba(6, 182, 212, 0.1);
}
.gold-glow {
  border-color: rgba(245, 158, 11, 0.3);
  box-shadow: 0 0 10px rgba(245, 158, 11, 0.1);
}

.text-cyan { color: var(--accent-cyan); }
.text-gold { color: var(--accent-gold); }

.stat-info {
  display: flex;
  flex-direction: column;
}

.stat-label {
  font-size: 0.85rem;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.stat-value {
  font-size: 1.5rem;
  font-weight: 800;
  color: var(--text-primary);
}

.section-title {
  font-size: 1.5rem;
  margin-bottom: 0.25rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.inline-icon {
  width: 1.5rem;
  height: 1.5rem;
  color: var(--accent-felt);
}

.section-description {
  color: var(--text-secondary);
  font-size: 0.95rem;
  margin-bottom: 2rem;
}

.occupied-card {
  border-color: rgba(6, 182, 212, 0.3);
  background: radial-gradient(circle at bottom right, rgba(6, 182, 212, 0.06) 0%, var(--bg-card) 70%);
}

.game-type-indicator {
  display: inline-block;
  font-size: 0.75rem;
  background: rgba(255, 255, 255, 0.05);
  color: var(--text-secondary);
  padding: 0.15rem 0.5rem;
  border-radius: 4px;
  margin-top: 0.25rem;
  font-weight: 500;
}

.free-table-placeholder {
  display: flex;
  flex-direction: column;
  justify-content: center;
  height: 100%;
  color: var(--text-muted);
  font-size: 0.9rem;
  text-align: center;
  border: 1px dashed rgba(255, 255, 255, 0.05);
  border-radius: var(--radius-sm);
  padding: 1rem;
  background: rgba(0, 0, 0, 0.1);
}

.player-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.5rem;
}

.player-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border-light);
  padding: 0.3rem 0.75rem;
  border-radius: 6px;
  font-size: 0.85rem;
  transition: all 0.2s;
}

.active-turn-chip {
  background: rgba(16, 185, 129, 0.1);
  border-color: var(--accent-felt);
  box-shadow: 0 0 8px rgba(16, 185, 129, 0.15);
  transform: translateY(-2px);
}

.active-turn-chip .player-chip-name {
  color: var(--accent-felt);
  font-weight: 700;
}

.player-chip-name {
  color: var(--text-secondary);
}

.player-chip-score {
  background: rgba(255, 255, 255, 0.08);
  padding: 0.05rem 0.35rem;
  border-radius: 4px;
  font-weight: bold;
  color: var(--text-primary);
  font-family: monospace;
}

.active-turn-chip .player-chip-score {
  background: var(--accent-felt);
  color: #fff;
}

/* History log Styles */
.match-history-card {
  padding: 1.75rem;
}

.history-title {
  font-size: 1.25rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.history-table-container {
  width: 100%;
  overflow-x: auto;
}

.history-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
  font-size: 0.9rem;
}

.history-table th, .history-table td {
  padding: 1rem;
  border-bottom: 1px solid var(--border-light);
}

.history-table th {
  font-weight: 600;
  color: var(--text-secondary);
  text-transform: uppercase;
  font-size: 0.75rem;
  letter-spacing: 0.05em;
  background: rgba(255, 255, 255, 0.01);
}

.history-table tr:hover td {
  background: rgba(255, 255, 255, 0.01);
}

.badge-table {
  background: rgba(16, 185, 129, 0.15);
  color: var(--accent-felt);
  padding: 0.25rem 0.6rem;
  border-radius: 4px;
  font-weight: bold;
}

.player-scores-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.player-score-tag {
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.05);
  padding: 0.2rem 0.5rem;
  border-radius: 4px;
  font-size: 0.8rem;
}

.winners-podium-list {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.winner-gold {
  color: var(--accent-gold);
  font-weight: bold;
}

.winner-silver {
  color: #d1d5db;
}

.winner-bronze {
  color: #b45309;
}

.flex { display: flex; }
.items-center { align-items: center; }
.gap-1 { gap: 0.25rem; }
.font-semibold { font-weight: 600; }
.text-white { color: #fff; }
</style>
