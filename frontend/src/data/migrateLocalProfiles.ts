import { emptyPersonalDetails, legacyProfileFields, type LocalProfile, type ProjectDraft } from './onboarding';

export function migrateLocalProfiles(profiles: LocalProfile[], drafts: ProjectDraft[]) {
  const migrated = new Map<string, LocalProfile>();
  for (const profile of profiles) {
    // Existing personal profiles take precedence. Keep any old entries for reference.
    if (profile.personal) continue;
    const entries = drafts.flatMap(draft => draft.setup?.intake[profile.id] ?? []);
    const personal = { ...emptyPersonalDetails };
    for (const field of legacyProfileFields) {
      const values = new Set(entries.map(entry => entry[field]?.trim()).filter(Boolean));
      if (values.size === 1) personal[field] = [...values][0] ?? '';
    }
    if (legacyProfileFields.some(field => personal[field])) {
      migrated.set(profile.id, { ...profile, personal });
    }
  }
  if (!migrated.size) return { profiles, drafts };
  return {
    profiles: profiles.map(profile => migrated.get(profile.id) ?? profile),
    drafts: drafts.map(draft => {
      if (!draft.setup) return draft;
      const intake = Object.fromEntries(Object.entries(draft.setup.intake).map(([id, legacy]) => {
        const personal = migrated.get(id)?.personal;
        if (!personal) return [id, legacy];
        const entry = { ...legacy };
        for (const field of legacyProfileFields) {
          if (entry[field]?.trim() === personal[field]) delete entry[field];
        }
        return [id, entry];
      }));
      return { ...draft, setup: { ...draft.setup, intake } };
    })
  };
}
