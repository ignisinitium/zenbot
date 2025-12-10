const express = require('express')
const router = express.Router()
const ApiKey = require('../models/ApiKey')
const { authenticate } = require('../middleware/auth')
const { apiKeyLimiter } = require('../middleware/rateLimit')
const {
  createApiKeyValidation,
  updateApiKeyValidation,
  idParamValidation
} = require('../middleware/validation')
const { NotFoundError } = require('../utils/errors')
const logger = require('../utils/logger')

// All routes require authentication
router.use(authenticate)

/**
 * GET /api/v1/api-keys
 * List all API keys for current user (masked)
 */
router.get('/', async (req, res, next) => {
  try {
    const apiKeys = await ApiKey.findByUser(req.userId)

    res.json({
      success: true,
      apiKeys: apiKeys.map(key => key.toJSON())
    })
  } catch (err) {
    next(err)
  }
})

/**
 * POST /api/v1/api-keys
 * Create a new API key
 */
router.post('/', apiKeyLimiter, createApiKeyValidation, async (req, res, next) => {
  try {
    const { name, exchange, key, secret, passphrase, sandbox } = req.body

    const apiKey = await ApiKey.create(req.userId, {
      name,
      exchange: exchange || 'gdax',
      key,
      secret,
      passphrase,
      sandbox: sandbox || false
    })

    logger.info('API key created', { userId: req.userId, keyId: apiKey._id })

    res.status(201).json({
      success: true,
      apiKey: apiKey.toJSON()
    })
  } catch (err) {
    next(err)
  }
})

/**
 * GET /api/v1/api-keys/:id
 * Get a single API key (masked)
 */
router.get('/:id', idParamValidation, async (req, res, next) => {
  try {
    const apiKey = await ApiKey.findByIdAndUser(req.params.id, req.userId)

    if (!apiKey) {
      throw new NotFoundError('API key not found')
    }

    res.json({
      success: true,
      apiKey: apiKey.toJSON()
    })
  } catch (err) {
    next(err)
  }
})

/**
 * PUT /api/v1/api-keys/:id
 * Update an API key
 */
router.put('/:id', apiKeyLimiter, idParamValidation, updateApiKeyValidation, async (req, res, next) => {
  try {
    const apiKey = await ApiKey.findByIdAndUser(req.params.id, req.userId)

    if (!apiKey) {
      throw new NotFoundError('API key not found')
    }

    await apiKey.update(req.body)

    logger.info('API key updated', { userId: req.userId, keyId: apiKey._id })

    res.json({
      success: true,
      apiKey: apiKey.toJSON()
    })
  } catch (err) {
    next(err)
  }
})

/**
 * DELETE /api/v1/api-keys/:id
 * Delete an API key
 */
router.delete('/:id', idParamValidation, async (req, res, next) => {
  try {
    const apiKey = await ApiKey.findByIdAndUser(req.params.id, req.userId)

    if (!apiKey) {
      throw new NotFoundError('API key not found')
    }

    await apiKey.delete()

    logger.info('API key deleted', { userId: req.userId, keyId: req.params.id })

    res.json({
      success: true,
      message: 'API key deleted'
    })
  } catch (err) {
    if (err.code === 'KEY_IN_USE') {
      return res.status(400).json({
        success: false,
        error: err.message
      })
    }
    next(err)
  }
})

/**
 * POST /api/v1/api-keys/:id/verify
 * Verify API key works by testing connection
 */
router.post('/:id/verify', apiKeyLimiter, idParamValidation, async (req, res, next) => {
  try {
    const apiKey = await ApiKey.findByIdAndUser(req.params.id, req.userId)

    if (!apiKey) {
      throw new NotFoundError('API key not found')
    }

    // Get decrypted credentials
    const credentials = apiKey.getDecryptedCredentials()

    // Try to connect to the exchange
    // We'll use a simple balance check to verify credentials
    const path = require('path')
    const gdaxExchange = require(path.resolve(__dirname, '../../extensions/exchanges/gdax/exchange'))

    // Create a temporary conf object with the decrypted credentials
    const tempConf = {
      gdax: {
        key: credentials.key,
        b64secret: credentials.secret,
        passphrase: credentials.passphrase,
        sandbox: apiKey.sandbox
      }
    }

    const exchange = gdaxExchange(tempConf)

    // Try to get balance to verify credentials work
    await new Promise((resolve, reject) => {
      exchange.getBalance({ currency: 'USD', asset: 'BTC' }, (err, balance) => {
        if (err) {
          reject(err)
        } else {
          resolve(balance)
        }
      })
    })

    // Update last used timestamp
    await apiKey.markUsed()

    logger.info('API key verified', { userId: req.userId, keyId: apiKey._id })

    res.json({
      success: true,
      message: 'API key is valid and working'
    })
  } catch (err) {
    logger.warn('API key verification failed', { userId: req.userId, error: err.message })

    res.status(400).json({
      success: false,
      error: 'API key verification failed: ' + (err.message || 'Unknown error')
    })
  }
})

module.exports = router
