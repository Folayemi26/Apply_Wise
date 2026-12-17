import type { SkillCollection } from '../types'

/**
 * Accounting and audit skills. A starter set. There is deliberately no bare "Accounting" entry, so a
 * degree requirement ("a degree in Accounting") isn't read as a skill.
 */
export const accounting: SkillCollection = {
  domain: 'accounting',
  skills: [
    { name: 'GAAP', aliases: ['US GAAP', 'U.S. GAAP'], caseSensitive: true },
    { name: 'IFRS', caseSensitive: true },
    { name: 'Account Reconciliation', aliases: ['account reconciliations', 'reconciliations'] },
    { name: 'Accounts Payable' },
    { name: 'Accounts Receivable' },
    { name: 'General Ledger' },
    { name: 'Month-End Close', aliases: ['month end close'] },
    { name: 'Auditing', aliases: ['audit procedures'] },
    { name: 'Tax Preparation' },
    { name: 'QuickBooks' },
    { name: 'CPA', phrases: ['Certified Public Accountant'], caseSensitive: true },
  ],
}
