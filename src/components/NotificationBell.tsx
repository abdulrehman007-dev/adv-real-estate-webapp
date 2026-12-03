import React, { useState, useEffect, useRef } from 'react';
import { Bell, CheckCheck, ExternalLink } from 'lucide-react';
import { api } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import type { InAppNotification } from '../types/index.ts';

interface NotificationBellProps {
  navigate: (path: string) => void;
  variant?: 'dark' | 'light';
}

export const NotificationBell: React.FC<NotificationBellProps> = ({ navigate, variant = 'dark' }) => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadNotifications = async () => {
    if (!user) return;
    try {
      const res = await api.getNotifications();
      setNotifications(res.notifications || []);
      setUnreadCount(res.unreadCount || 0);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    if (!user) return;
    loadNotifications();
    const timer = setInterval(loadNotifications, 45000);
    const onRefresh = () => loadNotifications();
    window.addEventListener('rea-notifications-updated', onRefresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('rea-notifications-updated', onRefresh);
    };
  }, [user?.id]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  if (!user) return null;

  const handleMarkRead = async (n: InAppNotification) => {
    try {
      if (!n.isRead) {
        await api.markNotificationRead(n.id);
        setNotifications(prev => prev.map(item => (item.id === n.id ? { ...item, isRead: true } : item)));
        setUnreadCount(prev => Math.max(0, prev - 1));
      }
      if (n.link) {
        setOpen(false);
        navigate(n.link);
      }
    } catch {
      // ignore
    }
  };

  const handleMarkAll = async () => {
    try {
      await api.markAllNotificationsRead();
      setNotifications(prev => prev.map(item => ({ ...item, isRead: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const btnClasses =
    variant === 'dark'
      ? 'h-9 w-9 rounded-lg bg-stone-900 hover:bg-stone-800 text-stone-300 hover:text-amber-300 border border-stone-800 flex items-center justify-center relative transition-colors cursor-pointer'
      : 'h-9 w-9 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 border border-stone-200 dark:border-stone-700 flex items-center justify-center relative transition-colors cursor-pointer';

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          setOpen(!open);
          if (!open) loadNotifications();
        }}
        className={btnClasses}
        aria-label="Notifications"
        title="Notifications"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-stone-950 text-[10px] font-bold flex items-center justify-center tabular-nums shadow">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl shadow-2xl z-50 overflow-hidden animate-menu-dropdown text-stone-900 dark:text-stone-100">
          <div className="px-4 py-3 border-b border-stone-100 dark:border-stone-800 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider">Notifications</p>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                {unreadCount} unread updates
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAll}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800">
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-stone-500 dark:text-stone-400">
                No notifications yet.
              </div>
            ) : (
              notifications.slice(0, 15).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleMarkRead(n)}
                  className={`w-full text-left px-4 py-3 transition-colors hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer flex items-start justify-between gap-2 ${
                    !n.isRead ? 'bg-amber-50/50 dark:bg-amber-950/20' : ''
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className={`text-xs ${!n.isRead ? 'font-bold' : 'font-medium'} text-stone-900 dark:text-stone-100`}>
                      {n.title}
                    </p>
                    <p className="text-[11px] text-stone-600 dark:text-stone-400 line-clamp-2">
                      {n.message}
                    </p>
                    <p className="text-[10px] text-stone-400 tabular-nums">
                      {new Date(n.createdAt).toLocaleString()}
                    </p>
                  </div>
                  {n.link && <ExternalLink className="w-3.5 h-3.5 text-stone-400 flex-shrink-0 mt-0.5" />}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
