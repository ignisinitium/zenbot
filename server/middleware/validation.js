const { body, param, query, validationResult } = require('express-validator')
const { ValidationError } = require('../utils/errors')

/**
 * Process validation results
 */
function validate(req, res, next) {
  const errors = validationResult(req)
  if (!errors.isEmpty()) {
    const errorMessages = errors.array().map(err => ({
      field: err.path,
      message: err.msg
    }))
    throw new ValidationError('Validation failed', errorMessages)
  }
  next()
}

// Auth validations
const registerValidation = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must contain uppercase, lowercase, and number'),
  body('name')
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters')
    .escape(),
  validate
]

const loginValidation = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
  validate
]

const changePasswordValidation = [
  body('currentPassword')
    .notEmpty()
    .withMessage('Current password is required'),
  body('newPassword')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must contain uppercase, lowercase, and number'),
  validate
]

const resetPasswordValidation = [
  body('token')
    .notEmpty()
    .withMessage('Reset token is required'),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must contain uppercase, lowercase, and number'),
  validate
]

// API Key validations
const createApiKeyValidation = [
  body('name')
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Name is required and must be under 100 characters')
    .escape(),
  body('exchange')
    .optional()
    .isIn(['gdax'])
    .withMessage('Exchange must be gdax'),
  body('key')
    .notEmpty()
    .withMessage('API key is required'),
  body('secret')
    .notEmpty()
    .withMessage('API secret is required'),
  body('passphrase')
    .notEmpty()
    .withMessage('API passphrase is required'),
  body('sandbox')
    .optional()
    .isBoolean()
    .withMessage('Sandbox must be a boolean'),
  validate
]

const updateApiKeyValidation = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Name must be under 100 characters')
    .escape(),
  body('sandbox')
    .optional()
    .isBoolean()
    .withMessage('Sandbox must be a boolean'),
  body('isActive')
    .optional()
    .isBoolean()
    .withMessage('isActive must be a boolean'),
  validate
]

// Bot validations
const createBotValidation = [
  body('name')
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Name is required and must be under 100 characters')
    .escape(),
  body('selector')
    .notEmpty()
    .matches(/^gdax\.[A-Z]+-[A-Z]+$/)
    .withMessage('Selector must be in format gdax.XXX-YYY'),
  body('strategy')
    .optional()
    .isString()
    .withMessage('Strategy must be a string'),
  body('mode')
    .isIn(['live', 'paper'])
    .withMessage('Mode must be live or paper'),
  body('apiKeyId')
    .optional()
    .isMongoId()
    .withMessage('Invalid API key ID'),
  body('options')
    .optional()
    .isObject()
    .withMessage('Options must be an object'),
  body('paperBalance')
    .optional()
    .isObject()
    .withMessage('Paper balance must be an object'),
  body('paperBalance.currency_capital')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Currency capital must be a positive number'),
  body('paperBalance.asset_capital')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Asset capital must be a positive number'),
  validate
]

const updateBotValidation = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Name must be under 100 characters')
    .escape(),
  body('selector')
    .optional()
    .matches(/^gdax\.[A-Z]+-[A-Z]+$/)
    .withMessage('Selector must be in format gdax.XXX-YYY'),
  body('strategy')
    .optional()
    .isString()
    .withMessage('Strategy must be a string'),
  body('mode')
    .optional()
    .isIn(['live', 'paper'])
    .withMessage('Mode must be live or paper'),
  body('apiKeyId')
    .optional()
    .isMongoId()
    .withMessage('Invalid API key ID'),
  body('options')
    .optional()
    .isObject()
    .withMessage('Options must be an object'),
  validate
]

// Common param validations
const idParamValidation = [
  param('id')
    .isMongoId()
    .withMessage('Invalid ID format'),
  validate
]

module.exports = {
  validate,
  registerValidation,
  loginValidation,
  changePasswordValidation,
  resetPasswordValidation,
  createApiKeyValidation,
  updateApiKeyValidation,
  createBotValidation,
  updateBotValidation,
  idParamValidation
}
