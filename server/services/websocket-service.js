const { Server } = require('socket.io')
const jwt = require('jsonwebtoken')
const jwtConfig = require('../config/jwt')
const logger = require('../utils/logger')

class WebSocketService {
  constructor() {
    this.io = null
    this.userSockets = new Map() // userId -> Set of socket ids
  }

  /**
   * Initialize WebSocket server
   */
  initialize(httpServer) {
    this.io = new Server(httpServer, {
      cors: {
        origin: process.env.FRONTEND_URL || 'http://localhost:5173',
        methods: ['GET', 'POST'],
        credentials: true
      }
    })

    // Authentication middleware
    this.io.use((socket, next) => {
      const token = socket.handshake.auth.token

      if (!token) {
        return next(new Error('Authentication required'))
      }

      try {
        const payload = jwt.verify(token, jwtConfig.accessToken.secret)
        socket.userId = payload.userId
        socket.userEmail = payload.email
        next()
      } catch (err) {
        next(new Error('Invalid token'))
      }
    })

    // Connection handler
    this.io.on('connection', (socket) => {
      this.handleConnection(socket)
    })

    logger.info('WebSocket server initialized')
    return this.io
  }

  /**
   * Handle new socket connection
   */
  handleConnection(socket) {
    const userId = socket.userId

    logger.info('WebSocket client connected', { userId, socketId: socket.id })

    // Add socket to user's socket set
    if (!this.userSockets.has(userId)) {
      this.userSockets.set(userId, new Set())
    }
    this.userSockets.get(userId).add(socket.id)

    // Join user's room
    socket.join(`user:${userId}`)

    // Handle subscribing to bot updates
    socket.on('subscribe:bot', (botId) => {
      socket.join(`bot:${botId}`)
      logger.debug('Client subscribed to bot', { userId, botId })
    })

    // Handle unsubscribing from bot updates
    socket.on('unsubscribe:bot', (botId) => {
      socket.leave(`bot:${botId}`)
      logger.debug('Client unsubscribed from bot', { userId, botId })
    })

    // Handle ping/pong for connection health
    socket.on('ping', () => {
      socket.emit('pong')
    })

    // Handle disconnection
    socket.on('disconnect', () => {
      logger.info('WebSocket client disconnected', { userId, socketId: socket.id })

      const userSocketSet = this.userSockets.get(userId)
      if (userSocketSet) {
        userSocketSet.delete(socket.id)
        if (userSocketSet.size === 0) {
          this.userSockets.delete(userId)
        }
      }
    })

    // Send initial connection confirmation
    socket.emit('connected', { userId })
  }

  /**
   * Send event to a specific user
   */
  sendToUser(userId, event, data) {
    if (this.io) {
      this.io.to(`user:${userId}`).emit(event, data)
    }
  }

  /**
   * Send event to all subscribers of a bot
   */
  sendToBotSubscribers(botId, event, data) {
    if (this.io) {
      this.io.to(`bot:${botId}`).emit(event, data)
    }
  }

  /**
   * Broadcast event to all connected clients
   */
  broadcast(event, data) {
    if (this.io) {
      this.io.emit(event, data)
    }
  }

  /**
   * Emit bot status update
   */
  emitBotStatus(botId, userId, status) {
    this.sendToUser(userId, 'bot:status', { botId, status })
    this.sendToBotSubscribers(botId, 'bot:status', { botId, status })
  }

  /**
   * Emit bot stats update
   */
  emitBotStats(botId, userId, stats) {
    this.sendToUser(userId, 'bot:stats', { botId, stats })
    this.sendToBotSubscribers(botId, 'bot:stats', { botId, stats })
  }

  /**
   * Emit trade notification
   */
  emitTrade(botId, userId, trade) {
    this.sendToUser(userId, 'bot:trade', { botId, trade })
    this.sendToBotSubscribers(botId, 'bot:trade', { botId, trade })
  }

  /**
   * Emit bot error
   */
  emitBotError(botId, userId, error) {
    this.sendToUser(userId, 'bot:error', { botId, error: error.message || error })
    this.sendToBotSubscribers(botId, 'bot:error', { botId, error: error.message || error })
  }

  /**
   * Get number of connected clients
   */
  getConnectedCount() {
    return this.io ? this.io.engine.clientsCount : 0
  }

  /**
   * Get connected users
   */
  getConnectedUsers() {
    return Array.from(this.userSockets.keys())
  }
}

// Export singleton instance
module.exports = new WebSocketService()
