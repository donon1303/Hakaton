import { legacyProfileFields, projectStages, type ProjectDraft } from './onboarding';
import type { StoredProfile } from './migrateLocalProfiles';
export const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

const string = (v: unknown): v is string => typeof v === 'string';
const list = (v: unknown, check: (entry: unknown) => boolean) => Array.isArray(v) && v.every(check);
const fields = (v: unknown, names: string[]) => object(v) && names.every(k => string(v[k]));
const values = (v: unknown, check: (entry: unknown) => boolean) => object(v) && Object.values(v).every(check);
const step = (v: unknown) => Number.isInteger(v) && Number(v) >= 1 && Number(v) <= 5;

function validSettings(v: unknown) {
  if (!object(v) || !object(v.permissions)) return false;
  const permissions = v.permissions;
  return ['advisor','managed','autonomous'].includes(String(v.autonomy)) &&
    ['minimal','balanced','maximal'].includes(String(v.initiative)) &&
    ['analyze','propose','edit'].every(key => typeof permissions[key] === 'boolean');
}

export function validDraft(v: unknown): v is ProjectDraft {
  if (!object(v) || !fields(v, ['id','ownerId','input']) || typeof v.stepComplete !== 'boolean' ||
      !fields(v.details, ['name','goal','stage','constraints','deadline']) ||
      !object(v.details) || !['', ...projectStages].includes(v.details.stage as string) ||
      !values(v.suggestions, string) || !list(v.messages, m => fields(m, ['id','description','reply'])) ||
      !list(v.materials, m => object(m) && string(m.id) && (m.kind === 'link' ? string(m.url) :
        m.kind === 'file' && fields(m, ['name','format']) && typeof m.size === 'number'))) return false;
  const s = v.setup;
  if (s === undefined) return true;
  return object(s) && step(s.step) && step(s.reached) && values(s.results, r => r === 'done' || r === 'skipped') &&
    list(s.memberIds, string) && values(s.roles, roles => list(roles, r => fields(r, ['id','title','responsibility']))) &&
    values(s.intake, i => fields(i, ['preference','availability']) && object(i) && legacyProfileFields.every(k => i[k] === undefined || string(i[k]))) &&
    validSettings(s.settings) &&
    ['mentor','independent','guided'].includes(String(s.mentorMode)) && (s.planText === undefined || string(s.planText));
}

export function validProfile(v: unknown): v is StoredProfile {
  if (!object(v) || !fields(v, ['id','name','profileLabel'])) return false;
  const avatar = v.avatar;
  if (avatar !== undefined && (!object(avatar) || !string(avatar.image) || !object(avatar.crop) ||
      ![avatar.crop.zoom, avatar.crop.x, avatar.crop.y].every(Number.isFinite))) return false;
  const p = v.personal;
  if (p === undefined) return true;
  return object(p) && ['about','experience','interests','specialization','learningGoals'].every(k => p[k] === undefined || string(p[k])) &&
    (p.skills === undefined || string(p.skills) || list(p.skills, s => object(s) && fields(s, ['id','name']) && (s.level === null || step(s.level))));
}
