const express = require('express')
const router = express.Router()
const Bot = require('../models/Bot')
const ApiKey = require('../models/ApiKey')
const { authenticate } = require('../middleware/auth')
const { botLimiter } = require('../middleware/rateLimit')
const {
  createBotValidation,
  updateBotValidation,
  idParamValidation
} = require('../middleware/validation')
const { NotFoundError, ValidationError } = require('../utils/errors')
const logger = require('../utils/logger')

// Bot manager will be injected
let botManager = null

function setBotManager(manager) {
  botManager = manager
}

// All routes require authentication
router.use(authenticate)

/**
 * GET /api/v1/bots
 * List all bots for current user
 */
router.get('/', async (req, res, next) => {
  try {
    const bots = await Bot.findByUser(req.userId)

    res.json({
      success: true,
      bots: bots.map(bot => bot.toJSON())
    })
  } catch (err) {
    next(err)
  }
})

/**
 * POST /api/v1/bots
 * Create a new bot configuration
 */
router.post('/', createBotValidation, async (req, res, next) => {
  try {
    const { name, selector, strategy, mode, apiKeyId, options, paperBalance } = req.body

    // If live mode, require API key
    if (mode === 'live' && !apiKeyId) {
      throw new ValidationError('API key is required for live trading')
    }

    // Verify API key ownership if provided
    if (apiKeyId) {
      const apiKey = await ApiKey.findByIdAndUser(apiKeyId, req.userId)
      if (!apiKey) {
        throw new NotFoundError('API key not found')
      }
    }

    const bot = await Bot.create(req.userId, {
      name,
      selector,
      strategy: strategy || 'trend_ema',
      mode,
      api_key_id: apiKeyId,
      options: options || {},
      paperBalance: paperBalance || { currency_capital: 1000, asset_capital: 0 }
    })

    logger.info('Bot created', { userId: req.userId, botId: bot._id })

    res.status(201).json({
      success: true,
      bot: bot.toJSON()
    })
  } catch (err) {
    next(err)
  }
})

/**
 * GET /api/v1/bots/:id
 * Get a single bot with stats
 */
router.get('/:id', idParamValidation, async (req, res, next) => {
  try {
    const bot = await Bot.findByIdAndUser(req.params.id, req.userId)

    if (!bot) {
      throw new NotFoundError('Bot not found')
    }

    // Get latest session info
    const session = await bot.getLatestSession()

    res.json({
      success: true,
      bot: bot.toJSON(),
      session: session || null
    })
  } catch (err) {
    next(err)
  }
})

/**
 * PUT /api/v1/bots/:id
 * Update bot configuration
 */
router.put('/:id', idParamValidation, updateBotValidation, async (req, res, next) => {
  try {
    const bot = await Bot.findByIdAndUser(req.params.id, req.userId)

    if (!bot) {
      throw new NotFoundError('Bot not found')
    }

    // Verify API key ownership if changing
    if (req.body.apiKeyId) {
      const apiKey = await ApiKey.findByIdAndUser(req.body.apiKeyId, req.userId)
      if (!apiKey) {
        throw new NotFoundError('API key not found')
      }
      req.body.api_key_id = req.body.apiKeyId
    }

    await bot.update(req.body)

    logger.info('Bot updated', { userId: req.userId, botId: bot._id })

    res.json({
      success: true,
      bot: bot.toJSON()
    })
  } catch (err) {
    if (err.code === 'BOT_RUNNING') {
      return res.status(400).json({
        success: false,
        error: err.message
      })
    }
    next(err)
  }
})

/**
 * DELETE /api/v1/bots/:id
 * Delete a bot
 */
router.delete('/:id', idParamValidation, async (req, res, next) => {
  try {
    const bot = await Bot.findByIdAndUser(req.params.id, req.userId)

    if (!bot) {
      throw new NotFoundError('Bot not found')
    }

    await bot.delete()

    logger.info('Bot deleted', { userId: req.userId, botId: req.params.id })

    res.json({
      success: true,
      message: 'Bot deleted'
    })
  } catch (err) {
    if (err.code === 'BOT_RUNNING') {
      return res.status(400).json({
        success: false,
        error: err.message
      })
    }
    next(err)
  }
})

/**
 * POST /api/v1/bots/:id/start
 * Start a trading bot
 */
router.post('/:id/start', botLimiter, idParamValidation, async (req, res, next) => {
  try {
    const bot = await Bot.findByIdAndUser(req.params.id, req.userId)

    if (!bot) {
      throw new NotFoundError('Bot not found')
    }

    if (bot.status === 'running') {
      return res.status(400).json({
        success: false,
        error: 'Bot is already running'
      })
    }

    // Get API key if live trading
    let apiKeyCredentials = null
    if (bot.mode === 'live') {
      if (!bot.api_key_id) {
        throw new ValidationError('API key is required for live trading')
      }

      const apiKey = await ApiKey.findByIdAndUser(bot.api_key_id, req.userId)
      if (!apiKey) {
        throw new NotFoundError('API key not found')
      }
      if (!apiKey.isActive) {
        throw new ValidationError('API key is not active')
      }

      apiKeyCredentials = apiKey.getDecryptedCredentials()
      apiKeyCredentials.sandbox = apiKey.sandbox
    }

    // Start the bot via bot manager
    if (!botManager) {
      throw new Error('Bot manager not initialized')
    }

    const result = await botManager.startBot(
      bot._id.toString(),
      req.userId,
      bot,
      apiKeyCredentials
    )

    await bot.setStatus('running', result.processId)

    logger.info('Bot started', { userId: req.userId, botId: bot._id, processId: result.processId })

    res.json({
      success: true,
      bot: bot.toJSON()
    })
  } catch (err) {
    next(err)
  }
})

/**
 * POST /api/v1/bots/:id/stop
 * Stop a trading bot
 */
router.post('/:id/stop', botLimiter, idParamValidation, async (req, res, next) => {
  try {
    const bot = await Bot.findByIdAndUser(req.params.id, req.userId)

    if (!bot) {
      throw new NotFoundError('Bot not found')
    }

    if (bot.status !== 'running') {
      return res.status(400).json({
        success: false,
        error: 'Bot is not running'
      })
    }

    // Stop the bot via bot manager
    if (!botManager) {
      throw new Error('Bot manager not initialized')
    }

    await botManager.stopBot(bot._id.toString(), req.userId)
    await bot.setStatus('stopped')

    logger.info('Bot stopped', { userId: req.userId, botId: bot._id })

    res.json({
      success: true,
      bot: bot.toJSON()
    })
  } catch (err) {
    next(err)
  }
})

/**
 * GET /api/v1/bots/:id/trades
 * Get trade history for a bot
 */
router.get('/:id/trades', idParamValidation, async (req, res, next) => {
  try {
    const bot = await Bot.findByIdAndUser(req.params.id, req.userId)

    if (!bot) {
      throw new NotFoundError('Bot not found')
    }

    const limit = Math.min(parseInt(req.query.limit) || 100, 500)
    const skip = parseInt(req.query.skip) || 0

    const trades = await bot.getTrades(limit, skip)

    res.json({
      success: true,
      trades
    })
  } catch (err) {
    next(err)
  }
})

module.exports = router
module.exports.setBotManager = setBotManager
