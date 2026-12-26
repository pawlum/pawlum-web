export type SystemNotificationPermission = NotificationPermission | 'unsupported';

export function isSystemNotificationSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    typeof window.Notification === 'function'
  );
}

export function getSystemNotificationPermission(): SystemNotificationPermission {
  if (!isSystemNotificationSupported()) {
    return 'unsupported';
  }
  try {
    return window.Notification.permission;
  } catch {
    return 'unsupported';
  }
}

export async function requestSystemNotificationPermission(): Promise<SystemNotificationPermission> {
  if (!isSystemNotificationSupported()) {
    return 'unsupported';
  }
  try {
    return await window.Notification.requestPermission();
  } catch {
    return getSystemNotificationPermission();
  }
}

export function sendBackgroundSystemNotification(
  title: string,
  body: string,
  tag?: string
): boolean {
  if (typeof document === 'undefined' || document.hidden !== true) {
    return false;
  }
  if (!isSystemNotificationSupported() || getSystemNotificationPermission() !== 'granted') {
    return false;
  }
  try {
    const notification = new window.Notification(title, tag ? { body, tag } : { body });
    notification.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore focus errors in restricted environments.
      }
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}
