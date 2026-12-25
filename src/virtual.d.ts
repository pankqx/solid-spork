declare module 'virtual:course' { const c: import('./content/types').Level[]; export default c }
declare module 'virtual:cards' { const c: Record<string, import('./content/types').Card>; export default c }
declare module 'virtual:problems' { const p: import('./content/types').Problem[]; export default p }
declare module 'virtual:projects' { const p: import('./content/types').ProjectMeta[]; export default p }
declare module '*.md' { const l: import('./content/types').Lesson; export default l }
