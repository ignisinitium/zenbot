const { verifyAccessToken, getUserFromToken } = require('../services/auth-service')
const { AuthenticationError } = require('../utils/errors')

/**
 * Authentication middleware - requires valid JWT
 */
async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AuthenticationError('No token provided')
    }

    const token = authHeader.split(' ')[1]
    const payload = verifyAccessToken(token)

    // Attach user info to request
    req.userId = payload.userId
    req.userEmail = payload.email
    req.token = token

    next()
  } catch (err) {
    next(err)
  }
}

/**
 * Optional authentication - attaches user if token present, continues if not
 */
async function optionalAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1]
      const payload = verifyAccessToken(token)

      req.userId = payload.userId
      req.userEmail = payload.email
      req.token = token
    }

    next()
  } catch (err) {
    // Token invalid but continue anyway
    next()
  }
}

/**
 * Load full user object (use after authenticate middleware)
 */
async function loadUser(req, res, next) {
  try {
    if (!req.userId) {
      throw new AuthenticationError('User not authenticated')
    }

    const user = await getUserFromToken(req.token)
    if (!user) {
      throw new AuthenticationError('User not found')
    }

    req.user = user
    next()
  } catch (err) {
    next(err)
  }
}

module.exports = {
  authenticate,
  optionalAuth,
  loadUser
}
