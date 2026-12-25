import type { Lesson } from './types'
const files = import.meta.glob<{ default: Lesson }>(['/content/course/**/[0-9]*.md', '/content/projects/*.md'])
/** Fetch one lesson. Each is its own small file, loaded when you open it. */
export const load = async (path: string): Promise<Lesson> => (await files['/content/' + path]!()).default
