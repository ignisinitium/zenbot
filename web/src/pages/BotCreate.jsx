import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import * as botsApi from '../api/bots'
import * as apiKeysApi from '../api/apiKeys'
import * as dashboardApi from '../api/dashboard'
import LoadingSpinner from '../components/common/LoadingSpinner'

export default function BotCreate() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [apiKeys, setApiKeys] = useState([])
  const [strategies, setStrategies] = useState([])
  const [error, setError] = useState(null)

  const [form, setForm] = useState({
    name: '',
    selector: 'gdax.BTC-USD',
    strategy: 'trend_ema',
    mode: 'paper',
    apiKeyId: '',
    paperBalance: {
      currency_capital: 1000,
      asset_capital: 0
    }
  })

  useEffect(() => {
    loadData()
  }, [])

  async function loadData() {
    try {
      const [keysRes, strategiesRes] = await Promise.all([
        apiKeysApi.getApiKeys(),
        dashboardApi.getStrategies()
      ])
      setApiKeys(keysRes.apiKeys)
      setStrategies(strategiesRes.strategies)
    } catch (err) {
      setError('Failed to load data')
    } finally {
      setLoading(false)
    }
  }

  function handleChange(e) {
    const { name, value } = e.target
    if (name.startsWith('paperBalance.')) {
      const field = name.split('.')[1]
      setForm((prev) => ({
        ...prev,
        paperBalance: { ...prev.paperBalance, [field]: parseFloat(value) || 0 }
      }))
    } else {
      setForm((prev) => ({ ...prev, [name]: value }))
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)

    if (form.mode === 'live' && !form.apiKeyId) {
      setError('API key is required for live trading')
      return
    }

    setSubmitting(true)
    try {
      const { bot } = await botsApi.createBot({
        name: form.name,
        selector: form.selector,
        strategy: form.strategy,
        mode: form.mode,
        apiKeyId: form.apiKeyId || undefined,
        paperBalance: form.mode === 'paper' ? form.paperBalance : undefined
      })
      navigate(`/bots/${bot.id}`)
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create bot')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner size="large" />
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Create New Bot</h1>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow p-6 space-y-6">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Bot Name
          </label>
          <input
            type="text"
            name="name"
            required
            value={form.name}
            onChange={handleChange}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary-500 focus:border-primary-500"
            placeholder="My BTC Trading Bot"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Trading Pair
          </label>
          <select
            name="selector"
            value={form.selector}
            onChange={handleChange}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary-500 focus:border-primary-500"
          >
            <option value="gdax.BTC-USD">BTC-USD</option>
            <option value="gdax.ETH-USD">ETH-USD</option>
            <option value="gdax.ETH-BTC">ETH-BTC</option>
            <option value="gdax.LTC-USD">LTC-USD</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Strategy
          </label>
          <select
            name="strategy"
            value={form.strategy}
            onChange={handleChange}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary-500 focus:border-primary-500"
          >
            {strategies.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name} - {s.description.substring(0, 50)}...
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Trading Mode
          </label>
          <div className="flex gap-4">
            <label className="flex items-center">
              <input
                type="radio"
                name="mode"
                value="paper"
                checked={form.mode === 'paper'}
                onChange={handleChange}
                className="mr-2"
              />
              <span>Paper Trading (Simulated)</span>
            </label>
            <label className="flex items-center">
              <input
                type="radio"
                name="mode"
                value="live"
                checked={form.mode === 'live'}
                onChange={handleChange}
                className="mr-2"
              />
              <span className="text-red-600">Live Trading (Real Money)</span>
            </label>
          </div>
        </div>

        {form.mode === 'live' && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              API Key
            </label>
            {apiKeys.length === 0 ? (
              <p className="text-sm text-gray-500">
                No API keys configured.{' '}
                <a href="/api-keys" className="text-primary-600">Add one first</a>
              </p>
            ) : (
              <select
                name="apiKeyId"
                value={form.apiKeyId}
                onChange={handleChange}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary-500 focus:border-primary-500"
              >
                <option value="">Select API Key</option>
                {apiKeys.map((key) => (
                  <option key={key.id} value={key.id}>
                    {key.name} ({key.keyMasked})
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        {form.mode === 'paper' && (
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Starting Currency (USD)
              </label>
              <input
                type="number"
                name="paperBalance.currency_capital"
                value={form.paperBalance.currency_capital}
                onChange={handleChange}
                min="0"
                step="0.01"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary-500 focus:border-primary-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Starting Asset
              </label>
              <input
                type="number"
                name="paperBalance.asset_capital"
                value={form.paperBalance.asset_capital}
                onChange={handleChange}
                min="0"
                step="0.00000001"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-primary-500 focus:border-primary-500"
              />
            </div>
          </div>
        )}

        <div className="flex justify-end gap-3 pt-4">
          <button
            type="button"
            onClick={() => navigate('/bots')}
            className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50"
          >
            {submitting ? 'Creating...' : 'Create Bot'}
          </button>
        </div>
      </form>
    </div>
  )
}
