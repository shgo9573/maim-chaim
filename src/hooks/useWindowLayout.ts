import { useEffect, useState } from 'react';

export interface WindowLayout {
  width: number;
  height: number;
  isMobile: boolean;
  isCompact: boolean;
  isShort: boolean;
  usesSideNavigation: boolean;
  captionHeight: number;
  tabBodyHeight: number;
  tabShapeHeight: number;
  bottomNavigationBarHeight: number;
  navRailWidth: number;
  topBarHeight: number;
  fieldHeight: number;
}

/** Mirrors Otzaria's LayoutBreakpoints and AppDensity window rules. */
export function resolveWindowLayout(width: number, height: number, isMobile: boolean): WindowLayout {
  const safeWidth = Number.isFinite(width) && width >= 0 ? width : 1280;
  const safeHeight = Number.isFinite(height) && height >= 0 ? height : 800;
  const isShort = safeHeight < 480;
  const isCompact = isMobile
    ? Math.min(safeWidth, safeHeight) < 600
    : safeWidth < 600 || isShort;
  const captionHeight = isCompact ? 32 : 40;
  const tabBodyHeight = isCompact ? 26 : 32;

  return {
    width: safeWidth,
    height: safeHeight,
    isMobile,
    isCompact,
    isShort,
    usesSideNavigation: safeWidth >= 600 || isShort,
    captionHeight,
    tabBodyHeight,
    tabShapeHeight: captionHeight - (captionHeight - tabBodyHeight) / 2,
    bottomNavigationBarHeight: isCompact ? 48 : 64,
    navRailWidth: isCompact ? 52 : 74,
    topBarHeight: isCompact ? 44 : 56,
    fieldHeight: isCompact ? 36 : 48,
  };
}

function detectMobilePlatform(): boolean {
  if (typeof window === 'undefined') return false;
  const userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const mobileUserAgent = /Android|iPhone|iPad|iPod/i.test(userAgent);
  return mobileUserAgent || Boolean(window.matchMedia?.('(pointer: coarse)').matches);
}

function readWindowLayout(): WindowLayout {
  return resolveWindowLayout(window.innerWidth, window.innerHeight, detectMobilePlatform());
}

/** Shared responsive measurements for the window caption, navigation and reader tabs. */
export function useWindowLayout(): WindowLayout {
  const [layout, setLayout] = useState<WindowLayout>(() =>
    typeof window === 'undefined'
      ? resolveWindowLayout(1280, 800, false)
      : readWindowLayout(),
  );

  useEffect(() => {
    const update = () => setLayout(readWindowLayout());
    const coarsePointer = window.matchMedia?.('(pointer: coarse)');
    window.addEventListener('resize', update, { passive: true });
    window.visualViewport?.addEventListener('resize', update);
    coarsePointer?.addEventListener('change', update);
    return () => {
      window.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('resize', update);
      coarsePointer?.removeEventListener('change', update);
    };
  }, []);

  return layout;
}
