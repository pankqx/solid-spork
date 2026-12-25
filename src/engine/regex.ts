// JavaScript's regular expressions try every way to split a text. With a repeat inside a repeat, such as (a+)+,
// that can take longer than the age of the universe and would freeze the page. Real servers have a time limit;
// here such patterns are refused.
/** True for a group that contains an open-ended repeat and is itself repeated. */
export function tooSlow(src: string): boolean {
  const open: boolean[] = [], s = src.replace(/\\./g, 'x').replace(/\[[^\]]*\]/g, 'x')
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!
    if (c === '(') open.push(false)
    else if (c === ')') { const inner = open.pop() ?? false, after = /^(?:[+*]|\{\d+,\d*\})/.test(s.slice(i + 1)); if (inner && after) return true; if ((inner || after) && open.length) open[open.length - 1] = true }
    else if ((c === '+' || c === '*' || /^\{\d+,\d*\}/.test(s.slice(i))) && open.length) open[open.length - 1] = true
  }
  return false
}
