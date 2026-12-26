import { Injectable, computed, inject } from '@angular/core';
import { AppPreferencesService } from './app-preferences.service';
import { DockPositionService } from './dock-position.service';

export type ResolvedDrawerSide = 'left' | 'right';

@Injectable({
  providedIn: 'root',
})
export class SheetPresentationService {
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly dockPosition = inject(DockPositionService);

  readonly preference = computed(() => this.appPreferences.modalDrawerSide());

  readonly resolvedDrawerSide = computed<ResolvedDrawerSide>(() => {
    const pref = this.appPreferences.modalDrawerSide();
    if (pref === 'left' || pref === 'right') {
      return pref;
    }
    return this.dockPosition.desktopPosition() === 'right' ? 'left' : 'right';
  });

  readonly drawerBackdropClass = computed(() =>
    this.resolvedDrawerSide() === 'left'
      ? 'sheet-backdrop items-end justify-center md:items-stretch md:justify-start'
      : 'sheet-backdrop items-end justify-center md:items-stretch md:justify-end'
  );

  readonly drawerPanelBaseClass = computed(() =>
    this.resolvedDrawerSide() === 'left'
      ? 'sheet-drawer-left rounded-t-2xl rounded-b-none border-b-0 md:h-dvh md:max-h-dvh md:rounded-r-2xl md:rounded-l-none md:border-l-0 md:border-b-0'
      : 'sheet-drawer-right rounded-t-2xl rounded-b-none border-b-0 md:h-dvh md:max-h-dvh md:rounded-l-2xl md:rounded-r-none md:border-r-0 md:border-b-0'
  );
}
