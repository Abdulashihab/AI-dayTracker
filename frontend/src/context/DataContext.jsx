import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { useAuth } from './AuthContext'

const DataContext = createContext(null)

export function DataProvider({ children }) {
  const { token, user } = useAuth()
  const [overview, setOverview] = useState(null)
  const [loadingOverview, setLoadingOverview] = useState(false)
  const [overviewError, setOverviewError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  const bump = useCallback(() => setRefreshKey((k) => k + 1), [])

  const refreshOverview = useCallback(async () => {
    if (!token) return
    setLoadingOverview(true)
    try {
      const data = await api.get('/dashboard/overview')
      setOverview(data)
      setOverviewError('')
    } catch (err) {
      setOverviewError(err.message)
    } finally {
      setLoadingOverview(false)
    }
  }, [token])

  useEffect(() => {
    if (!token) {
      setOverview(null)
      return
    }
    refreshOverview()
  }, [token, refreshKey, user?.id, refreshOverview])

  const value = useMemo(
    () => ({ overview, loadingOverview, overviewError, refreshKey, bump, refreshOverview }),
    [overview, loadingOverview, overviewError, refreshKey, bump, refreshOverview],
  )

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used inside DataProvider')
  return ctx
}
