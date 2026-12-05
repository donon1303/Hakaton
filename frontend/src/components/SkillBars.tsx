import { skillLevels, type ProfileSkill } from '../data/onboarding';

export function SkillBars({ level }: { level: ProfileSkill['level'] }) {
  return <span className="profile-skill-bars" aria-hidden="true">
    {skillLevels.map((label, index) => <i key={label} data-filled={index < (level ?? 0)} />)}
  </span>;
}
