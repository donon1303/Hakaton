import { useEffect, useRef } from 'react';
import type { AppPreferences } from './appPreferences';
import type { NotificationEvent } from './notifications';

async function playChime() {
  if (typeof AudioContext === 'undefined') return;
  const audio = new AudioContext();
  if (audio.state !== 'running' && !navigator.userActivation?.hasBeenActive) {
    await audio.close();
    return;
  }
  try {
    await audio.resume();
    const tone = audio.createOscillator();
    const fade = audio.createGain();
    const now = audio.currentTime;
    tone.frequency.setValueAtTime(660, now);
    tone.frequency.setValueAtTime(880, now + .075);
    fade.gain.setValueAtTime(.0001, now);
    fade.gain.exponentialRampToValueAtTime(.055, now + .02);
    fade.gain.exponentialRampToValueAtTime(.0001, now + .2);
    tone.connect(fade).connect(audio.destination);
    tone.onended = () => { void audio.close().catch(() => {}); };
    tone.start(now);
    tone.stop(now + .21);
  } catch {
    await audio.close().catch(() => {});
  }
}

export function useNotificationDelivery(events: NotificationEvent[], preferences: AppPreferences) {
  // Seed from the current project snapshot so navigation, a restart and a demo reset stay quiet.
  const seen = useRef(new Set(events.map(event => event.id)));
  useEffect(() => {
    const fresh = events.filter(event => !seen.current.has(event.id));
    for (const event of fresh) seen.current.add(event.id);
    const eligible = fresh.filter(event => preferences.categories[event.category]);
    if (preferences.systemNotifications) {
      for (const event of eligible) window.teamLeadDesktop?.showNotification(event.title, event.summary);
    }
    if (preferences.sounds && eligible.length) void playChime().catch(() => {});
  }, [events, preferences]);
}
