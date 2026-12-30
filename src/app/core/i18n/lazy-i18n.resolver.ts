import { inject } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { I18nService, LazyI18nDomain } from './i18n.service';

export function lazyI18nResolver(...domains: LazyI18nDomain[]): ResolveFn<void> {
  return async () => {
    const i18n = inject(I18nService);
    await Promise.all(domains.map((domain) => i18n.ensureDomain(domain)));
  };
}
