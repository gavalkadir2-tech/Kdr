import { useEffect, useState } from 'react'
import { getStatus, onStatus, type SyncStatus } from './sync'

export function useSyncStatus(): SyncStatus {
  const [s, setS] = useState(getStatus())
  useEffect(() => {
    const off = onStatus(setS)
    return () => {
      off()
    }
  }, [])
  return s
}
