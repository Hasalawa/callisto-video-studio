import { create } from 'zustand';

export type NotificationKind = 'info' | 'success' | 'warning' | 'error';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  message: string;
  timestamp: string;
}

interface NotificationState {
  notifications: AppNotification[];
  pushNotification: (kind: NotificationKind, title: string, message: string) => void;
  dismissNotification: (id: string) => void;
  clearNotifications: () => void;
}

export const useNotificationStore = create<NotificationState>((set) => ({
  notifications: [],
  pushNotification: (kind, title, message) => {
    const id = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const entry: AppNotification = {
      id,
      kind,
      title,
      message,
      timestamp: new Date().toLocaleTimeString(),
    };
    set((state) => ({
      notifications: [entry, ...state.notifications].slice(0, 8),
    }));
  },
  dismissNotification: (id) =>
    set((state) => ({
      notifications: state.notifications.filter((n) => n.id !== id),
    })),
  clearNotifications: () => set({ notifications: [] }),
}));
