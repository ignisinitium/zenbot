const { fork } = require('child_process')
const path = require('path')
const EventEmitter = require('events')
const logger = require('../utils/logger')
const Bot = require('../models/Bot')

class BotManager extends EventEmitter {
  constructor() {
    super()
    this.runningBots = new Map() // botId -> { process, userId, config }
  }

  /**
   * Start a bot process
   */
  async startBot(botId, userId, botConfig, apiKeyCredentials) {
    if (this.runningBots.has(botId)) {
      throw new Error('Bot is already running')
    }

    logger.info('Starting bot', { botId, userId, selector: botConfig.selector })

    // Prepare environment variables for the worker
    const env = {
      ...process.env,
      BOT_ID: botId,
      USER_ID: userId,
      BOT_CONFIG: JSON.stringify({
        selector: botConfig.selector,
        strategy: botConfig.strategy,
        mode: botConfig.mode,
        options: botConfig.options,
        paperBalance: botConfig.paperBalance
      })
    }

    // Add API credentials if provided (for live trading)
    if (apiKeyCredentials) {
      env.ZENBOT_GDAX_API_KEY = apiKeyCredentials.key
      env.ZENBOT_GDAX_B64_SECRET = apiKeyCredentials.secret
      env.ZENBOT_GDAX_PASSPHRASE = apiKeyCredentials.passphrase
      env.ZENBOT_GDAX_SANDBOX = apiKeyCredentials.sandbox ? 'true' : 'false'
    }

    // Fork the bot worker process
    const workerPath = path.resolve(__dirname, '../workers/bot-worker.js')
    const botProcess = fork(workerPath, [], {
      env,
      stdio: ['pipe', 'pipe', 'pipe', 'ipc']
    })

    // Handle messages from the bot process
    botProcess.on('message', (message) => {
      this.handleBotMessage(botId, userId, message)
    })

    // Handle stdout/stderr
    botProcess.stdout.on('data', (data) => {
      logger.debug(`Bot ${botId} stdout: ${data}`)
    })

    botProcess.stderr.on('data', (data) => {
      logger.warn(`Bot ${botId} stderr: ${data}`)
    })

    // Handle process exit
    botProcess.on('exit', async (code, signal) => {
      logger.info('Bot process exited', { botId, code, signal })

      this.runningBots.delete(botId)

      // Update bot status in database
      try {
        const bot = await Bot.findById(botId)
        if (bot && bot.status === 'running') {
          await bot.setStatus(
            code === 0 ? 'stopped' : 'error',
            null,
            code !== 0 ? `Process exited with code ${code}` : null
          )
        }
      } catch (err) {
        logger.error('Error updating bot status on exit', { botId, error: err.message })
      }

      this.emit('bot-stopped', { botId, userId, code, signal })
    })

    // Handle process errors
    botProcess.on('error', async (err) => {
      logger.error('Bot process error', { botId, error: err.message })

      this.runningBots.delete(botId)

      try {
        const bot = await Bot.findById(botId)
        if (bot) {
          await bot.setStatus('error', null, err.message)
        }
      } catch (updateErr) {
        logger.error('Error updating bot status on error', { botId, error: updateErr.message })
      }

      this.emit('bot-error', { botId, userId, error: err })
    })

    // Store bot reference
    this.runningBots.set(botId, {
      process: botProcess,
      userId,
      config: botConfig,
      startedAt: new Date()
    })

    return { processId: botProcess.pid }
  }

  /**
   * Stop a bot process
   */
  async stopBot(botId, userId) {
    const bot = this.runningBots.get(botId)

    if (!bot) {
      throw new Error('Bot is not running')
    }

    if (bot.userId !== userId) {
      throw new Error('Not authorized to stop this bot')
    }

    logger.info('Stopping bot', { botId, userId })

    // Send graceful shutdown signal
    bot.process.send({ action: 'shutdown' })

    // Force kill after timeout
    const killTimeout = setTimeout(() => {
      if (this.runningBots.has(botId)) {
        logger.warn('Force killing bot', { botId })
        bot.process.kill('SIGKILL')
      }
    }, 10000)

    // Wait for process to exit
    return new Promise((resolve) => {
      bot.process.once('exit', () => {
        clearTimeout(killTimeout)
        resolve()
      })
    })
  }

  /**
   * Handle messages from bot processes
   */
  handleBotMessage(botId, userId, message) {
    logger.debug('Bot message received', { botId, messageType: message.type })

    switch (message.type) {
    case 'stats':
      this.handleStatsUpdate(botId, message.data)
      break
    case 'trade':
      this.emit('bot-trade', { botId, userId, trade: message.data })
      break
    case 'error':
      logger.error('Bot reported error', { botId, error: message.data })
      this.emit('bot-error', { botId, userId, error: message.data })
      break
    case 'status':
      this.emit('bot-status', { botId, userId, status: message.data })
      break
    default:
      logger.debug('Unknown bot message type', { botId, type: message.type })
    }
  }

  /**
   * Handle stats updates from bots
   */
  async handleStatsUpdate(botId, stats) {
    try {
      const bot = await Bot.findById(botId)
      if (bot) {
        await bot.updateStats(stats)
      }
      this.emit('bot-stats', { botId, stats })
    } catch (err) {
      logger.error('Error updating bot stats', { botId, error: err.message })
    }
  }

  /**
   * Get bot status
   */
  getBotStatus(botId) {
    const bot = this.runningBots.get(botId)
    return bot ? {
      status: 'running',
      processId: bot.process.pid,
      startedAt: bot.startedAt
    } : { status: 'stopped' }
  }

  /**
   * Get all running bots for a user
   */
  getUserBots(userId) {
    return Array.from(this.runningBots.entries())
      .filter(([, bot]) => bot.userId === userId)
      .map(([botId, bot]) => ({
        botId,
        processId: bot.process.pid,
        startedAt: bot.startedAt,
        selector: bot.config.selector
      }))
  }

  /**
   * Get all running bots
   */
  getAllRunningBots() {
    return Array.from(this.runningBots.entries()).map(([botId, bot]) => ({
      botId,
      userId: bot.userId,
      processId: bot.process.pid,
      startedAt: bot.startedAt
    }))
  }

  /**
   * Gracefully shutdown all bots
   */
  async shutdownAll() {
    logger.info('Shutting down all bots')

    const shutdownPromises = []
    for (const [botId, bot] of this.runningBots) {
      bot.process.send({ action: 'shutdown' })
      shutdownPromises.push(
        new Promise((resolve) => {
          const timeout = setTimeout(() => {
            bot.process.kill('SIGKILL')
            resolve()
          }, 10000)

          bot.process.once('exit', () => {
            clearTimeout(timeout)
            resolve()
          })
        })
      )
    }

    await Promise.all(shutdownPromises)
    logger.info('All bots shutdown complete')
  }
}

// Export singleton instance
module.exports = new BotManager()
