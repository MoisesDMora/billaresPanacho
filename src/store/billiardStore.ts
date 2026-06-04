import { reactive } from 'vue'

export interface Player {
  name: string
  score: number
}

export interface PlayReplay {
  id: string
  playerName: string
  timestamp: number
  videoUrl: string
  duration: number
}

export interface MatchSummary {
  id: string
  gameType: string
  players: Player[]
  startTime: number
  endTime: number
  winners: string[]
}

export interface Table {
  id: number
  name: string
  status: 'free' | 'occupied'
  gameType: string
  players: Player[]
  currentTurnIndex: number
  startTime: number | null
  elapsedSeconds: number
  history: PlayReplay[]
  matchHistory: MatchSummary[]
}

const DEFAULT_TABLES = 1

// Create tables initial state
const createInitialTables = (): Table[] => {
  const tables: Table[] = []
  for (let i = 1; i <= DEFAULT_TABLES; i++) {
    tables.push({
      id: i,
      name: `Mesa ${i}`,
      status: 'free',
      gameType: '',
      players: [],
      currentTurnIndex: 0,
      startTime: null,
      elapsedSeconds: 0,
      history: [],
      matchHistory: []
    })
  }
  return tables
}

export const store = reactive({
  tables: createInitialTables(),
  
  initializeStore() {
    const saved = localStorage.getItem('panacho_billiard_store')
    if (saved) {
      try {
        const parsed = JSON.parse(saved)
        // Merge saved data with initial data to preserve properties
        this.tables = this.tables.map(t => {
          const match = parsed.find((p: any) => p.id === t.id)
          if (match) {
            return {
              ...t,
              ...match,
              // History videoUrls are revoked on page reload anyway, but we keep metadata
              history: match.history || []
            }
          }
          return t
        })
      } catch (e) {
        console.error('Error loading store from localStorage:', e)
      }
    }

    // Start timer interval for occupied tables
    setInterval(() => {
      this.tables.forEach(table => {
        if (table.status === 'occupied' && table.startTime) {
          table.elapsedSeconds = Math.floor((Date.now() - table.startTime) / 1000)
        }
      })
      this.saveToStorage()
    }, 1000)
  },

  saveToStorage() {
    // Avoid saving Blob URLs or filter them, they won't work on refresh
    const serialized = this.tables.map(t => ({
      id: t.id,
      name: t.name,
      status: t.status,
      gameType: t.gameType,
      players: t.players,
      currentTurnIndex: t.currentTurnIndex,
      startTime: t.startTime,
      elapsedSeconds: t.elapsedSeconds,
      // Save metadata but we might filter out non-functional videoUrls
      history: t.history.map(h => ({
        id: h.id,
        playerName: h.playerName,
        timestamp: h.timestamp,
        videoUrl: h.videoUrl, // Note: active URLs will only work while browser session lives
        duration: h.duration
      })),
      matchHistory: t.matchHistory
    }))
    localStorage.setItem('panacho_billiard_store', JSON.stringify(serialized))
  },

  startMatch(tableId: number, players: string[], gameType: string) {
    const table = this.tables.find(t => t.id === tableId)
    if (table) {
      table.status = 'occupied'
      table.gameType = gameType
      table.players = players.map(name => ({ name, score: 0 }))
      table.currentTurnIndex = 0
      table.startTime = Date.now()
      table.elapsedSeconds = 0
      table.history = []
      this.saveToStorage()
    }
  },

  nextTurn(tableId: number) {
    const table = this.tables.find(t => t.id === tableId)
    if (table && table.players.length > 0) {
      table.currentTurnIndex = (table.currentTurnIndex + 1) % table.players.length
      this.saveToStorage()
    }
  },

  prevTurn(tableId: number) {
    const table = this.tables.find(t => t.id === tableId)
    if (table && table.players.length > 0) {
      table.currentTurnIndex = (table.currentTurnIndex - 1 + table.players.length) % table.players.length
      this.saveToStorage()
    }
  },

  incrementScore(tableId: number, playerIndex: number, amount: number) {
    const table = this.tables.find(t => t.id === tableId)
    if (table && table.players[playerIndex]) {
      table.players[playerIndex].score = Math.max(0, table.players[playerIndex].score + amount)
      this.saveToStorage()
    }
  },

  addPlayReplay(tableId: number, playerName: string, videoUrl: string, duration: number) {
    const table = this.tables.find(t => t.id === tableId)
    if (table) {
      table.history.unshift({
        id: Math.random().toString(36).substring(2, 9),
        playerName,
        timestamp: Date.now(),
        videoUrl,
        duration
      })
      this.saveToStorage()
    }
  },

  endMatch(tableId: number): MatchSummary | null {
    const table = this.tables.find(t => t.id === tableId)
    if (table && table.status === 'occupied') {
      const sortedPlayers = [...table.players].sort((a, b) => b.score - a.score)
      const winners = sortedPlayers.map(p => p.name)
      
      const summary: MatchSummary = {
        id: Math.random().toString(36).substring(2, 9),
        gameType: table.gameType,
        players: [...table.players],
        startTime: table.startTime || Date.now(),
        endTime: Date.now(),
        winners
      }

      table.matchHistory.unshift(summary)
      
      // Keep details in table so they can be shown in the podium dialog,
      // but clear table status.
      table.status = 'free'
      table.startTime = null
      table.elapsedSeconds = 0
      
      this.saveToStorage()
      return summary
    }
    return null
  },

  resetTable(tableId: number) {
    const table = this.tables.find(t => t.id === tableId)
    if (table) {
      // Revoke all local video urls to free up memory
      table.history.forEach(h => {
        if (h.videoUrl.startsWith('blob:')) {
          URL.revokeObjectURL(h.videoUrl)
        }
      })
      
      table.status = 'free'
      table.gameType = ''
      table.players = []
      table.currentTurnIndex = 0
      table.startTime = null
      table.elapsedSeconds = 0
      table.history = []
      this.saveToStorage()
    }
  }
})
