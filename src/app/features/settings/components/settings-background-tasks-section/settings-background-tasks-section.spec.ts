import { TestBed } from '@angular/core/testing';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import {
  SETTINGS_SEARCH_ENTRIES,
  filterSettingsSearchEntries,
} from '../../models/settings-navigation.model';
import { SettingsBackgroundTasksSectionComponent } from './settings-background-tasks-section';

describe('SettingsBackgroundTasksSectionComponent', () => {
  const originalNotification = Object.getOwnPropertyDescriptor(window, 'Notification');

  function installMockNotification(
    permission: NotificationPermission = 'default',
    requestResult: NotificationPermission = 'granted'
  ): ReturnType<typeof vi.fn> {
    const requestPermission = vi.fn().mockResolvedValue(requestResult);
    class MockNotification {
      static permission: NotificationPermission = permission;
      static requestPermission = requestPermission;
      close = vi.fn();
    }
    Object.defineProperty(window, 'Notification', {
      configurable: true,
      writable: true,
      value: MockNotification,
    });
    return requestPermission;
  }

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [SettingsBackgroundTasksSectionComponent],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.clear();
    if (originalNotification) {
      Object.defineProperty(window, 'Notification', originalNotification);
    } else {
      delete (window as { Notification?: unknown }).Notification;
    }
    vi.restoreAllMocks();
  });

  it('persists auto-dismiss timing changes via AppPreferencesService', () => {
    installMockNotification('default');
    const fixture = TestBed.createComponent(SettingsBackgroundTasksSectionComponent);
    const prefs = TestBed.inject(AppPreferencesService);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const trigger = host.querySelector('#settings-bg-task-auto-dismiss') as HTMLButtonElement;
    expect(trigger).toBeTruthy();
    expect(trigger.getAttribute('data-value')).toBe('5s');

    trigger.click();
    fixture.detectChanges();

    const tenSecOpt = host.querySelector(
      '#settings-bg-task-auto-dismiss-listbox [role="option"][data-value="10s"]'
    ) as HTMLButtonElement;
    tenSecOpt.click();
    fixture.detectChanges();

    expect(prefs.backgroundTaskAutoDismiss()).toBe('10s');
  });

  it('requests permission when enabling system notifications and enables on granted', async () => {
    const requestPermission = installMockNotification('default', 'granted');
    const fixture = TestBed.createComponent(SettingsBackgroundTasksSectionComponent);
    const prefs = TestBed.inject(AppPreferencesService);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const toggle = host.querySelector(
      '[data-testid="toggle-background-system-notifications"]'
    ) as HTMLButtonElement;
    expect(toggle.getAttribute('aria-checked')).toBe('false');

    toggle.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(prefs.backgroundSystemNotifications()).toBe(true);
    });
    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(toggle.getAttribute('aria-checked')).toBe('true');

    toggle.click();
    fixture.detectChanges();
    expect(prefs.backgroundSystemNotifications()).toBe(false);
    expect(toggle.getAttribute('aria-checked')).toBe('false');
  });

  it('keeps preference false and shows helper hint when permission is denied', async () => {
    installMockNotification('default', 'denied');
    const fixture = TestBed.createComponent(SettingsBackgroundTasksSectionComponent);
    const prefs = TestBed.inject(AppPreferencesService);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const toggle = host.querySelector(
      '[data-testid="toggle-background-system-notifications"]'
    ) as HTMLButtonElement;

    toggle.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="bg-system-notifications-hint"]')).toBeTruthy();
    });
    expect(prefs.backgroundSystemNotifications()).toBe(false);
    expect(toggle.getAttribute('aria-checked')).toBe('false');
  });

  it('keeps preference false and shows helper hint when notifications are unsupported', () => {
    delete (window as { Notification?: unknown }).Notification;
    const fixture = TestBed.createComponent(SettingsBackgroundTasksSectionComponent);
    const prefs = TestBed.inject(AppPreferencesService);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="bg-system-notifications-hint"]')).toBeTruthy();

    const toggle = host.querySelector(
      '[data-testid="toggle-background-system-notifications"]'
    ) as HTMLButtonElement;
    toggle.click();
    fixture.detectChanges();
    expect(prefs.backgroundSystemNotifications()).toBe(false);
  });

  it('matches bilingual SETTINGS_SEARCH_ENTRIES queries', () => {
    for (const query of ['notificaciones', 'tareas', 'segundo plano', 'background', 'tasks']) {
      const ids = filterSettingsSearchEntries(SETTINGS_SEARCH_ENTRIES, query).map(
        (entry) => entry.settingId
      );
      expect(ids, `Expected query "${query}" to resolve pref-background-tasks`).toContain(
        'pref-background-tasks'
      );
    }
  });
});
