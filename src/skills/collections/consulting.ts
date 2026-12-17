import type { SkillCollection } from '../types'

/** Management consulting and business analysis skills. A starter set. */
export const consulting: SkillCollection = {
  domain: 'consulting',
  skills: [
    { name: 'Market Research' },
    { name: 'Competitive Analysis', aliases: ['competitive landscape analysis'] },
    { name: 'Business Analysis' },
    { name: 'Business Strategy', aliases: ['corporate strategy'] },
    { name: 'Process Improvement', aliases: ['process optimization'] },
    { name: 'Change Management' },
    { name: 'Due Diligence' },
    { name: 'Client Relationship Management', aliases: ['client management'] },
    { name: 'Workshop Facilitation', aliases: ['facilitation'] },
  ],
}
