import type { SkillCollection } from '../types'

/** Supply chain, operations, and logistics skills. A starter set. */
export const supplyChain: SkillCollection = {
  domain: 'supply_chain',
  skills: [
    { name: 'Procurement', aliases: ['strategic sourcing'] },
    { name: 'Inventory Management', aliases: ['inventory control'] },
    { name: 'Demand Planning', aliases: ['demand forecasting'] },
    { name: 'Logistics' },
    { name: 'Vendor Management', aliases: ['supplier management'] },
    { name: 'ERP', phrases: ['Enterprise Resource Planning'], caseSensitive: true },
    { name: 'Warehouse Management', aliases: ['WMS'] },
    { name: 'Lean Manufacturing', aliases: ['Lean principles'] },
    { name: 'Six Sigma', aliases: ['Lean Six Sigma'] },
  ],
}
