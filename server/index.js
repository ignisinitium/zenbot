require('dotenv').config()

const express = require('express')
const http = require('http')
const helmet = require('helmet')
const { connect, close } = require('./config/database')
const corsMiddleware = require('./middleware/cors')
const { apiLimiter } = require('./middleware/rateLimit')
const logger = require('./utils/logger')
const { AppError } = require('./utils/errors')

// Services
const botManager = require('./services/bot-manager-service')
const websocketService = require('./services/websocket-service')

// Routes
const authRoutes = require('./routes/auth')
const apiKeyRoutes = require('./routes/apiKeys')
const botRoutes = require('./routes/bots')
const dashboardRoutes = require('./routes/dashboard')

// Set bot manager on bot routes
botRoutes.setBotManager(botManager)

const app = express()
const server = http.createServer(app)

// Trust proxy if behind reverse proxy
app.set('trust proxy', 1)

// Security middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'https:'],
      connectSrc: ["'self'", 'wss:', 'ws:']
    }
  }
}))

// CORS
app.use(corsMiddleware)

// Body parsing
app.use(express.json({ limit: '10kb' }))
app.use(express.urlencoded({ extended: true, limit: '10kb' }))

// Rate limiting
app.use('/api', apiLimiter)

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  })
})

// API Routes
app.use('/api/v1/auth', authRoutes)
app.use('/api/v1/api-keys', apiKeyRoutes)
app.use('/api/v1/bots', botRoutes)
app.use('/api/v1/dashboard', dashboardRoutes)

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Not found'
  })
})

// Global error handler
app.use((err, req, res, next) => {
  // Log error
  logger.error('Request error', {
    error: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method
  })

  // Handle known errors
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      error: err.message,
      errors: err.errors || undefined
    })
  }

  // Handle MongoDB duplicate key error
  if (err.code === 11000) {
    return res.status(409).json({
      success: false,
      error: 'Resource already exists'
    })
  }

  // Handle JWT errors
  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      error: 'Invalid or expired token'
    })
  }

  // Handle validation errors
  if (err.name === 'ValidationError') {
    return res.status(400).json({
      success: false,
      error: err.message,
      errors: err.errors
    })
  }

  // Generic error response
  res.status(500).json({
    success: false,
    error: process.env.NODE_ENV === 'development' ? err.message : 'Internal server error'
  })
})

// Initialize WebSocket
websocketService.initialize(server)

// Connect bot manager events to WebSocket
botManager.on('bot-stats', ({ botId, stats }) => {
  const bot = botManager.runningBots.get(botId)
  if (bot) {
    websocketService.emitBotStats(botId, bot.userId, stats)
  }
})

botManager.on('bot-trade', ({ botId, userId, trade }) => {
  websocketService.emitTrade(botId, userId, trade)
})

botManager.on('bot-error', ({ botId, userId, error }) => {
  websocketService.emitBotError(botId, userId, error)
})

botManager.on('bot-stopped', ({ botId, userId }) => {
  websocketService.emitBotStatus(botId, userId, 'stopped')
})

// Startup
async function start() {
  try {
    // Validate required environment variables
    const required = ['ZENBOT_ENCRYPTION_KEY', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET']
    const missing = required.filter(key => !process.env[key])
    if (missing.length > 0) {
      throw new Error(`Missing required environment variables: ${missing.join(', ')}`)
    }

    // Connect to database
    await connect()

    // Start server
    const PORT = process.env.PORT || 3001
    server.listen(PORT, () => {
      logger.info(`Server running on port ${PORT}`)
      logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`)
    })

  } catch (err) {
    logger.error('Failed to start server', { error: err.message })
    process.exit(1)
  }
}

// Graceful shutdown
async function shutdown(signal) {
  logger.info(`Received ${signal}, shutting down gracefully`)

  // Stop accepting new connections
  server.close(async () => {
    logger.info('HTTP server closed')

    // Shutdown all bots
    await botManager.shutdownAll()

    // Close database connection
    await close()

    logger.info('Graceful shutdown complete')
    process.exit(0)
  })

  // Force exit after timeout
  setTimeout(() => {
    logger.error('Forced shutdown after timeout')
    process.exit(1)
  }, 30000)
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  logger.error('Uncaught exception', { error: err.message, stack: err.stack })
  process.exit(1)
})

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled rejection', { reason, promise })
})

// Start the server
start()
