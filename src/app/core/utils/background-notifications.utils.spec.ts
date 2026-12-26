import {
  getSystemNotificationPermission,
  isSystemNotificationSupported,
  requestSystemNotificationPermission,
  sendBackgroundSystemNotification,
} from './background-notifications.utils';

describe('background-notifications.utils', () => {
  const originalNotification = Object.getOwnPropertyDescriptor(window, 'Notification');
  const originalHidden = Object.getOwnPropertyDescriptor(document, 'hidden');

  function setDocumentHidden(hidden: boolean): void {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => hidden,
    });
  }

  function installMockNotification(
    permission: NotificationPermission = 'granted',
    requestResult: NotificationPermission = permission
  ): {
    instances: {
      title: string;
      options?: NotificationOptions;
      onclick: (() => void) | null;
      close: ReturnType<typeof vi.fn>;
    }[];
    requestPermission: ReturnType<typeof vi.fn>;
  } {
    const instances: {
      title: string;
      options?: NotificationOptions;
      onclick: (() => void) | null;
      close: ReturnType<typeof vi.fn>;
    }[] = [];
    const requestPermission = vi.fn().mockResolvedValue(requestResult);

    class MockNotification {
      static permission: NotificationPermission = permission;
      static requestPermission = requestPermission;
      onclick: (() => void) | null = null;
      close = vi.fn();

      constructor(title: string, options?: NotificationOptions) {
        instances.push({
          title,
          options,
          onclick: null,
          close: this.close,
        });
        Object.defineProperty(this, 'onclick', {
          get: () => instances[instances.length - 1]?.onclick ?? null,
          set: (handler: (() => void) | null) => {
            if (instances.length > 0) {
              instances[instances.length - 1].onclick = handler;
            }
          },
        });
      }
    }

    Object.defineProperty(window, 'Notification', {
      configurable: true,
      writable: true,
      value: MockNotification,
    });

    return { instances, requestPermission };
  }

  afterEach(() => {
    if (originalNotification) {
      Object.defineProperty(window, 'Notification', originalNotification);
    } else {
      delete (window as { Notification?: unknown }).Notification;
    }

    if (originalHidden) {
      Object.defineProperty(document, 'hidden', originalHidden);
    } else {
      delete (document as { hidden?: unknown }).hidden;
    }
    vi.restoreAllMocks();
  });

  it('reports unsupported when window.Notification is unavailable', async () => {
    delete (window as { Notification?: unknown }).Notification;

    expect(isSystemNotificationSupported()).toBe(false);
    expect(getSystemNotificationPermission()).toBe('unsupported');
    expect(await requestSystemNotificationPermission()).toBe('unsupported');
    expect(sendBackgroundSystemNotification('Title', 'Body')).toBe(false);
  });

  it('reads and requests permission when supported', async () => {
    const mock = installMockNotification('default', 'granted');

    expect(isSystemNotificationSupported()).toBe(true);
    expect(getSystemNotificationPermission()).toBe('default');
    expect(await requestSystemNotificationPermission()).toBe('granted');
    expect(mock.requestPermission).toHaveBeenCalledTimes(1);
  });

  it('does not fire notification when document is visible', () => {
    const mock = installMockNotification('granted');
    setDocumentHidden(false);

    expect(sendBackgroundSystemNotification('Done', 'Backup complete', 'task-1')).toBe(false);
    expect(mock.instances).toHaveLength(0);
  });

  it('does not fire notification when permission is not granted', () => {
    const mock = installMockNotification('denied');
    setDocumentHidden(true);

    expect(sendBackgroundSystemNotification('Done', 'Backup complete', 'task-1')).toBe(false);
    expect(mock.instances).toHaveLength(0);
  });

  it('fires notification strictly when hidden and granted, and focuses window on click', () => {
    const mock = installMockNotification('granted');
    setDocumentHidden(true);
    const focusSpy = vi.spyOn(window, 'focus').mockImplementation(() => {});

    const sent = sendBackgroundSystemNotification('Backup ready', '100 books exported', 'bg-1');
    expect(sent).toBe(true);
    expect(mock.instances).toHaveLength(1);
    expect(mock.instances[0].title).toBe('Backup ready');
    expect(mock.instances[0].options).toEqual({
      body: '100 books exported',
      tag: 'bg-1',
    });

    mock.instances[0].onclick?.();
    expect(focusSpy).toHaveBeenCalledTimes(1);
    expect(mock.instances[0].close).toHaveBeenCalledTimes(1);
  });
});
