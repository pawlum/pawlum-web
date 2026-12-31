export function getMainOffsetClasses(
  fallbackActive: boolean,
  immersive: boolean,
  mobilePosition: 'top' | 'bottom',
  desktopPosition: 'left' | 'right' | 'top' | 'bottom'
): string {
  const enterClass = fallbackActive ? ' page-enter' : '';
  if (immersive) return enterClass.trim();
  const mobileClass = mobilePosition === 'top' ? 'pt-24 pb-6' : 'pt-4 pb-24';
  switch (desktopPosition) {
    case 'left':
      return `${mobileClass} md:ml-[var(--sidebar-width)] md:mr-0 md:pt-4 md:pb-6${enterClass}`;
    case 'right':
      return `${mobileClass} md:mr-[var(--sidebar-width)] md:ml-0 md:pt-4 md:pb-6${enterClass}`;
    case 'top':
      return `${mobileClass} md:ml-0 md:mr-0 md:pt-24 md:pb-6${enterClass}`;
    case 'bottom':
      return `${mobileClass} md:ml-0 md:mr-0 md:pt-4 md:pb-24${enterClass}`;
  }
}
