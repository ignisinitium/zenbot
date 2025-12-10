const rateLimit = require('express-rate-limit')

/**
 * General API rate limit
 */
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // 100 requests per window
  message: {
    success: false,
    error: 'Too many requests, please try again later'
  },
  standardHeaders: true,
  legacyHeaders: false
})

/**
 * Stricter limit for authentication endpoints
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 attempts per window
  message: {
    success: false,
    error: 'Too many login attempts, please try again later'
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true
})

/**
 * Rate limit for bot operations (start/stop)
 */
const botLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10, // 10 operations per minute
  message: {
    success: false,
    error: 'Too many bot operations, please wait'
  },
  standardHeaders: true,
  legacyHeaders: false
})

/**
 * Rate limit for API key operations
 */
const apiKeyLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 20, // 20 operations per minute
  message: {
    success: false,
    error: 'Too many API key operations, please wait'
  },
  standardHeaders: true,
  legacyHeaders: false
})

module.exports = {
  apiLimiter,
  authLimiter,
  botLimiter,
  apiKeyLimiter
}
