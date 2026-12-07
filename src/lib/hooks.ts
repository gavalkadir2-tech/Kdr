import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { computeReminders, type Reminder } from './logic'

export function useReminders(windowDays?: number): Reminder[] | undefined {
  return useLiveQuery(async () => {
    const [animals, health, breedings, stock] = await Promise.all([
      db.animals.toArray(),
      db.health.toArray(),
      db.breedings.toArray(),
      db.stock.toArray(),
    ])
    return computeReminders({ animals, health, breedings, stock, windowDays })
  }, [windowDays])
}
