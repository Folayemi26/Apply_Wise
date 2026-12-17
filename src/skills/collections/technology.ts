import type { SkillCollection } from '../types'

/** Software, data, and IT skills. */
export const technology: SkillCollection = {
  domain: 'technology',
  skills: [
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
  ],
}
