import { TestBed } from '@angular/core/testing';
import { AppPreferencesService } from './app-preferences.service';
import { DockPositionService } from './dock-position.service';
import { SheetPresentationService } from './sheet-presentation.service';

describe('SheetPresentationService', () => {
  let service: SheetPresentationService;
  let appPreferences: AppPreferencesService;
  let dockPosition: DockPositionService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    appPreferences = TestBed.inject(AppPreferencesService);
    dockPosition = TestBed.inject(DockPositionService);
    service = TestBed.inject(SheetPresentationService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('defaults preference to auto and opens opposite the desktop lateral dock', () => {
    expect(service.preference()).toBe('auto');

    dockPosition.setDesktopPosition('left');
    expect(service.resolvedDrawerSide()).toBe('right');
    expect(service.drawerBackdropClass()).toBe(
      'sheet-backdrop items-end justify-center md:items-stretch md:justify-end'
    );
    expect(service.drawerPanelBaseClass()).toBe(
      'sheet-drawer-right rounded-t-2xl rounded-b-none border-b-0 md:h-dvh md:max-h-dvh md:rounded-l-2xl md:rounded-r-none md:border-r-0 md:border-b-0'
    );

    dockPosition.setDesktopPosition('right');
    expect(service.resolvedDrawerSide()).toBe('left');
    expect(service.drawerBackdropClass()).toBe(
      'sheet-backdrop items-end justify-center md:items-stretch md:justify-start'
    );
    expect(service.drawerPanelBaseClass()).toBe(
      'sheet-drawer-left rounded-t-2xl rounded-b-none border-b-0 md:h-dvh md:max-h-dvh md:rounded-r-2xl md:rounded-l-none md:border-l-0 md:border-b-0'
    );
  });

  it('resolves auto to right for top and bottom desktop dock positions', () => {
    appPreferences.updatePreferences({ modalDrawerSide: 'auto' });

    dockPosition.setDesktopPosition('top');
    expect(service.resolvedDrawerSide()).toBe('right');

    dockPosition.setDesktopPosition('bottom');
    expect(service.resolvedDrawerSide()).toBe('right');
  });

  it('respects explicit left and right drawer side overrides regardless of dock position', () => {
    dockPosition.setDesktopPosition('left');
    appPreferences.updatePreferences({ modalDrawerSide: 'left' });
    expect(service.preference()).toBe('left');
    expect(service.resolvedDrawerSide()).toBe('left');
    expect(service.drawerBackdropClass()).toContain('md:justify-start');
    expect(service.drawerPanelBaseClass()).toContain('sheet-drawer-left');

    dockPosition.setDesktopPosition('right');
    appPreferences.updatePreferences({ modalDrawerSide: 'right' });
    expect(service.preference()).toBe('right');
    expect(service.resolvedDrawerSide()).toBe('right');
    expect(service.drawerBackdropClass()).toContain('md:justify-end');
    expect(service.drawerPanelBaseClass()).toContain('sheet-drawer-right');
  });
});
