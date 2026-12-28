import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, getToken, LOGOUT_EVENT, setToken } from '../lib/api'

const AuthContext = createContext(null)

function decodeToken(token) {
  try {
    const part = token.split('.')[1]
    if (!part) return null
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    return JSON.parse(decodeURIComponent(escape(atob(padded))))
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const [token, setAuthToken] = useState(() => getToken())
  const [user, setUser] = useState(() => {
    const claims = decodeToken(getToken() || '')
    return claims
      ? { id: claims.user_id || claims.sub, name: claims.name, phone_or_email: claims.identifier, currency: 'INR' }
      : null
  })
  const [loading, setLoading] = useState(Boolean(getToken()))

  const logout = useCallback(() => {
    setToken(null)
    setAuthToken(null)
    setUser(null)
    setLoading(false)
  }, [])

  const refreshUser = useCallback(async () => {
    if (!getToken()) return null
    try {
      const profile = await api.get('/auth/me')
      setUser(profile)
      return profile
    } catch {
      // apiRequest already clears session on 401
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (token) refreshUser()
    else setLoading(false)
  }, [token, refreshUser])

  useEffect(() => {
    window.addEventListener(LOGOUT_EVENT, logout)
    return () => window.removeEventListener(LOGOUT_EVENT, logout)
  }, [logout])

  const login = useCallback((newToken, profile) => {
    setToken(newToken)
    setAuthToken(newToken)
    if (profile) setUser(profile)
    const claims = decodeToken(newToken)
    if (!profile && claims) {
      setUser({
        id: claims.user_id || claims.sub,
        name: claims.name,
        phone_or_email: claims.identifier,
        currency: 'INR',
      })
    }
    setLoading(false)
  }, [])

  const value = useMemo(
    () => ({ token, user, loading, login, logout, refreshUser }),
    [token, user, loading, login, logout, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
