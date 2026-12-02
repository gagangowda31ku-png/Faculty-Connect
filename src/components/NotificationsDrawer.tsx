import React from 'react';
import { Bell, CheckCheck, X } from 'lucide-react';
import { NotificationItem } from '../types/index.ts';
import { formatRelativeTime } from './StatusIndicator.tsx';

interface NotificationsDrawerProps {
  open: boolean;
  notifications: NotificationItem[];
  onClose: () => void;
  onMarkRead: (id: number) => void;
  onMarkAllRead: () => void;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  open,
  notifications,
  onClose,
  onMarkRead,
  onMarkAllRead,
}) => {
  if (!open) return null;

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
      <div className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col shadow-xl">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#0F2544]" />
            <h2 className="font-display font-semibold text-base text-slate-900">
              Notifications
            </h2>
            {unreadCount > 0 && (
              <span className="text-xs font-mono tabular-nums text-teal-700 font-semibold">
                ({unreadCount} unread)
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="px-2.5 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50 rounded-md inline-flex items-center gap-1 whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              You are all caught up. Real-time updates on appointments and
              faculty status changes will appear here.
            </div>
          ) : (
            notifications.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (!item.isRead) onMarkRead(item.id);
                }}
                className={`w-full text-left px-5 py-4 transition-colors ${
                  item.isRead ? 'bg-white' : 'bg-teal-50/40 hover:bg-teal-50/70'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-900">
                    {item.title}
                  </p>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                    {formatRelativeTime(item.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {item.message}
                </p>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
