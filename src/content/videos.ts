// Video lessons on YouTube. The links live in video-lectures/youtube-links.json, one entry per video folder.
// Fill in "long" and "short" there and the matching step shows a link to the video. An empty link stays hidden.
// Baori makes no outside requests (see the content security policy), so the video opens on YouTube
// in a new tab instead of playing inside the page.
import links from '../../video-lectures/youtube-links.json'

export interface Video { title: string; long: string | null; short: string | null }

// Takes any usual YouTube address (watch, youtu.be, shorts, embed, live) and returns the 11-character video id.
export function youtubeId(url?: string): string | null {
  if (!url) return null
  const m = String(url).trim().match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})/)
  return m ? m[1]! : null
}

type Entry = { title: string; lesson: string; long?: string; short?: string }
const BY_STEP = new Map<string, Video>()
for (const [folder, v] of Object.entries(links as unknown as Record<string, Entry | string>)) {
  if (folder.startsWith('_') || typeof v === 'string' || !v.lesson) continue
  const long = youtubeId(v.long), short = youtubeId(v.short)
  if (long || short) BY_STEP.set(v.lesson, { title: v.title, long, short })
}

export const videoFor = (step: string) => BY_STEP.get(step) ?? null
