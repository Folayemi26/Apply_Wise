import type { SkillCollection } from '../types'
import { accounting } from './accounting'
import { consulting } from './consulting'
import { finance } from './finance'
import { general } from './general'
import { healthcare } from './healthcare'
import { marketing } from './marketing'
import { supplyChain } from './supply-chain'
import { technology } from './technology'

/**
 * Every collection, always active together: no one has to pick an industry, and one profile works for
 * postings in any field. Order sets the order skills are listed in.
 */
export const COLLECTIONS: SkillCollection[] = [technology, general, finance, accounting, marketing, consulting, healthcare, supplyChain]
