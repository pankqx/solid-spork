export type Db = 'mysql' | 'mongo' | 'none'
export interface Task { k: 'task'; id: string; goal: string; goalText: string; starter: string; answer: string; hints: string[]; must?: string[]; ban?: string[]; also?: string; why?: string }
export type Block =
  | { k: 'md'; html: string }
  | { k: 'run'; lang: 'sql' | 'js'; code: string; error?: boolean }
  | { k: 'code'; lang: string; code: string }
  | { k: 'predict'; q: string; code: string; opts: { text: string; right: boolean; raw: string; verify?: 'rows' | 'value' }[]; why: string }
  | { k: 'quiz'; q: string; opts: { text: string; right: boolean }[]; why: string }
  | Task
  | { k: 'recall'; q: string; a: string }
  | { k: 'sessions'; steps: { who: 'A' | 'B'; sql: string }[]; level?: string }
  | { k: 'note' | 'trap' | 'real'; html: string }
  | { k: 'sim'; name: string; opt: Record<string, string>; html: string }
  | { k: 'figure'; name: string; html: string }
export interface Lesson { title: string; db: Db; world: string; setup: string; minutes: number; blurb: string; blocks: Block[] }
export interface StepMeta { slug: string; path: string; title: string; db: Db; minutes: number; blurb: string; tasks: number; cards: string[] }
export interface Level { n: number; slug: string; title: string; about: string; db: Db; steps: StepMeta[] }
export interface Card { q: string; a: string; from?: string; title?: string; topic?: string }
export interface Problem extends Task { title: string; level: 'easy' | 'medium' | 'hard'; world: string; db: Db; topic: string }
export interface ProjectMeta { slug: string; path: string; title: string; db: Db; world: string; minutes: number; blurb: string; tasks: number }
