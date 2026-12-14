/**
 * Curated technical skill vocabulary used for job requirements and resume
 * keyword coverage. Each entry is a display name and the patterns that count
 * as a mention. Patterns are matched on word boundaries, case-insensitively
 * unless `caseSensitive` is set (for short names like "C" or "Go").
 */
interface SkillDefinition {
  name: string
  aliases?: string[]
  caseSensitive?: boolean
  /** False when the display name alone is too ambiguous to match (e.g. "Go"). */
  matchName?: boolean
}

const SKILLS: SkillDefinition[] = [
  // Languages
  { name: 'Python' }, { name: 'Java' }, { name: 'JavaScript', aliases: ['JS', 'ECMAScript'] },
  { name: 'TypeScript', aliases: ['TS'] }, { name: 'C++', aliases: ['CPP'] }, { name: 'C#', aliases: ['C Sharp', '.NET'] },
  { name: 'C', caseSensitive: true }, { name: 'Go', aliases: ['Golang', 'Go programming', 'Go language'], matchName: false }, { name: 'Rust' },
  { name: 'Ruby' }, { name: 'PHP' }, { name: 'Swift', caseSensitive: true }, { name: 'Kotlin' }, { name: 'Scala' },
  { name: 'R', caseSensitive: true }, { name: 'MATLAB' }, { name: 'Julia' }, { name: 'Perl' }, { name: 'Haskell' },
  { name: 'Elixir' }, { name: 'Dart' }, { name: 'Objective-C' }, { name: 'Bash', aliases: ['Shell scripting'] },
  { name: 'SQL' }, { name: 'HTML', aliases: ['HTML5'] }, { name: 'CSS', aliases: ['CSS3'] }, { name: 'Verilog' },
  { name: 'VHDL' }, { name: 'Assembly', aliases: ['x86 assembly', 'ARM assembly'], caseSensitive: true }, { name: 'Solidity' }, { name: 'SAS' }, { name: 'Stata' },
  // Frontend
  { name: 'React', aliases: ['React.js', 'ReactJS'] }, { name: 'React Native' }, { name: 'Angular' },
  { name: 'Vue', aliases: ['Vue.js', 'VueJS'] }, { name: 'Svelte' }, { name: 'Next.js', aliases: ['NextJS'] },
  { name: 'Redux' }, { name: 'Tailwind CSS', aliases: ['Tailwind'] }, { name: 'Flutter' }, { name: 'SwiftUI' },
  { name: 'jQuery' }, { name: 'Webpack' }, { name: 'Vite' },
  // Backend
  { name: 'Node.js', aliases: ['NodeJS'] }, { name: 'Express.js', aliases: ['ExpressJS'] },
  { name: 'Django' }, { name: 'Flask' }, { name: 'FastAPI' }, { name: 'Spring Boot', aliases: ['Spring Framework'] },
  { name: 'Ruby on Rails', aliases: ['Rails'] }, { name: 'ASP.NET' }, { name: 'GraphQL' }, { name: 'REST APIs', aliases: ['REST', 'RESTful'], caseSensitive: true },
  { name: 'gRPC' }, { name: 'Microservices' }, { name: 'Kafka', aliases: ['Apache Kafka'] }, { name: 'RabbitMQ' },
  // Data stores
  { name: 'PostgreSQL', aliases: ['Postgres'] }, { name: 'MySQL' }, { name: 'MongoDB' }, { name: 'Redis' },
  { name: 'SQLite' }, { name: 'DynamoDB' }, { name: 'Cassandra' }, { name: 'Elasticsearch' }, { name: 'Snowflake' },
  { name: 'BigQuery' }, { name: 'Redshift' }, { name: 'Oracle' }, { name: 'NoSQL' },
  // Cloud & infra
  { name: 'AWS', aliases: ['Amazon Web Services'] }, { name: 'Google Cloud', aliases: ['GCP', 'Google Cloud Platform'] },
  { name: 'Azure', aliases: ['Microsoft Azure'] }, { name: 'Docker' }, { name: 'Kubernetes', aliases: ['K8s'] },
  { name: 'Terraform' }, { name: 'Ansible' }, { name: 'Linux', aliases: ['Unix'] }, { name: 'CI/CD' },
  { name: 'Jenkins' }, { name: 'GitHub Actions' }, { name: 'Git' }, { name: 'Serverless' }, { name: 'Lambda', aliases: ['AWS Lambda'] },
  // Data & ML
  { name: 'Machine Learning', aliases: ['ML'] }, { name: 'Deep Learning' }, { name: 'NLP', aliases: ['Natural Language Processing'] },
  { name: 'Computer Vision' }, { name: 'LLMs', aliases: ['LLM', 'Large Language Models'] }, { name: 'PyTorch' },
  { name: 'TensorFlow' }, { name: 'Keras' }, { name: 'scikit-learn', aliases: ['sklearn'] }, { name: 'Pandas' },
  { name: 'NumPy' }, { name: 'Spark', aliases: ['Apache Spark', 'PySpark'], caseSensitive: true }, { name: 'Hadoop' }, { name: 'Airflow' },
  { name: 'dbt' }, { name: 'Tableau' }, { name: 'Power BI' }, { name: 'Looker' }, { name: 'Excel', aliases: ['Microsoft Excel'], caseSensitive: true },
  { name: 'Statistics', aliases: ['Statistical analysis'] }, { name: 'A/B Testing', aliases: ['AB testing'] },
  { name: 'Data Visualization' }, { name: 'ETL' }, { name: 'Jupyter' },
  // Practices & other
  { name: 'Data Structures' }, { name: 'Algorithms' }, { name: 'Object-Oriented Programming', aliases: ['OOP', 'object oriented'] },
  { name: 'Distributed Systems' }, { name: 'System Design' }, { name: 'Agile', aliases: ['Scrum'] }, { name: 'Unit Testing' },
  { name: 'Cybersecurity', aliases: ['Information Security', 'Security engineering'] }, { name: 'Computer Networking', aliases: ['TCP/IP', 'network protocols'] },
  { name: 'Embedded Systems' }, { name: 'Figma' }, { name: 'UX Design', aliases: ['User Experience'] }, { name: 'iOS' },
  { name: 'Android' }, { name: 'Unity', caseSensitive: true }, { name: 'Unreal Engine' }, { name: 'CAD', aliases: ['SolidWorks', 'AutoCAD'] },
  { name: 'Salesforce' }, { name: 'SAP' }, { name: 'Jira' }, { name: 'Product Management' }, { name: 'Financial Modeling' },
]

interface CompiledSkill {
  name: string
  pattern: RegExp
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const COMPILED: CompiledSkill[] = SKILLS.map(({ name, aliases = [], caseSensitive, matchName = true }) => {
  const terms = [...(matchName ? [name] : []), ...aliases].map(escape).join('|')
  // Custom boundaries: names like "C++", "C#", and ".NET" end in non-word characters.
  // Single letters must not match "C-suite", "C++", or "R&D".
  const tail = name.length === 1 ? "(?![\\w+#&'-])" : '(?![\\w+#])'
  return { name, pattern: new RegExp(`(?<![\\w.+#-])(?:${terms})${tail}`, caseSensitive ? '' : 'i') }
})

/** Skill names mentioned in `text`, in dictionary order. */
export function findSkills(text: string): string[] {
  return COMPILED.filter(({ pattern }) => pattern.test(text)).map(({ name }) => name)
}

export const SKILL_NAMES = SKILLS.map((skill) => skill.name)

export interface SkillMatch {
  name: string
  /** Where the mention starts in the text. */
  index: number
  /** The text that matched (e.g. "JS" for JavaScript). */
  match: string
}

/** Every dictionary skill mention in `text`, in reading order, with the same rules as `findSkills`. */
export function findSkillMatches(text: string): SkillMatch[] {
  const matches: SkillMatch[] = []
  for (const { name, pattern } of COMPILED) {
    const global = new RegExp(pattern.source, `${pattern.flags}g`)
    for (const found of text.matchAll(global)) matches.push({ name, index: found.index, match: found[0] })
  }
  return matches.sort((a, b) => a.index - b.index)
}
