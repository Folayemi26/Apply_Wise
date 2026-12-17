import type { SkillCollection } from '../types'

/** Transferable professional skills that appear across industries. */
export const general: SkillCollection = {
  domain: 'general',
  skills: [
    { name: 'Written Communication', aliases: ['writing skills', 'business writing'] },
    { name: 'Verbal Communication', aliases: ['oral communication'] },
    { name: 'Public Speaking', aliases: ['presentation skills'] },
    { name: 'Project Management' },
    { name: 'Stakeholder Management' },
    { name: 'Team Leadership', aliases: ['people management'] },
    { name: 'Customer Service', aliases: ['client service'] },
    { name: 'Negotiation' },
    { name: 'Time Management' },
    { name: 'Microsoft Office', aliases: ['MS Office', 'Microsoft 365', 'Office 365'] },
    { name: 'PowerPoint', aliases: ['Microsoft PowerPoint'] },
    { name: 'Google Workspace', aliases: ['G Suite'] },
  ],
}
