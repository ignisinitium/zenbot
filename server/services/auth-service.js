const jwt = require('jsonwebtoken')
const crypto = require('crypto')
const jwtConfig = require('../config/jwt')
const User = require('../models/User')
const { AuthenticationError } = require('../utils/errors')

// In-memory blacklist for invalidated tokens (in production, use Redis)
const tokenBlacklist = new Set()

/**
 * Generate access and refresh tokens
 */
function generateTokens(user) {
  const payload = {
    userId: user._id.toString(),
    email: user.email
  }

  const accessToken = jwt.sign(payload, jwtConfig.accessToken.secret, {
    expiresIn: jwtConfig.accessToken.expiresIn
  })

  const refreshToken = jwt.sign(
    { ...payload, tokenType: 'refresh' },
    jwtConfig.refreshToken.secret,
    { expiresIn: jwtConfig.refreshToken.expiresIn }
  )

  return {
    accessToken,
    refreshToken,
    expiresIn: 900 // 15 minutes in seconds
  }
}

/**
 * Verify access token
 */
function verifyAccessToken(token) {
  if (tokenBlacklist.has(token)) {
    throw new AuthenticationError('Token has been invalidated')
  }

  try {
    return jwt.verify(token, jwtConfig.accessToken.secret)
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AuthenticationError('Token has expired')
    }
    throw new AuthenticationError('Invalid token')
  }
}

/**
 * Verify refresh token
 */
function verifyRefreshToken(token) {
  if (tokenBlacklist.has(token)) {
    throw new AuthenticationError('Token has been invalidated')
  }

  try {
    const payload = jwt.verify(token, jwtConfig.refreshToken.secret)
    if (payload.tokenType !== 'refresh') {
      throw new AuthenticationError('Invalid token type')
    }
    return payload
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AuthenticationError('Refresh token has expired')
    }
    throw new AuthenticationError('Invalid refresh token')
  }
}

/**
 * Register a new user
 */
async function register(email, password, name) {
  const user = await User.create({ email, password, name })
  const tokens = generateTokens(user)

  return {
    user: user.toJSON(),
    ...tokens
  }
}

/**
 * Login user
 */
async function login(email, password) {
  const user = await User.findByEmail(email)

  if (!user) {
    throw new AuthenticationError('Invalid email or password')
  }

  if (user.status !== 'active') {
    throw new AuthenticationError('Account is not active')
  }

  const isMatch = await user.comparePassword(password)
  if (!isMatch) {
    throw new AuthenticationError('Invalid email or password')
  }

  await user.updateLastLogin()
  const tokens = generateTokens(user)

  return {
    user: user.toJSON(),
    ...tokens
  }
}

/**
 * Logout user (invalidate tokens)
 */
function logout(accessToken, refreshToken) {
  if (accessToken) {
    tokenBlacklist.add(accessToken)
  }
  if (refreshToken) {
    tokenBlacklist.add(refreshToken)
  }
}

/**
 * Refresh access token
 */
async function refreshAccessToken(refreshToken) {
  const payload = verifyRefreshToken(refreshToken)
  const user = await User.findById(payload.userId)

  if (!user || user.status !== 'active') {
    throw new AuthenticationError('User not found or inactive')
  }

  // Invalidate old refresh token
  tokenBlacklist.add(refreshToken)

  // Generate new tokens
  return generateTokens(user)
}

/**
 * Request password reset
 */
async function requestPasswordReset(email) {
  const user = await User.findByEmail(email)

  // Don't reveal whether email exists
  if (!user) {
    return { message: 'If an account exists, a reset email will be sent' }
  }

  const resetToken = await user.createPasswordResetToken()

  // In production, send email with reset link
  // For now, just return the token (for development/testing)
  return {
    message: 'If an account exists, a reset email will be sent',
    // Remove this in production:
    resetToken: process.env.NODE_ENV === 'development' ? resetToken : undefined
  }
}

/**
 * Reset password with token
 */
async function resetPassword(token, newPassword) {
  const hashedToken = crypto
    .createHash('sha256')
    .update(token)
    .digest('hex')

  const user = await User.findByPasswordResetToken(hashedToken)

  if (!user) {
    throw new AuthenticationError('Invalid or expired reset token')
  }

  await user.resetPassword(newPassword)

  return { message: 'Password has been reset successfully' }
}

/**
 * Get user from token
 */
async function getUserFromToken(token) {
  const payload = verifyAccessToken(token)
  return User.findById(payload.userId)
}

// Clean up expired tokens from blacklist periodically
setInterval(() => {
  // This is a simple cleanup - in production use Redis with TTL
  tokenBlacklist.clear()
}, 24 * 60 * 60 * 1000) // Clean every 24 hours

module.exports = {
  generateTokens,
  verifyAccessToken,
  verifyRefreshToken,
  register,
  login,
  logout,
  refreshAccessToken,
  requestPasswordReset,
  resetPassword,
  getUserFromToken
}
