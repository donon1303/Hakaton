import { emptyPersonalDetails, legacyProfileFields, type LocalProfile, type PersonalDetails, type ProfileSkill, type ProjectDraft } from './onboarding';

export type StoredProfile = Omit<LocalProfile, 'personal'> & {
  personal?: Partial<Omit<PersonalDetails, 'skills'>> & { skills?: string | ProfileSkill[] };
};

function migrateSkills(text: string): ProfileSkill[] {
  const names = new Map<string, string>();
  for (const part of text.split(/[,;\n]+/)) {
    const name = part.trim();
    const key = name.toLocaleLowerCase('ru');
    if (name && !names.has(key)) names.set(key, name);
  }
  return [...names.values()].map((name, index) => ({ id: 'legacy-skill-' + index, name, level: null }));
}

export function normalizeProfile(profile: StoredProfile): LocalProfile {
  const { personal, ...user } = profile;
  if (!personal) return user;
  return { ...user, personal: { ...emptyPersonalDetails, ...personal,
    skills: typeof personal.skills === 'string' ? migrateSkills(personal.skills) : personal.skills ?? [] } };
}

export function migrateLocalProfiles(stored: StoredProfile[], drafts: ProjectDraft[]) {
  const profiles = stored.map(normalizeProfile);
  const migrated = new Map<string, LocalProfile>();
  const previousValues = new Map<string, Partial<Record<typeof legacyProfileFields[number], string>>>();
  for (const profile of profiles) {
    // Existing personal profiles take precedence. Keep any old entries for reference.
    if (profile.personal) continue;
    const entries = drafts.flatMap(draft => draft.setup?.intake[profile.id] ?? []);
    const valuesToMove: Partial<Record<typeof legacyProfileFields[number], string>> = {};
    for (const field of legacyProfileFields) {
      const values = new Set(entries.map(entry => entry[field]?.trim()).filter(Boolean));
      if (values.size === 1) valuesToMove[field] = [...values][0];
    }
    if (Object.keys(valuesToMove).length) {
      migrated.set(profile.id, normalizeProfile({ ...profile, personal: valuesToMove }));
      previousValues.set(profile.id, valuesToMove);
    }
  }
  if (!migrated.size) return { profiles, drafts };
  return {
    profiles: profiles.map(profile => migrated.get(profile.id) ?? profile),
    drafts: drafts.map(draft => {
      if (!draft.setup) return draft;
      const intake = Object.fromEntries(Object.entries(draft.setup.intake).map(([id, legacy]) => {
        const personal = previousValues.get(id);
        if (!personal) return [id, legacy];
        const entry = { ...legacy };
        for (const field of legacyProfileFields) {
          if (personal[field] !== undefined && entry[field]?.trim() === personal[field]) delete entry[field];
        }
        return [id, entry];
      }));
      return { ...draft, setup: { ...draft.setup, intake } };
    })
  };
}
