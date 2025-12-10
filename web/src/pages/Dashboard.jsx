import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import * as dashboardApi from '../api/dashboard'
import LoadingSpinner from '../components/common/LoadingSpinner'

function StatCard({ title, value, subtitle, color = 'blue' }) {
  const colors = {
    blue: 'bg-blue-500',
    green: 'bg-green-500',
    yellow: 'bg-yellow-500',
    red: 'bg-red-500'
  }

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <div className="flex items-center">
        <div className={`${colors[color]} rounded-lg p-3`}>
          <div className="h-6 w-6 text-white" />
        </div>
        <div className="ml-4">
          <p className="text-sm font-medium text-gray-500">{title}</p>
          <p className="text-2xl font-semibold text-gray-900">{value}</p>
          {subtitle && <p className="text-sm text-gray-500">{subtitle}</p>}
        </div>
      </div>
    </div>
  )
}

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

export default function Dashboard() {
  const [overview, setOverview] = useState(null)
  const [recentTrades, setRecentTrades] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    loadDashboard()
  }, [])

  async function loadDashboard() {
    try {
      setLoading(true)
      const [overviewRes, tradesRes] = await Promise.all([
        dashboardApi.getOverview(),
        dashboardApi.getRecentTrades(10)
      ])
      setOverview(overviewRes.overview)
      setRecentTrades(tradesRes.trades)
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load dashboard')
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner size="large" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
        {error}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <Link
          to="/bots/new"
          className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 text-sm font-medium"
        >
          New Bot
        </Link>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Bots"
          value={overview?.totalBots || 0}
          subtitle={`${overview?.runningBots || 0} running`}
          color="blue"
        />
        <StatCard
          title="Running Bots"
          value={overview?.runningBots || 0}
          color="green"
        />
        <StatCard
          title="Total Trades"
          value={overview?.totalTrades || 0}
          color="yellow"
        />
        <StatCard
          title="Total Profit"
          value={`${overview?.totalProfit?.toFixed(2) || '0.00'}%`}
          color={overview?.totalProfit >= 0 ? 'green' : 'red'}
        />
      </div>

      {/* Bot List */}
      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-medium text-gray-900">Your Bots</h2>
        </div>
        <div className="divide-y divide-gray-200">
          {overview?.bots?.length === 0 ? (
            <div className="px-6 py-8 text-center text-gray-500">
              <p>No bots created yet.</p>
              <Link to="/bots/new" className="text-primary-600 hover:text-primary-500">
                Create your first bot
              </Link>
            </div>
          ) : (
            overview?.bots?.map((bot) => (
              <Link
                key={bot.id}
                to={`/bots/${bot.id}`}
                className="block px-6 py-4 hover:bg-gray-50"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900">{bot.name}</p>
                    <p className="text-sm text-gray-500">
                      {bot.selector} - {bot.strategy} ({bot.mode})
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    {bot.stats?.profit && (
                      <span className={`text-sm font-medium ${
                        parseFloat(bot.stats.profit) >= 0 ? 'text-green-600' : 'text-red-600'
                      }`}>
                        {bot.stats.profit}
                      </span>
                    )}
                    <BotStatusBadge status={bot.status} />
                  </div>
                </div>
              </Link>
            ))
          )}
        </div>
      </div>

      {/* Recent Trades */}
      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-medium text-gray-900">Recent Trades</h2>
        </div>
        <div className="overflow-x-auto">
          {recentTrades.length === 0 ? (
            <div className="px-6 py-8 text-center text-gray-500">
              No trades yet
            </div>
          ) : (
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Bot
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Type
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Price
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Size
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Time
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {recentTrades.map((trade) => (
                  <tr key={trade.id}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {trade.botName || trade.selector}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        trade.type === 'buy' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                      }`}>
                        {trade.type}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      ${parseFloat(trade.price).toFixed(2)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {parseFloat(trade.size).toFixed(8)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {new Date(trade.time).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}
