import type { SkillCollection } from '../types'

/** Corporate finance, investment, and banking skills. A starter set, not an exhaustive list. */
export const finance: SkillCollection = {
  domain: 'finance',
  skills: [
    { name: 'Financial Analysis' },
    { name: 'Financial Statement Analysis' },
    { name: 'Valuation' },
    { name: 'DCF', phrases: ['Discounted Cash Flow'], caseSensitive: true },
    { name: 'LBO', phrases: ['Leveraged Buyout'], caseSensitive: true },
    { name: 'Financial Forecasting' },
    { name: 'Bloomberg Terminal', aliases: ['Bloomberg'] },
    { name: 'Capital IQ', aliases: ['CapIQ', 'S&P Capital IQ'] },
    { name: 'FactSet' },
    { name: 'Portfolio Management' },
    { name: 'Risk Management' },
  ],
}
