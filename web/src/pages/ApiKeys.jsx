import { useState, useEffect } from 'react'
import * as apiKeysApi from '../api/apiKeys'
import LoadingSpinner from '../components/common/LoadingSpinner'

export default function ApiKeys() {
  const [apiKeys, setApiKeys] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [verifying, setVerifying] = useState({})

  const [form, setForm] = useState({
    name: '',
    key: '',
    secret: '',
    passphrase: '',
    sandbox: false
  })

  useEffect(() => {
    loadApiKeys()
  }, [])

  async function loadApiKeys() {
    try {
      const response = await apiKeysApi.getApiKeys()
      setApiKeys(response.apiKeys)
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load API keys')
    } finally {
      setLoading(false)
    }
  }

  function handleChange(e) {
    const { name, value, type, checked } = e.target
    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)

    try {
      await apiKeysApi.createApiKey(form)
      setForm({ name: '', key: '', secret: '', passphrase: '', sandbox: false })
      setShowForm(false)
      await loadApiKeys()
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create API key')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleVerify(id) {
    setVerifying((prev) => ({ ...prev, [id]: true }))
    try {
      await apiKeysApi.verifyApiKey(id)
      alert('API key verified successfully!')
    } catch (err) {
      alert(err.response?.data?.error || 'Verification failed')
    } finally {
      setVerifying((prev) => ({ ...prev, [id]: false }))
    }
  }

  async function handleDelete(id) {
    if (!confirm('Are you sure you want to delete this API key?')) return
    try {
      await apiKeysApi.deleteApiKey(id)
      await loadApiKeys()
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to delete API key')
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
        <h1 className="text-2xl font-bold text-gray-900">API Keys</h1>
        <button
          onClick={() => setShowForm(true)}
          className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 text-sm font-medium"
        >
          Add API Key
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
          {error}
        </div>
      )}

      {/* Add Form */}
      {showForm && (
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-medium mb-4">Add New API Key</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Name
              </label>
              <input
                type="text"
                name="name"
                required
                value={form.name}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                placeholder="My Coinbase Keys"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                API Key
              </label>
              <input
                type="text"
                name="key"
                required
                value={form.key}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                API Secret
              </label>
              <input
                type="password"
                name="secret"
                required
                value={form.secret}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Passphrase
              </label>
              <input
                type="password"
                name="passphrase"
                required
                value={form.passphrase}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="flex items-center">
                <input
                  type="checkbox"
                  name="sandbox"
                  checked={form.sandbox}
                  onChange={handleChange}
                  className="mr-2"
                />
                <span className="text-sm text-gray-700">Sandbox Mode (Testing)</span>
              </label>
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50"
              >
                {submitting ? 'Saving...' : 'Save API Key'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* API Keys List */}
      <div className="bg-white rounded-lg shadow">
        {apiKeys.length === 0 ? (
          <div className="px-6 py-12 text-center text-gray-500">
            <p>No API keys configured.</p>
            <button
              onClick={() => setShowForm(true)}
              className="mt-2 text-primary-600 hover:text-primary-500"
            >
              Add your first API key
            </button>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {apiKeys.map((key) => (
              <div key={key.id} className="px-6 py-4 flex items-center justify-between">
                <div>
                  <p className="font-medium text-gray-900">{key.name}</p>
                  <p className="text-sm text-gray-500">
                    <code>{key.keyMasked}</code>
                    {key.sandbox && (
                      <span className="ml-2 px-2 py-0.5 bg-yellow-100 text-yellow-800 text-xs rounded">
                        Sandbox
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleVerify(key.id)}
                    disabled={verifying[key.id]}
                    className="px-3 py-1 text-sm text-primary-600 hover:text-primary-800 disabled:opacity-50"
                  >
                    {verifying[key.id] ? 'Verifying...' : 'Verify'}
                  </button>
                  <button
                    onClick={() => handleDelete(key.id)}
                    className="px-3 py-1 text-sm text-red-600 hover:text-red-800"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Security Notice */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <h3 className="font-medium text-blue-900">Security Note</h3>
        <p className="text-sm text-blue-700 mt-1">
          Your API keys are encrypted with AES-256-GCM before being stored. The encryption key
          is stored separately from the database. Only use API keys with the minimum required
          permissions for trading.
        </p>
      </div>
    </div>
  )
}
