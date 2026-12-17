import type { SkillCollection } from '../types'

/** Marketing and communications skills. A starter set. */
export const marketing: SkillCollection = {
  domain: 'marketing',
  skills: [
    { name: 'SEO', phrases: ['Search Engine Optimization'], caseSensitive: true },
    { name: 'SEM', phrases: ['Search Engine Marketing'], caseSensitive: true },
    { name: 'Google Analytics' },
    { name: 'Google Ads', aliases: ['Google AdWords', 'AdWords'] },
    { name: 'HubSpot' },
    { name: 'Marketo' },
    { name: 'Social Media Marketing' },
    { name: 'Content Marketing' },
    { name: 'Email Marketing' },
    { name: 'Copywriting' },
    { name: 'Brand Management' },
  ],
}
