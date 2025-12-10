const express = require('express')
const router = express.Router()
const authService = require('../services/auth-service')
const { authenticate } = require('../middleware/auth')
const { authLimiter } = require('../middleware/rateLimit')
const {
  registerValidation,
  loginValidation,
  changePasswordValidation,
  resetPasswordValidation
} = require('../middleware/validation')
const logger = require('../utils/logger')

/**
 * POST /api/v1/auth/register
 * Register a new user
 */
router.post('/register', authLimiter, registerValidation, async (req, res, next) => {
  try {
    const { email, password, name } = req.body
    const result = await authService.register(email, password, name)

    logger.info('User registered', { email })

    res.status(201).json({
      success: true,
      message: 'Registration successful',
      ...result
    })
  } catch (err) {
    if (err.code === 'EMAIL_EXISTS') {
      return res.status(409).json({
        success: false,
        error: 'Email already registered'
      })
    }
    next(err)
  }
})

/**
 * POST /api/v1/auth/login
 * Login user
 */
router.post('/login', authLimiter, loginValidation, async (req, res, next) => {
  try {
    const { email, password } = req.body
    const result = await authService.login(email, password)

    logger.info('User logged in', { email })

    res.json({
      success: true,
      ...result
    })
  } catch (err) {
    next(err)
  }
})

/**
 * POST /api/v1/auth/logout
 * Logout user (invalidate tokens)
 */
router.post('/logout', authenticate, async (req, res, next) => {
  try {
    const refreshToken = req.body.refreshToken
    authService.logout(req.token, refreshToken)

    logger.info('User logged out', { userId: req.userId })

    res.json({
      success: true,
      message: 'Logged out successfully'
    })
  } catch (err) {
    next(err)
  }
})

/**
 * POST /api/v1/auth/refresh
 * Refresh access token
 */
router.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = req.body

    if (!refreshToken) {
      return res.status(400).json({
        success: false,
        error: 'Refresh token is required'
      })
    }

    const tokens = await authService.refreshAccessToken(refreshToken)

    res.json({
      success: true,
      ...tokens
    })
  } catch (err) {
    next(err)
  }
})

/**
 * POST /api/v1/auth/forgot-password
 * Request password reset
 */
router.post('/forgot-password', authLimiter, async (req, res, next) => {
  try {
    const { email } = req.body

    if (!email) {
      return res.status(400).json({
        success: false,
        error: 'Email is required'
      })
    }

    const result = await authService.requestPasswordReset(email)

    res.json({
      success: true,
      ...result
    })
  } catch (err) {
    next(err)
  }
})

/**
 * POST /api/v1/auth/reset-password
 * Reset password with token
 */
router.post('/reset-password', authLimiter, resetPasswordValidation, async (req, res, next) => {
  try {
    const { token, password } = req.body
    const result = await authService.resetPassword(token, password)

    logger.info('Password reset successful')

    res.json({
      success: true,
      ...result
    })
  } catch (err) {
    next(err)
  }
})

/**
 * GET /api/v1/auth/me
 * Get current user
 */
router.get('/me', authenticate, async (req, res, next) => {
  try {
    const user = await authService.getUserFromToken(req.token)

    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      })
    }

    res.json({
      success: true,
      user: user.toJSON()
    })
  } catch (err) {
    next(err)
  }
})

/**
 * PUT /api/v1/auth/me
 * Update current user profile
 */
router.put('/me', authenticate, async (req, res, next) => {
  try {
    const user = await authService.getUserFromToken(req.token)

    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      })
    }

    // Update allowed fields
    if (req.body.name) {
      user.name = req.body.name
    }
    if (req.body.settings) {
      user.settings = { ...user.settings, ...req.body.settings }
    }

    await user.save()

    res.json({
      success: true,
      user: user.toJSON()
    })
  } catch (err) {
    next(err)
  }
})

/**
 * PUT /api/v1/auth/me/password
 * Change password
 */
router.put('/me/password', authenticate, changePasswordValidation, async (req, res, next) => {
  try {
    const user = await authService.getUserFromToken(req.token)

    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      })
    }

    const { currentPassword, newPassword } = req.body
    await user.changePassword(currentPassword, newPassword)

    logger.info('Password changed', { userId: req.userId })

    res.json({
      success: true,
      message: 'Password changed successfully'
    })
  } catch (err) {
    if (err.code === 'INVALID_PASSWORD') {
      return res.status(400).json({
        success: false,
        error: 'Current password is incorrect'
      })
    }
    next(err)
  }
})

module.exports = router
