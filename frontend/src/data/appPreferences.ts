export const interfaceScales = [80, 90, 100, 110, 125] as const;
export type InterfaceScale = typeof interfaceScales[number];
export type MotionMode = 'system' | 'on' | 'minimal';
export type NotificationCategory = 'tasks' | 'decisions' | 'reviews' | 'recommendations';

export interface AppPreferences {
  reopenProject: boolean;
  scale: InterfaceScale;
  motion: MotionMode;
  systemNotifications: boolean;
  sounds: boolean;
  categories: Record<NotificationCategory, boolean>;
}

export const defaultPreferences: AppPreferences = {
  reopenProject: true, scale: 100, motion: 'system', systemNotifications: false, sounds: false,
  categories: { tasks: true, decisions: true, reviews: true, recommendations: true }
};

export function normalizeAppPreferences(saved?: Partial<AppPreferences>): AppPreferences {
  const flag = (value: unknown, fallback: boolean) => typeof value === 'boolean' ? value : fallback;
  return {
    reopenProject: flag(saved?.reopenProject, defaultPreferences.reopenProject),
    scale: saved?.scale && interfaceScales.includes(saved.scale) ? saved.scale : 100,
    motion: saved?.motion === 'on' || saved?.motion === 'minimal' ? saved.motion : 'system',
    systemNotifications: flag(saved?.systemNotifications, false),
    sounds: flag(saved?.sounds, false),
    categories: {
      tasks: flag(saved?.categories?.tasks, true),
      decisions: flag(saved?.categories?.decisions, true),
      reviews: flag(saved?.categories?.reviews, true),
      recommendations: flag(saved?.categories?.recommendations, true)
    }
  };
}

export const motionQuery = '(prefers-reduced-motion: reduce)';
export const motionChangedEvent = 'teamlead:motion-change';

export function applyAppearance(preferences: AppPreferences, systemReduced: boolean) {
  const root = document.documentElement;
  const minimal = preferences.motion === 'minimal' || preferences.motion === 'system' && systemReduced;
  if (root.dataset.motion !== (minimal ? 'minimal' : 'full')) {
    root.dataset.motion = minimal ? 'minimal' : 'full';
    document.dispatchEvent(new Event(motionChangedEvent));
  }
  const scale = preferences.scale / 100;
  if (window.teamLeadDesktop) window.teamLeadDesktop.setScale(scale);
  else {
    root.dataset.scale = String(preferences.scale);
    window.dispatchEvent(new Event('resize'));
  }
}
