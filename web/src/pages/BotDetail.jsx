import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import * as botsApi from '../api/bots'
import { useWebSocket } from '../hooks/useWebSocket'
import LoadingSpinner from '../components/common/LoadingSpinner'

export default function BotDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { subscribeToBot, unsubscribeFromBot, botStats } = useWebSocket()
  const [bot, setBot] = useState(null)
  const [trades, setTrades] = useState([])
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    loadBot()
    subscribeToBot(id)
    return () => unsubscribeFromBot(id)
  }, [id])

  async function loadBot() {
    try {
      setLoading(true)
      const [botRes, tradesRes] = await Promise.all([
        botsApi.getBot(id),
        botsApi.getBotTrades(id, 20)
      ])
      setBot(botRes.bot)
      setTrades(tradesRes.trades)
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load bot')
    } finally {
      setLoading(false)
    }
  }

  async function handleStart() {
    setActionLoading('starting')
    try {
      await botsApi.startBot(id)
      await loadBot()
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to start bot')
    } finally {
      setActionLoading(null)
    }
  }

  async function handleStop() {
    setActionLoading('stopping')
    try {
      await botsApi.stopBot(id)
      await loadBot()
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to stop bot')
    } finally {
      setActionLoading(null)
    }
  }

  async function handleDelete() {
    if (!confirm('Are you sure you want to delete this bot?')) return
    try {
      await botsApi.deleteBot(id)
      navigate('/bots')
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to delete bot')
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner size="large" />
      </div>
    )
  }

  if (error || !bot) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
        {error || 'Bot not found'}
      </div>
    )
  }

  // Merge real-time stats
  const stats = { ...bot.stats, ...botStats[id] }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{bot.name}</h1>
          <p className="text-gray-500">{bot.selector} - {bot.strategy}</p>
        </div>
        <div className="flex items-center gap-3">
          {bot.status === 'running' ? (
            <button
              onClick={handleStop}
              disabled={actionLoading}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
            >
              {actionLoading === 'stopping' ? 'Stopping...' : 'Stop'}
            </button>
          ) : (
            <button
              onClick={handleStart}
              disabled={actionLoading}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
            >
              {actionLoading === 'starting' ? 'Starting...' : 'Start'}
            </button>
          )}
          <button
            onClick={handleDelete}
            disabled={bot.status === 'running'}
            className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 disabled:opacity-50"
          >
            Delete
          </button>
        </div>
      </div>

      {/* Status */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow p-4">
          <p className="text-sm text-gray-500">Status</p>
          <p className={`text-lg font-semibold ${bot.status === 'running' ? 'text-green-600' : 'text-gray-600'}`}>
            {bot.status}
          </p>
        </div>
        <div className="bg-white rounded-lg shadow p-4">
          <p className="text-sm text-gray-500">Mode</p>
          <p className={`text-lg font-semibold ${bot.mode === 'live' ? 'text-red-600' : 'text-blue-600'}`}>
            {bot.mode}
          </p>
        </div>
        <div className="bg-white rounded-lg shadow p-4">
          <p className="text-sm text-gray-500">Profit</p>
          <p className={`text-lg font-semibold ${parseFloat(stats.profit || 0) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            {stats.profit || '0.00%'}
          </p>
        </div>
        <div className="bg-white rounded-lg shadow p-4">
          <p className="text-sm text-gray-500">Trades</p>
          <p className="text-lg font-semibold text-gray-900">
            {stats.trades || 0}
          </p>
        </div>
      </div>

      {/* Configuration */}
      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-medium text-gray-900">Configuration</h2>
        </div>
        <div className="px-6 py-4 grid grid-cols-2 gap-4">
          <div>
            <p className="text-sm text-gray-500">Strategy</p>
            <p className="font-medium">{bot.strategy}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Selector</p>
            <p className="font-medium">{bot.selector}</p>
          </div>
          {bot.mode === 'paper' && bot.paperBalance && (
            <>
              <div>
                <p className="text-sm text-gray-500">Paper Currency</p>
                <p className="font-medium">${bot.paperBalance.currency_capital}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Paper Asset</p>
                <p className="font-medium">{bot.paperBalance.asset_capital}</p>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Recent Trades */}
      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-medium text-gray-900">Recent Trades</h2>
        </div>
        {trades.length === 0 ? (
          <div className="px-6 py-8 text-center text-gray-500">
            No trades yet
          </div>
        ) : (
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Price</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Size</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {trades.map((trade, i) => (
                <tr key={i}>
                  <td className="px-6 py-4">
                    <span className={`px-2 py-1 rounded text-xs font-medium ${
                      trade.type === 'buy' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                    }`}>
                      {trade.type}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm">${parseFloat(trade.price).toFixed(2)}</td>
                  <td className="px-6 py-4 text-sm">{parseFloat(trade.size).toFixed(8)}</td>
                  <td className="px-6 py-4 text-sm text-gray-500">
                    {new Date(trade.time).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
