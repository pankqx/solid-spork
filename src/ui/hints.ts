/** Plain words for the errors beginners meet most. */
export function hintFor(code: number, msg: string, sql: string): string | null {
  switch (code) {
    case 1064: { if (/near ''/.test(msg)) return 'The statement stops too early. Something is missing at the end, such as a table name, a value or a closing bracket.'; if (/,\s*(from|where|\))/i.test(sql)) return 'There may be an extra comma just before that word.'; return 'Look just before the text in quotes. That is where MySQL got lost.' }
    case 1054: return /where clause/.test(msg) ? 'WHERE runs before SELECT, so it cannot see an alias. Otherwise, check the spelling of the column.' : 'Check the spelling, and that the column belongs to a table in this query. Text needs quotes around it.'
    case 1146: return 'Check the spelling of the table name. SHOW TABLES lists what exists.'
    case 1052: return 'Two tables have a column with this name. Put the table name or alias in front of it.'
    case 1055: case 1140: return 'Each group gives one row, so MySQL needs to know which value to show. Add the column to GROUP BY, or wrap it in MIN, MAX or another aggregate.'
    case 1111: return 'Aggregates are worked out after WHERE. Filter groups with HAVING instead.'
    case 1062: return 'A primary key or unique column already holds that value.'
    case 1048: case 1364: return 'This column is NOT NULL, so every row needs a value for it.'
    case 1452: return 'The parent row does not exist. Insert the parent first, or fix the id.'
    case 1451: case 3730: return 'Other rows still point to this one. Remove or change them first.'
    case 1242: return 'After = only one value is allowed. Use IN, or make the subquery return a single row.'
    case 1213: return 'The two transactions were waiting for each other, so MySQL cancelled this one. The whole transaction was rolled back: run it again from the start.'
    case 1205: return 'Only this statement was cancelled. The transaction is still open.'
    case 1248: return 'Write a name after the closing bracket, such as (SELECT ...) AS t.'
    case 1136: return 'The number of values and the number of columns must be the same.'
    case 3819: return 'A CHECK rule on the table refused this value.'
  }
  return null
}
