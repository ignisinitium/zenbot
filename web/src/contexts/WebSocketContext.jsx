import { createContext, useState, useEffect, useCallback, useRef } from 'react'
import { io } from 'socket.io-client'
import { useAuth } from '../hooks/useAuth'

export const WebSocketContext = createContext(null)

export function WebSocketProvider({ children }) {
  const { user } = useAuth()
  const [connected, setConnected] = useState(false)
  const [botStats, setBotStats] = useState({})
  const [notifications, setNotifications] = useState([])
  const socketRef = useRef(null)
  const listenersRef = useRef(new Map())

  // Connect when user is authenticated
  useEffect(() => {
    if (!user) {
      if (socketRef.current) {
        socketRef.current.disconnect()
        socketRef.current = null
        setConnected(false)
      }
      return
    }

    const token = localStorage.getItem('accessToken')
    if (!token) return

    const socket = io({
      auth: { token },
      transports: ['websocket', 'polling']
    })

    socket.on('connect', () => {
      setConnected(true)
      console.log('WebSocket connected')
    })

    socket.on('disconnect', () => {
      setConnected(false)
      console.log('WebSocket disconnected')
    })

    socket.on('connect_error', (err) => {
      console.error('WebSocket connection error:', err.message)
    })

    // Handle bot events
    socket.on('bot:status', ({ botId, status }) => {
      setBotStats((prev) => ({
        ...prev,
        [botId]: { ...prev[botId], status }
      }))
    })

    socket.on('bot:stats', ({ botId, stats }) => {
      setBotStats((prev) => ({
        ...prev,
        [botId]: { ...prev[botId], ...stats }
      }))
    })

    socket.on('bot:trade', ({ botId, trade }) => {
      addNotification({
        type: 'trade',
        botId,
        message: `${trade.type.toUpperCase()} ${trade.size} @ ${trade.price}`,
        timestamp: new Date()
      })
    })

    socket.on('bot:error', ({ botId, error }) => {
      addNotification({
        type: 'error',
        botId,
        message: error,
        timestamp: new Date()
      })
    })

    socketRef.current = socket

    return () => {
      socket.disconnect()
    }
  }, [user])

  const addNotification = useCallback((notification) => {
    setNotifications((prev) => [notification, ...prev].slice(0, 50))
  }, [])

  const subscribeToBot = useCallback((botId) => {
    if (socketRef.current) {
      socketRef.current.emit('subscribe:bot', botId)
    }
  }, [])

  const unsubscribeFromBot = useCallback((botId) => {
    if (socketRef.current) {
      socketRef.current.emit('unsubscribe:bot', botId)
    }
  }, [])

  const clearNotifications = useCallback(() => {
    setNotifications([])
  }, [])

  const value = {
    connected,
    botStats,
    notifications,
    subscribeToBot,
    unsubscribeFromBot,
    clearNotifications
  }

  return (
    <WebSocketContext.Provider value={value}>
      {children}
    </WebSocketContext.Provider>
  )
}
