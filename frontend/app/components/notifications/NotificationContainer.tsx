"use client";

import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  X,
} from "lucide-react";

export type NotificationType = "success" | "error" | "warning" | "info";

export interface Notification {
  id: number;
  type: NotificationType;
  title: string;
  message: string;
}

interface Props {
  notification: Notification | null;
  onDismiss: () => void;
}

const styles: Record<
  NotificationType,
  { container: string; icon: string }
> = {
  success: {
    container: "border-green-200 bg-green-50 text-green-900",
    icon: "text-green-600",
  },
  error: {
    container: "border-red-200 bg-red-50 text-red-900",
    icon: "text-red-600",
  },
  warning: {
    container: "border-amber-200 bg-amber-50 text-amber-900",
    icon: "text-amber-600",
  },
  info: {
    container: "border-blue-200 bg-blue-50 text-blue-900",
    icon: "text-blue-600",
  },
};

const icons = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

export default function NotificationContainer({
  notification,
  onDismiss,
}: Props) {
  if (!notification) return null;

  const Icon = icons[notification.type];
  const style = styles[notification.type];

  return (
    <div
      className="fixed right-4 top-4 z-[100] w-[calc(100%-2rem)] max-w-sm"
      aria-live={notification.type === "error" ? "assertive" : "polite"}
    >
      <div
        role={notification.type === "error" ? "alert" : "status"}
        className={`flex items-start gap-3 rounded-xl border p-4 shadow-lg ${style.container}`}
      >
        <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${style.icon}`} />

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{notification.title}</p>
          <p className="mt-1 text-sm opacity-90">{notification.message}</p>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="rounded-md p-1 opacity-60 transition hover:bg-black/5 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
