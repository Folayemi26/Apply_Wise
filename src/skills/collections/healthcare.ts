import type { SkillCollection } from '../types'

/** Clinical and healthcare administration skills. A starter set. */
export const healthcare: SkillCollection = {
  domain: 'healthcare',
  skills: [
    { name: 'HIPAA', caseSensitive: true },
    {
      name: 'EHR',
      aliases: ['EMR', 'Electronic Health Records', 'Electronic Medical Records', 'Epic EHR', 'Epic Systems', 'Cerner'],
    },
    { name: 'BLS', aliases: ['CPR'], phrases: ['Basic Life Support'], caseSensitive: true },
    { name: 'ACLS', phrases: ['Advanced Cardiac Life Support'], caseSensitive: true },
    { name: 'Patient Care' },
    { name: 'Medical Terminology' },
    { name: 'Vital Signs' },
    { name: 'Phlebotomy' },
    { name: 'Clinical Research' },
    { name: 'ICD-10', aliases: ['ICD10', 'ICD-10-CM'] },
    { name: 'Medical Billing', aliases: ['medical coding'] },
  ],
}
