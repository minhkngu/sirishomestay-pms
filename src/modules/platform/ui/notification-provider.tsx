'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  EVENTS_TOPIC,
  SIGNAL_EVENT,
  signalMatches,
  userTopic,
  type EventSignal,
  type NotificationScope,
} from '../domain/notifications'
import { markAllNotificationsReadAction, markNotificationReadAction } from '../actions'

type Value = {
  count: number
  /** Tăng mỗi khi có tin mới hoặc vừa đọc hết, để danh sách đang mở tải lại. */
  version: number
  markRead: (id: string) => void
  markAllRead: () => void
}

const Context = createContext<Value | null>(null)

export function useNotifications(): Value {
  const value = useContext(Context)
  if (!value) throw new Error('Thiếu NotificationProvider')
  return value
}

const SIGNAL_DELAY = 2000
const AWAY_REFRESH = 60_000

/**
 * Giữ số chưa đọc và một kết nối Realtime cho cả trang. Không gọi server định kỳ: chỉ đếm lại khi có tín hiệu (gộp
 * trong 2 giây, tab đang hiện) hoặc khi quay lại tab sau hơn một phút.
 */
export function NotificationProvider({
  initialCount,
  scope,
  children,
}: {
  initialCount: number
  scope: NotificationScope
  children: ReactNode
}) {
  const [state, setState] = useState({ count: initialCount, from: initialCount })
  const [version, setVersion] = useState(0)
  // Layout dựng lại (sau một thao tác lưu) thì lấy số mới của server.
  if (state.from !== initialCount) setState({ count: initialCount, from: initialCount })
  const setCount = useCallback((next: (count: number) => number) => {
    setState((s) => ({ ...s, count: Math.max(0, next(s.count)) }))
  }, [])

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications/unread', { cache: 'no-store' })
      if (!res.ok) return
      const { count } = (await res.json()) as { count: number }
      setCount(() => count)
      setVersion((v) => v + 1)
    } catch {
      // Mất mạng: lần tín hiệu hoặc lần quay lại tab sau sẽ đếm lại.
    }
  }, [setCount])

  const scopeRef = useRef(scope)
  useEffect(() => {
    scopeRef.current = scope
  }, [scope])

  useEffect(() => {
    let stopped = false
    let stale = false
    let hiddenAt = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let disconnect = () => {}

    const onSignal = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (document.visibilityState === 'visible') void refresh()
        else stale = true
      }, SIGNAL_DELAY)
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now()
        return
      }
      if (stale || (hiddenAt && Date.now() - hiddenAt > AWAY_REFRESH)) {
        stale = false
        void refresh()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    // Nạp thư viện sau khi trang đã hiện, không làm nặng lần tải đầu.
    void import('@/lib/supabase/client').then(({ createSupabaseBrowserClient }) => {
      if (stopped) return
      const supabase = createSupabaseBrowserClient()
      const mine = supabase
        .channel(userTopic(scope.userId))
        .on('broadcast', { event: SIGNAL_EVENT }, onSignal)
        .subscribe()
      const events = supabase
        .channel(EVENTS_TOPIC)
        .on('broadcast', { event: SIGNAL_EVENT }, ({ payload }) => {
          if (signalMatches(scopeRef.current, payload as EventSignal)) onSignal()
        })
        .subscribe()
      disconnect = () => {
        void supabase.removeChannel(mine)
        void supabase.removeChannel(events)
      }
    })

    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
      disconnect()
    }
  }, [scope.userId, refresh])

  const markRead = useCallback(
    (id: string) => {
      setCount((count) => count - 1)
      void markNotificationReadAction(id)
    },
    [setCount],
  )
  const markAllRead = useCallback(() => {
    setCount(() => 0)
    void markAllNotificationsReadAction().then(() => setVersion((v) => v + 1))
  }, [setCount])

  const value = useMemo(
    () => ({ count: state.count, version, markRead, markAllRead }),
    [state.count, version, markRead, markAllRead],
  )
  return <Context.Provider value={value}>{children}</Context.Provider>
}
