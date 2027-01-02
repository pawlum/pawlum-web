import { InjectionToken } from '@angular/core';
import type { ExplorePage } from './explore-page';

export const EXPLORE_PAGE_CONTEXT = new InjectionToken<ExplorePage>('ExplorePageContext');
