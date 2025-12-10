import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import * as botsApi from '../api/bots'
import LoadingSpinner from '../components/common/LoadingSpinner'

function BotStatusBadge({ status }) {
  const statusStyles = {
    running: 'bg-green-100 text-green-800',
    stopped: 'bg-gray-100 text-gray-800',
    error: 'bg-red-100 text-red-800',
    starting: 'bg-yellow-100 text-yellow-800',
    stopping: 'bg-yellow-100 text-yellow-800'
  }

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${statusStyles[status] || statusStyles.stopped}`}>
      {status}
    </span>
  )
}

export default function Bots() {
  const [bots, setBots] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [actionLoading, setActionLoading] = useState({})

  useEffect(() => {
    loadBots()
  }, [])

  async function loadBots() {
    try {
      setLoading(true)
      const response = await botsApi.getBots()
      setBots(response.bots)
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load bots')
    } finally {
      setLoading(false)
    }
  }

  async function handleStart(botId) {
    setActionLoading((prev) => ({ ...prev, [botId]: 'starting' }))
    try {
      await botsApi.startBot(botId)
      await loadBots()
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to start bot')
    } finally {
      setActionLoading((prev) => ({ ...prev, [botId]: null }))
    }
  }

  async function handleStop(botId) {
    setActionLoading((prev) => ({ ...prev, [botId]: 'stopping' }))
    try {
      await botsApi.stopBot(botId)
      await loadBots()
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to stop bot')
    } finally {
      setActionLoading((prev) => ({ ...prev, [botId]: null }))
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
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Trading Bots</h1>
        <Link
          to="/bots/new"
          className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 text-sm font-medium"
        >
          New Bot
        </Link>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
          {error}
        </div>
      )}

      <div className="bg-white rounded-lg shadow overflow-hidden">
        {bots.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-gray-500 mb-4">No bots created yet.</p>
            <Link
              to="/bots/new"
              className="text-primary-600 hover:text-primary-500 font-medium"
            >
              Create your first bot
            </Link>
          </div>
        ) : (
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Selector
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Strategy
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Mode
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Profit
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {bots.map((bot) => (
                <tr key={bot.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <Link
                      to={`/bots/${bot.id}`}
                      className="text-primary-600 hover:text-primary-900 font-medium"
                    >
                      {bot.name}
                    </Link>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {bot.selector}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {bot.strategy}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <span className={`px-2 py-1 rounded text-xs font-medium ${
                      bot.mode === 'live' ? 'bg-red-100 text-red-800' : 'bg-blue-100 text-blue-800'
                    }`}>
                      {bot.mode}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <BotStatusBadge status={bot.status} />
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    {bot.stats?.profit ? (
                      <span className={parseFloat(bot.stats.profit) >= 0 ? 'text-green-600' : 'text-red-600'}>
                        {bot.stats.profit}
                      </span>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                    {bot.status === 'running' ? (
                      <button
                        onClick={() => handleStop(bot.id)}
                        disabled={actionLoading[bot.id]}
                        className="text-red-600 hover:text-red-900 disabled:opacity-50"
                      >
                        {actionLoading[bot.id] === 'stopping' ? 'Stopping...' : 'Stop'}
                      </button>
                    ) : (
                      <button
                        onClick={() => handleStart(bot.id)}
                        disabled={actionLoading[bot.id]}
                        className="text-green-600 hover:text-green-900 disabled:opacity-50"
                      >
                        {actionLoading[bot.id] === 'starting' ? 'Starting...' : 'Start'}
                      </button>
                    )}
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
