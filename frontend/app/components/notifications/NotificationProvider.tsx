"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

import NotificationContainer, {
  type Notification,
  type NotificationType,
} from "./NotificationContainer";

interface NotificationContextValue {
  notify: (
    type: NotificationType,
    title: string,
    message: string
  ) => void;
  dismissNotification: () => void;
}

const NotificationContext =
  createContext<NotificationContextValue | null>(null);

export function useNotification() {
  const context = useContext(NotificationContext);

  if (!context) {
    throw new Error(
      "useNotification must be used within NotificationProvider"
    );
  }

  return context;
}

export default function NotificationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [notification, setNotification] =
    useState<Notification | null>(null);

  // Show a new notification globally.
  const notify = useCallback(
    (type: NotificationType, title: string, message: string) => {
      setNotification({
        id: Date.now(),
        type,
        title,
        message,
      });
    },
    []
  );

  // Dismiss the currently visible notification.
  const dismissNotification = useCallback(() => {
    setNotification(null);
  }, []);

  // Automatically dismiss after 4 seconds.
  useEffect(() => {
    if (!notification) return;

    const timeout = window.setTimeout(() => {
      setNotification(null);
    }, 4000);

    return () => window.clearTimeout(timeout);
  }, [notification]);

  return (
    <NotificationContext.Provider
      value={{ notify, dismissNotification }}
    >
      {children}

      <NotificationContainer
        notification={notification}
        onDismiss={dismissNotification}
      />
    </NotificationContext.Provider>
  );
}
