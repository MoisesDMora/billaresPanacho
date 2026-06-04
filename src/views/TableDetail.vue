<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { store } from '../store/billiardStore'
import type { PlayReplay, MatchSummary } from '../store/billiardStore'
import { 
  ArrowLeft, 
  Play, 
  Square, 
  Video, 
  Users, 
  ChevronRight, 
  ChevronLeft,
  Plus, 
  Minus, 
  Trophy, 
  RotateCcw, 
  Download,
  AlertCircle,
  Camera,
  X,
  Sparkles
} from '@lucide/vue'

const route = useRoute()
const router = useRouter()
const tableId = computed(() => parseInt(route.params.id as string))

// Active table reactive state
const table = computed(() => store.tables.find(t => t.id === tableId.value))

// Setup Game State
const gameType = ref('Bola 8')
const playerInputs = ref<string[]>(['Jugador 1', 'Jugador 2'])

// Camera State
const videoElement = ref<HTMLVideoElement | null>(null)
const stream = ref<MediaStream | null>(null)
const cameras = ref<MediaDeviceInfo[]>([])
const selectedCameraId = ref('')
const cameraActive = ref(false)
const cameraError = ref('')

// Recording State
const isRecording = ref(false)
const recordingSeconds = ref(0)
const maxRecordingSeconds = 30
let mediaRecorder: MediaRecorder | null = null
let recordedChunks: Blob[] = []
let recordStartTime = 0
let recordingInterval: any = null

// Modal States
const showPodiumModal = ref(false)
const activeMatchSummary = ref<MatchSummary | null>(null)

const showReplayModal = ref(false)
const selectedReplay = ref<PlayReplay | null>(null)
const replayVideoElement = ref<HTMLVideoElement | null>(null)
const playbackSpeed = ref(1.0)

// Confetti elements for podium
const confettiCount = 50

onMounted(() => {
  // Initialize store if empty
  store.initializeStore()
  
  // If table doesn't exist, redirect to dashboard
  if (!table.value) {
    router.push('/')
    return
  }

  // Pre-fill setup if table is free
  if (table.value.status === 'free') {
    playerInputs.value = ['Jugador 1', 'Jugador 2']
  } else {
    // If active, try to start camera
    initCamera()
  }
})

onBeforeUnmount(() => {
  stopCamera()
  if (recordingInterval) {
    clearInterval(recordingInterval)
  }
})

// Clean up camera stream when leaving or resetting
const stopCamera = () => {
  if (stream.value) {
    stream.value.getTracks().forEach(track => track.stop())
    stream.value = null
  }
  cameraActive.value = false
}

// Initialize camera with permissions and listing options
const initCamera = async () => {
  cameraError.value = ''
  try {
    // Request permission to query labels
    const initialStream = await navigator.mediaDevices.getUserMedia({ video: true })
    initialStream.getTracks().forEach(track => track.stop()) // Stop initial track
    
    const devices = await navigator.mediaDevices.enumerateDevices()
    cameras.value = devices.filter(d => d.kind === 'videoinput')
    
    if (cameras.value.length > 0) {
      if (!selectedCameraId.value) {
        selectedCameraId.value = cameras.value[0].deviceId
      }
      await startStream(selectedCameraId.value)
    } else {
      cameraError.value = 'No se encontraron cámaras de video disponibles.'
    }
  } catch (err: any) {
    console.error('Camera initialization error:', err)
    cameraError.value = 'Permiso de cámara denegado o no disponible.'
  }
}

const startStream = async (deviceId: string) => {
  try {
    if (stream.value) {
      stream.value.getTracks().forEach(track => track.stop())
    }
    
    const constraints = {
      video: { deviceId: { exact: deviceId } },
      audio: false // No audio needed for table analysis, avoids feedback
    }
    
    const mediaStream = await navigator.mediaDevices.getUserMedia(constraints)
    stream.value = mediaStream
    
    if (videoElement.value) {
      videoElement.value.srcObject = mediaStream
    }
    cameraActive.value = true
  } catch (err: any) {
    console.error('Error starting video stream:', err)
    cameraError.value = 'No se pudo iniciar el flujo de la cámara seleccionada.'
  }
}

// Watch camera selection changes
watch(selectedCameraId, (newId) => {
  if (newId && table.value?.status === 'occupied') {
    startStream(newId)
  }
})

// Setup Game Functions
const addPlayerInput = () => {
  playerInputs.value.push(`Jugador ${playerInputs.value.length + 1}`)
}

const removePlayerInput = (index: number) => {
  if (playerInputs.value.length > 1) {
    playerInputs.value.splice(index, 1)
  }
}

const handleStartMatch = () => {
  // Validate player names
  const validPlayers = playerInputs.value
    .map(p => p.trim())
    .filter(p => p !== '')
  
  if (validPlayers.length < 1) {
    alert('Ingrese al menos un jugador válido.')
    return
  }

  store.startMatch(tableId.value, validPlayers, gameType.value)
  // Auto-init camera upon starting match
  setTimeout(() => {
    initCamera()
  }, 100)
}

// Record & Play Video Logic
const startRecording = () => {
  if (!stream.value) return
  recordedChunks = []
  
  let options = { mimeType: 'video/webm;codecs=vp9' }
  if (!MediaRecorder.isTypeSupported(options.mimeType)) {
    options = { mimeType: 'video/webm;codecs=vp8' }
    if (!MediaRecorder.isTypeSupported(options.mimeType)) {
      options = { mimeType: 'video/webm' }
      if (!MediaRecorder.isTypeSupported(options.mimeType)) {
        options = { mimeType: 'video/mp4' } // Safari fallback
      }
    }
  }

  try {
    mediaRecorder = new MediaRecorder(stream.value, options)
  } catch (e) {
    mediaRecorder = new MediaRecorder(stream.value)
  }

  mediaRecorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) {
      recordedChunks.push(event.data)
    }
  }

  mediaRecorder.onstop = () => {
    const blob = new Blob(recordedChunks, { type: mediaRecorder?.mimeType || 'video/webm' })
    const videoUrl = URL.createObjectURL(blob)
    const duration = Math.round((Date.now() - recordStartTime) / 1000)
    
    // Find name of the player whose turn it was
    const activePlayer = table.value?.players[table.value.currentTurnIndex]?.name || 'Jugador'
    
    store.addPlayReplay(tableId.value, activePlayer, videoUrl, duration)
    
    isRecording.value = false
    recordingSeconds.value = 0
  }

  recordStartTime = Date.now()
  isRecording.value = true
  mediaRecorder.start()

  recordingInterval = setInterval(() => {
    recordingSeconds.value = Math.floor((Date.now() - recordStartTime) / 1000)
    if (recordingSeconds.value >= maxRecordingSeconds) {
      stopRecording()
    }
  }, 1000)
}

const stopRecording = () => {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop()
  }
  if (recordingInterval) {
    clearInterval(recordingInterval)
  }
}

// Auto-record helper (e.g. record 5, 10, or 15 seconds)
const startAutoRecord = (seconds: number) => {
  startRecording()
  setTimeout(() => {
    if (isRecording.value) {
      stopRecording()
    }
  }, seconds * 1000)
}

// Replay Viewer Modal Logic
const openReplay = (replay: PlayReplay) => {
  selectedReplay.value = replay
  showReplayModal.value = true
  playbackSpeed.value = 1.0 // Reset speed
  
  // Set speed on mount
  setTimeout(() => {
    if (replayVideoElement.value) {
      replayVideoElement.value.playbackRate = playbackSpeed.value
    }
  }, 150)
}

const closeReplay = () => {
  showReplayModal.value = false
  selectedReplay.value = null
}

const changePlaybackSpeed = (speed: number) => {
  playbackSpeed.value = speed
  if (replayVideoElement.value) {
    replayVideoElement.value.playbackRate = speed
  }
}

// Game Progression
const handleNextTurn = () => {
  store.nextTurn(tableId.value)
}

const handlePrevTurn = () => {
  store.prevTurn(tableId.value)
}

const handleScore = (pIdx: number, amount: number) => {
  store.incrementScore(tableId.value, pIdx, amount)
}

// End Game
const handleEndMatch = () => {
  if (!table.value) return
  
  const summary = store.endMatch(tableId.value)
  if (summary) {
    activeMatchSummary.value = summary
    showPodiumModal.value = true
    stopCamera()
  }
}

const handleResetTable = () => {
  if (confirm('¿Está seguro de que desea cancelar esta partida? Se perderán las estadísticas y videos grabados.')) {
    store.resetTable(tableId.value)
    stopCamera()
  }
}

// formatTime is removed as it's not utilized in this view

const formatTimestamp = (timestamp: number) => {
  return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

// Close podium modal and route back
const saveAndExit = () => {
  showPodiumModal.value = false
  activeMatchSummary.value = null
  router.push('/')
}

const saveAndRestart = () => {
  showPodiumModal.value = false
  activeMatchSummary.value = null
  playerInputs.value = ['Jugador 1', 'Jugador 2']
  store.resetTable(tableId.value)
}
</script>

<template>
  <div v-if="table" class="table-detail-page">
    <router-link to="/" class="back-link">
      <ArrowLeft class="w-4 h-4" /> Volver al Monitoreo
    </router-link>

    <!-- Page Title -->
    <div class="flex justify-between items-center mb-6">
      <div>
        <h1 class="page-title">{{ table.name }}</h1>
        <p class="page-subtitle">
          {{ table.status === 'occupied' ? `Partida en Curso - ${table.gameType}` : 'Configuración de Nueva Partida' }}
        </p>
      </div>
      <span 
        class="table-status"
        :class="table.status === 'occupied' ? 'status-occupied' : 'status-free'"
      >
        {{ table.status === 'occupied' ? 'En Juego' : 'Disponible' }}
      </span>
    </div>

    <!-- FREE STATE: Configuration Panel -->
    <div v-if="table.status === 'free'" class="glass-card max-w-2xl mx-auto p-8">
      <h2 class="config-title mb-6">
        <Sparkles class="inline-icon text-gold" /> Nueva Partida
      </h2>
      
      <!-- Select Game Type -->
      <div class="form-group">
        <label class="form-label">Tipo de Juego</label>
        <select v-model="gameType" class="form-select">
          <option>Bola 8 (Pool)</option>
          <option>Bola 9 (Pool)</option>
          <option>Carambola Libre</option>
          <option>Carambola Tres Bandas</option>
          <option>Snooker</option>
        </select>
      </div>

      <!-- Player Registration -->
      <div class="form-group">
        <label class="form-label">Jugadores</label>
        <div 
          v-for="(_, idx) in playerInputs" 
          :key="idx" 
          class="player-input-row"
        >
          <input 
            v-model="playerInputs[idx]" 
            type="text" 
            class="form-input" 
            :placeholder="`Nombre de Jugador ${idx + 1}`" 
          />
          <button 
            @click="removePlayerInput(idx)" 
            class="btn btn-secondary btn-sm"
            type="button"
            :disabled="playerInputs.length <= 1"
          >
            <X class="w-4 h-4" />
          </button>
        </div>
        
        <button 
          @click="addPlayerInput" 
          class="btn btn-secondary btn-sm mt-2 w-full"
          type="button"
        >
          <Plus class="w-4 h-4" /> Agregar Jugador
        </button>
      </div>

      <!-- Start Button -->
      <button 
        @click="handleStartMatch" 
        class="btn btn-primary w-full btn-lg mt-6"
      >
        <Play class="w-5 h-5 fill-current" /> Iniciar Partida
      </button>
    </div>

    <!-- OCCUPIED STATE: Active Game Panel -->
    <div v-else class="detail-layout">
      <!-- Left Column: Scoreboard & Turn Controls -->
      <div class="flex flex-col gap-6">
        
        <!-- Big Active Turn Indicator -->
        <div class="glass-card turn-display-card">
          <div class="current-turn-label">Turno Activo</div>
          <div class="current-player-name">
            {{ table.players[table.currentTurnIndex]?.name }}
          </div>
          
          <div class="turn-navigation-buttons">
            <button @click="handlePrevTurn" class="btn btn-secondary btn-sm">
              <ChevronLeft class="w-5 h-5" /> Anterior
            </button>
            <button @click="handleNextTurn" class="btn btn-primary">
              Siguiente Turno <ChevronRight class="w-5 h-5" />
            </button>
          </div>
        </div>

        <!-- Detailed Scoreboard -->
        <div class="glass-card">
          <h3 class="section-title mb-4">
            <Users class="text-cyan inline-icon" /> Marcador de Jugadores
          </h3>
          
          <div class="score-grid">
            <div 
              v-for="(player, pIdx) in table.players" 
              :key="pIdx"
              class="score-row"
              :class="{ 'is-turn': table.currentTurnIndex === pIdx }"
            >
              <div class="score-player">
                <span class="score-index">{{ pIdx + 1 }}</span>
                <span class="font-bold text-lg">{{ player.name }}</span>
                <span v-if="table.currentTurnIndex === pIdx" class="badge-turn">TURNO</span>
              </div>
              <div class="score-controls">
                <button @click="handleScore(pIdx, -1)" class="btn btn-secondary btn-sm">
                  <Minus class="w-4 h-4" />
                </button>
                <span class="score-value">{{ player.score }}</span>
                <button @click="handleScore(pIdx, 1)" class="btn btn-primary btn-sm">
                  <Plus class="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Match Management Controls -->
        <div class="flex gap-4">
          <button @click="handleResetTable" class="btn btn-danger flex-1">
            <RotateCcw class="w-4 h-4" /> Cancelar Partida
          </button>
          <button @click="handleEndMatch" class="btn btn-warning flex-1">
            <Trophy class="w-4 h-4" /> Finalizar Partida
          </button>
        </div>
      </div>

      <!-- Right Column: Video Camera & Replays -->
      <div class="flex flex-col gap-6">
        <!-- Replay Camera -->
        <div class="camera-widget">
          <div class="camera-header">
            <div class="camera-title">
              <Camera class="brand-icon" />
              <span>Cámara del Billar (Repetición)</span>
            </div>
            
            <div class="flex items-center gap-2">
              <!-- Select camera source -->
              <select v-model="selectedCameraId" class="camera-select-dropdown">
                <option v-for="cam in cameras" :key="cam.deviceId" :value="cam.deviceId">
                  {{ cam.label || `Cámara ${cameras.indexOf(cam) + 1}` }}
                </option>
              </select>
              
              <!-- Blinking indicators -->
              <span 
                class="camera-indicator" 
                :class="{ 'active': cameraActive, 'recording': isRecording }"
              ></span>
            </div>
          </div>

          <div class="video-container">
            <!-- Video feed -->
            <video 
              v-show="cameraActive" 
              ref="videoElement" 
              class="video-feed" 
              autoplay 
              playsinline 
              muted
            ></video>
            
            <!-- Live recording overlay -->
            <div v-if="isRecording" class="recording-overlay">
              <span class="pulse-dot"></span>
              REC {{ recordingSeconds }}s
            </div>

            <!-- Placeholders -->
            <div v-if="cameraError" class="camera-prompt text-red-500">
              <AlertCircle class="w-12 h-12 mx-auto mb-2 text-rose" />
              <p>{{ cameraError }}</p>
              <button @click="initCamera" class="btn btn-secondary btn-sm mt-3">Reintentar</button>
            </div>
            <div v-else-if="!cameraActive" class="camera-prompt">
              <Video class="w-12 h-12 mx-auto mb-2 text-muted animate-pulse" />
              <p>Iniciando cámara...</p>
            </div>
          </div>

          <!-- Video recording actions -->
          <div class="camera-controls">
            <!-- Manual Controls -->
            <button 
              v-if="!isRecording" 
              @click="startRecording" 
              class="btn btn-danger btn-sm"
              :disabled="!cameraActive"
            >
              <Play class="w-4 h-4 fill-current" /> Grabar Turno (Manual)
            </button>
            <button 
              v-else 
              @click="stopRecording" 
              class="btn btn-danger btn-sm"
            >
              <Square class="w-4 h-4 fill-current" /> Guardar Tiro
            </button>

            <!-- Auto Timer Buttons -->
            <button 
              v-if="!isRecording"
              @click="startAutoRecord(5)" 
              class="btn btn-secondary btn-sm"
              :disabled="!cameraActive"
            >
              Auto 5s
            </button>
            <button 
              v-if="!isRecording"
              @click="startAutoRecord(10)" 
              class="btn btn-secondary btn-sm"
              :disabled="!cameraActive"
            >
              Auto 10s
            </button>
            <button 
              v-if="!isRecording"
              @click="startAutoRecord(15)" 
              class="btn btn-secondary btn-sm"
              :disabled="!cameraActive"
            >
              Auto 15s
            </button>
          </div>
        </div>

        <!-- Recorded Plays List -->
        <div class="glass-card replays-card flex-grow">
          <h3 class="replays-title">
            <Video class="text-cyan w-5 h-5" /> Historial de Jugadas Grabadas
          </h3>
          <p class="text-xs text-muted mb-4">
            Cada tiro queda registrado a nombre del jugador del turno. Repita para analizar la jugada.
          </p>

          <div class="replay-list">
            <div 
              v-for="replay in table.history" 
              :key="replay.id" 
              class="replay-item"
            >
              <div class="replay-info">
                <span class="replay-player">{{ replay.playerName }}</span>
                <span class="replay-meta">
                  Registrada a las {{ formatTimestamp(replay.timestamp) }} • {{ replay.duration }}s
                </span>
              </div>
              <button 
                @click="openReplay(replay)" 
                class="btn btn-accent btn-sm"
              >
                Repetir Jugada
              </button>
            </div>
            
            <div v-if="table.history.length === 0" class="text-center text-muted py-8 text-sm">
              No hay jugadas grabadas en esta partida. ¡Grave un tiro para verlo aquí!
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- REPLAY VIEWER MODAL -->
    <div v-if="showReplayModal && selectedReplay" class="modal-overlay">
      <div class="modal-content">
        <div class="modal-header">
          <h3 class="flex items-center gap-2 text-white">
            <Video class="text-cyan w-5 h-5 animate-pulse" />
            <span>Repetición: Jugada de {{ selectedReplay.playerName }}</span>
          </h3>
          <button @click="closeReplay" class="btn-close-modal">
            <X class="w-5 h-5 text-muted" />
          </button>
        </div>

        <div class="modal-body">
          <video 
            ref="replayVideoElement"
            class="replay-modal-video"
            :src="selectedReplay.videoUrl"
            autoplay
            controls
            loop
          ></video>

          <!-- Playback Speed Controls for Slow Motion Analysis -->
          <div class="slow-motion-panel">
            <span class="text-xs text-muted block text-center mb-2 uppercase tracking-wide">
              Análisis en Cámara Lenta (Slow Motion)
            </span>
            <div class="speed-control">
              <button 
                v-for="speed in [0.25, 0.5, 0.75, 1.0]" 
                :key="speed"
                @click="changePlaybackSpeed(speed)"
                class="btn btn-sm btn-speed"
                :class="playbackSpeed === speed ? 'btn-accent' : 'btn-secondary'"
              >
                {{ speed === 1.0 ? 'Normal (1x)' : `${speed}x` }}
              </button>
            </div>
          </div>
        </div>

        <div class="modal-footer">
          <a 
            :href="selectedReplay.videoUrl" 
            :download="`panacho_replay_${selectedReplay.playerName}_${selectedReplay.id}.webm`" 
            class="btn btn-secondary btn-sm"
          >
            <Download class="w-4 h-4" /> Descargar Clip
          </a>
          <button @click="closeReplay" class="btn btn-primary btn-sm">
            Cerrar
          </button>
        </div>
      </div>
    </div>

    <!-- WINNER CELEBRATION / PODIUM MODAL -->
    <div v-if="showPodiumModal && activeMatchSummary" class="modal-overlay">
      <div class="modal-content podium-modal">
        <!-- Confetti effect layers -->
        <div class="confetti-container">
          <div 
            v-for="i in confettiCount" 
            :key="i" 
            class="confetti"
            :style="{
              left: `${Math.random() * 100}%`,
              animationDelay: `${Math.random() * 2}s`,
              backgroundColor: ['#f59e0b', '#10b981', '#06b6d4', '#e11d48'][Math.floor(Math.random() * 4)]
            }"
          ></div>
        </div>

        <div class="modal-header border-none text-center flex-col p-6 pb-0">
          <h2 class="text-3xl font-extrabold text-gold flex items-center justify-center gap-2 mb-1">
            <Trophy class="w-8 h-8 fill-current animate-bounce text-gold" />
            ¡FIN DE LA PARTIDA!
          </h2>
          <p class="text-sm text-secondary">A continuación se muestran las posiciones finales de la mesa.</p>
        </div>

        <div class="modal-body p-6">
          <!-- 3D PODIUM FOR 3 OR MORE PLAYERS -->
          <div v-if="activeMatchSummary.players.length >= 3" class="podium-container">
            <!-- 1st Place (Gold) -->
            <div class="podium-step first">
              <div class="winner-avatar felt-glow">🥇</div>
              <div class="winner-name">{{ activeMatchSummary.winners[0] }}</div>
              <div class="podium-pedestal">1st</div>
            </div>

            <!-- 2nd Place (Silver) -->
            <div class="podium-step second">
              <div class="winner-avatar">🥈</div>
              <div class="winner-name">{{ activeMatchSummary.winners[1] }}</div>
              <div class="podium-pedestal">2nd</div>
            </div>

            <!-- 3rd Place (Bronze) -->
            <div class="podium-step third">
              <div class="winner-avatar">🥉</div>
              <div class="winner-name">{{ activeMatchSummary.winners[2] }}</div>
              <div class="podium-pedestal">3rd</div>
            </div>
          </div>

          <!-- LIST/SIMPLE STATE FOR 1 OR 2 PLAYERS -->
          <div v-else class="simple-winner-list">
            <div 
              v-for="(pName, index) in activeMatchSummary.winners" 
              :key="index"
              class="simple-winner-item"
              :class="`rank-${index + 1}`"
            >
              <div class="flex items-center gap-3">
                <span class="text-xl font-bold">{{ index === 0 ? '🥇' : '🥈' }}</span>
                <span class="text-base font-semibold text-white">{{ pName }}</span>
              </div>
              <span class="text-lg font-bold text-cyan">
                {{ activeMatchSummary.players.find(p => p.name === pName)?.score }} pts
              </span>
            </div>
          </div>

          <!-- Complete detailed list with exact scoreboards -->
          <div class="score-summary-details mt-6">
            <h4 class="text-sm text-secondary uppercase tracking-wider mb-2 font-bold text-center">
              Puntajes Totales de la Mesa
            </h4>
            <div class="bg-black/30 border border-white/5 rounded-lg p-4">
              <div 
                v-for="p in [...activeMatchSummary.players].sort((a,b) => b.score - a.score)" 
                :key="p.name"
                class="flex justify-between items-center py-2 border-b border-white/5 last:border-0"
              >
                <span class="text-sm text-secondary font-medium">{{ p.name }}</span>
                <span class="text-sm font-bold text-white font-mono">{{ p.score }} puntos</span>
              </div>
            </div>
          </div>
        </div>

        <div class="modal-footer justify-center bg-black/20 p-6 border-none">
          <button @click="saveAndRestart" class="btn btn-secondary">
            Nueva Partida (Misma Mesa)
          </button>
          <button @click="saveAndExit" class="btn btn-primary">
            Guardar y Volver al Dashboard
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mb-6 { margin-bottom: 1.5rem; }
.mb-4 { margin-bottom: 1rem; }
.mb-2 { margin-bottom: 0.5rem; }
.mt-2 { margin-top: 0.5rem; }
.mt-6 { margin-top: 1.5rem; }
.w-full { width: 100%; }
.max-w-2xl { max-width: 42rem; }
.mx-auto { margin-left: auto; margin-right: auto; }
.p-8 { padding: 2rem; }
.flex-1 { flex: 1 1 0%; }
.text-lg { font-size: 1.125rem; }
.font-bold { font-weight: 700; }
.font-semibold { font-weight: 600; }
.text-white { color: #fff; }
.text-cyan { color: var(--accent-cyan); }
.text-gold { color: var(--accent-gold); }
.border-none { border-style: none; }
.flex-col { flex-direction: column; }
.p-6 { padding: 1.5rem; }
.pb-0 { padding-bottom: 0; }
.justify-center { justify-content: center; }

.config-title {
  font-size: 1.75rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  justify-content: center;
}

.turn-navigation-buttons {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 1rem;
}

.badge-turn {
  font-size: 0.65rem;
  background: var(--accent-felt);
  color: #fff;
  padding: 0.15rem 0.4rem;
  border-radius: 4px;
  font-weight: 800;
  letter-spacing: 0.05em;
}

/* Replay Camera Dropdowns and Inputs */
.camera-select-dropdown {
  background: rgba(0, 0, 0, 0.4);
  border: 1px solid var(--border-light);
  color: var(--text-secondary);
  font-size: 0.8rem;
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  outline: none;
  max-width: 160px;
}

.camera-select-dropdown:focus {
  border-color: var(--accent-felt);
}

.text-red-500 {
  color: var(--accent-rose);
}

.mx-auto {
  margin-left: auto;
  margin-right: auto;
}

.mb-2 {
  margin-bottom: 0.5rem;
}

.mt-3 {
  margin-top: 0.75rem;
}

.pulse-dot {
  width: 8px;
  height: 8px;
  background-color: #fff;
  border-radius: 50%;
  animation: pulse-red 1s infinite;
}

/* Modal details */
.btn-close-modal {
  background: transparent;
  border: none;
  cursor: pointer;
  padding: 0.25rem;
  display: flex;
  align-items: center;
  justify-content: center;
}

.btn-close-modal:hover {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 4px;
}

.slow-motion-panel {
  background: rgba(0,0,0,0.3);
  padding: 1rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-light);
}

.btn-speed {
  min-width: 60px;
}

/* Confetti layout */
.podium-modal {
  position: relative;
  overflow: hidden;
}

.confetti-container {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 10;
  overflow: hidden;
}

.score-summary-details {
  border-top: 1px solid var(--border-light);
  padding-top: 1rem;
}

.bg-black\/30 {
  background-color: rgba(0, 0, 0, 0.3);
}

.border-white\/5 {
  border-color: rgba(255, 255, 255, 0.05);
}

.rounded-lg {
  border-radius: 0.5rem;
}

.p-4 {
  padding: 1rem;
}

.py-2 {
  padding-top: 0.5rem;
  padding-bottom: 0.5rem;
}

.border-b {
  border-bottom-width: 1px;
}

.last\:border-0:last-child {
  border-bottom-width: 0px;
}

.text-sm {
  font-size: 0.875rem;
}

.font-medium {
  font-weight: 500;
}

.font-mono {
  font-family: monospace;
}
</style>
