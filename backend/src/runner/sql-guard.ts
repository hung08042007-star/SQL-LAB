export interface SqlGuardResult {
  ok: boolean;
  code?: 'EMPTY_SQL' | 'MULTI_BATCH_NOT_ALLOWED' | 'SINGLE_SELECT_REQUIRED' | 'SELECT_INTO_NOT_ALLOWED';
  message?: string;
}

type TokenKind = 'word' | 'quoted_ident' | 'string' | 'semicolon' | 'lparen' | 'rparen' | 'comma' | 'other';

interface Token {
  kind: TokenKind;
  raw: string;
  upper: string;
  line: number;
}

const DISALLOWED_TOP_LEVEL_KEYWORDS = new Set([
  'SET',
  'DECLARE',
  'EXEC',
  'EXECUTE',
  'WAITFOR',
  'USE',
  'INSERT',
  'UPDATE',
  'DELETE',
  'MERGE',
  'CREATE',
  'ALTER',
  'DROP',
  'TRUNCATE',
  'GRANT',
  'DENY',
  'REVOKE',
  'PRINT',
  'RAISERROR',
  'THROW',
  'BEGIN',
  'IF',
  'WHILE',
  'RETURN',
  'SHUTDOWN',
  'OPENROWSET',
  'OPENDATASOURCE',
  'DBCC',
  'BACKUP',
  'RESTORE',
  'KILL',
  'RECONFIGURE',
  'BULK',
  'COMMIT',
  'ROLLBACK',
  'SAVE',
  'CHECKPOINT',
  'GOTO',
]);

const SET_OPERATOR_KEYWORDS = new Set(['UNION', 'INTERSECT', 'EXCEPT']);

/**
 * Tokenizes T-SQL while properly stripping nested block comments, line comments,
 * string literals ('...' / N'...'), and bracketed/double-quoted identifiers.
 * Also tracks line-by-line tokens to detect standalone GO batch separators.
 */
function tokenizeTSql(sqlText: string): { tokens: Token[]; hasGoBatch: boolean } {
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  const n = sqlText.length;

  while (i < n) {
    const ch = sqlText[i];

    // Whitespace
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      if (ch === '\n') line += 1;
      i += 1;
      continue;
    }

    // Single-line comment -- ...
    if (ch === '-' && i + 1 < n && sqlText[i + 1] === '-') {
      i += 2;
      while (i < n && sqlText[i] !== '\n') i += 1;
      continue;
    }

    // Nested block comment /* /* ... */ */
    if (ch === '/' && i + 1 < n && sqlText[i + 1] === '*') {
      let depth = 1;
      i += 2;
      while (i < n && depth > 0) {
        if (sqlText[i] === '\n') {
          line += 1;
          i += 1;
        } else if (sqlText[i] === '/' && i + 1 < n && sqlText[i + 1] === '*') {
          depth += 1;
          i += 2;
        } else if (sqlText[i] === '*' && i + 1 < n && sqlText[i + 1] === '/') {
          depth -= 1;
          i += 2;
        } else {
          i += 1;
        }
      }
      continue;
    }

    // String literal '...' or N'...'
    if (ch === "'" || ((ch === 'N' || ch === 'n') && i + 1 < n && sqlText[i + 1] === "'")) {
      const startLine = line;
      let start = i;
      if (ch === 'N' || ch === 'n') i += 1;
      i += 1; // skip opening '
      while (i < n) {
        if (sqlText[i] === '\n') line += 1;
        if (sqlText[i] === "'") {
          if (i + 1 < n && sqlText[i + 1] === "'") {
            i += 2; // escaped ''
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      const raw = sqlText.slice(start, i);
      tokens.push({ kind: 'string', raw, upper: raw, line: startLine });
      continue;
    }

    // Bracketed identifier [...]
    if (ch === '[') {
      const startLine = line;
      const start = i;
      i += 1;
      while (i < n) {
        if (sqlText[i] === '\n') line += 1;
        if (sqlText[i] === ']') {
          if (i + 1 < n && sqlText[i + 1] === ']') {
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      const raw = sqlText.slice(start, i);
      tokens.push({ kind: 'quoted_ident', raw, upper: raw.toUpperCase(), line: startLine });
      continue;
    }

    // Double-quoted identifier "..."
    if (ch === '"') {
      const startLine = line;
      const start = i;
      i += 1;
      while (i < n) {
        if (sqlText[i] === '\n') line += 1;
        if (sqlText[i] === '"') {
          if (i + 1 < n && sqlText[i + 1] === '"') {
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      const raw = sqlText.slice(start, i);
      tokens.push({ kind: 'quoted_ident', raw, upper: raw.toUpperCase(), line: startLine });
      continue;
    }

    if (ch === ';') {
      tokens.push({ kind: 'semicolon', raw: ';', upper: ';', line });
      i += 1;
      continue;
    }
    if (ch === '(') {
      tokens.push({ kind: 'lparen', raw: '(', upper: '(', line });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ kind: 'rparen', raw: ')', upper: ')', line });
      i += 1;
      continue;
    }
    if (ch === ',') {
      tokens.push({ kind: 'comma', raw: ',', upper: ',', line });
      i += 1;
      continue;
    }

    // Word / identifier / keyword
    if (/[A-Za-z_@#$]/.test(ch)) {
      const start = i;
      while (i < n && /[A-Za-z0-9_@#$]/.test(sqlText[i])) i += 1;
      const raw = sqlText.slice(start, i);
      tokens.push({ kind: 'word', raw, upper: raw.toUpperCase(), line });
      continue;
    }

    // Numbers or punctuation
    const start = i;
    i += 1;
    tokens.push({ kind: 'other', raw: sqlText.slice(start, i), upper: sqlText.slice(start, i), line });
  }

  // Detect standalone GO batch line (optionally followed by integer repeat count or semicolon)
  const byLine = new Map<number, Token[]>();
  for (const t of tokens) {
    const arr = byLine.get(t.line);
    if (arr) arr.push(t);
    else byLine.set(t.line, [t]);
  }
  let hasGoBatch = false;
  for (const lineTokens of byLine.values()) {
    if (lineTokens.length > 0 && lineTokens[0].kind === 'word' && lineTokens[0].upper === 'GO') {
      if (
        lineTokens.length === 1 ||
        (lineTokens.length === 2 &&
          (lineTokens[1].kind === 'semicolon' || /^\d+$/.test(lineTokens[1].raw)))
      ) {
        hasGoBatch = true;
        break;
      }
    }
  }

  return { tokens, hasGoBatch };
}

/**
 * Token-level single-SELECT UX/contract guard (per IMPLEMENTATION_PLAN.md §5.1.2).
 * NOTE: This guard is UX & contract enforcement ONLY; SQL Server least-privilege
 * read-only logins (it004_ro_std, it004_ro_edge) are the real security boundary.
 */
export function validateSingleSelectSql(sqlText: string): SqlGuardResult {
  const { tokens, hasGoBatch } = tokenizeTSql(sqlText);

  if (hasGoBatch) {
    return {
      ok: false,
      code: 'MULTI_BATCH_NOT_ALLOWED',
      message: 'GO batch separators are not allowed. Submit a single SELECT query.',
    };
  }

  if (tokens.length === 0) {
    return {
      ok: false,
      code: 'EMPTY_SQL',
      message: 'SQL query must not be empty.',
    };
  }

  // Reject any semicolon except a single optional trailing semicolon
  const semiIndices: number[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].kind === 'semicolon') semiIndices.push(i);
  }
  if (semiIndices.length > 1 || (semiIndices.length === 1 && semiIndices[0] !== tokens.length - 1)) {
    return {
      ok: false,
      code: 'MULTI_BATCH_NOT_ALLOWED',
      message: 'Multiple statements (semicolons) are not allowed. Submit a single SELECT query.',
    };
  }

  const effective = semiIndices.length === 1 ? tokens.slice(0, -1) : tokens;
  if (effective.length === 0) {
    return {
      ok: false,
      code: 'EMPTY_SQL',
      message: 'SQL query must not be empty.',
    };
  }

  // Check first significant token
  const first = effective[0];
  const startsWithSelect = first.kind === 'word' && first.upper === 'SELECT';
  const startsWithWith = first.kind === 'word' && first.upper === 'WITH';
  const startsWithParen = first.kind === 'lparen';

  if (!startsWithSelect && !startsWithWith && !startsWithParen) {
    return {
      ok: false,
      code: 'SINGLE_SELECT_REQUIRED',
      message: `Only a single SELECT query (or WITH CTE SELECT) is allowed; found "${first.raw}".`,
    };
  }

  // Reject SELECT ... INTO at any parenthesis depth (DDL/DML disguised as SELECT)
  for (let i = 0; i < effective.length; i++) {
    const t = effective[i];
    if (t.kind === 'word' && t.upper === 'INTO') {
      return {
        ok: false,
        code: 'SELECT_INTO_NOT_ALLOWED',
        message: 'SELECT ... INTO is not allowed. Submit a read-only SELECT query.',
      };
    }
  }

  // Track top-level (depth === 0) structure:
  // - If starting with WITH, parse CTE headers until the ONE main top-level SELECT (or parenthesized SELECT).
  // - After the main SELECT begins, reject any disallowed statement keyword at depth === 0,
  //   and reject any subsequent top-level SELECT/WITH unless immediately preceded by UNION [ALL] / INTERSECT / EXCEPT.
  let idx = 0;
  let depth = 0;

  if (startsWithWith) {
    idx = 1; // after WITH
    let expectingCte = true;
    while (idx < effective.length && expectingCte) {
      // CTE name (word or quoted ident)
      if (effective[idx].kind !== 'word' && effective[idx].kind !== 'quoted_ident') {
        return {
          ok: false,
          code: 'SINGLE_SELECT_REQUIRED',
          message: 'Invalid WITH CTE syntax before main SELECT.',
        };
      }
      idx += 1;

      // Optional CTE column list: (col1, col2, ...)
      if (idx < effective.length && effective[idx].kind === 'lparen') {
        let colDepth = 1;
        idx += 1;
        while (idx < effective.length && colDepth > 0) {
          if (effective[idx].kind === 'lparen') colDepth += 1;
          else if (effective[idx].kind === 'rparen') colDepth -= 1;
          idx += 1;
        }
      }

      // Expect AS
      if (idx >= effective.length || effective[idx].kind !== 'word' || effective[idx].upper !== 'AS') {
        return {
          ok: false,
          code: 'SINGLE_SELECT_REQUIRED',
          message: 'Expected AS in WITH CTE definition.',
        };
      }
      idx += 1;

      // Expect (...) CTE body
      if (idx >= effective.length || effective[idx].kind !== 'lparen') {
        return {
          ok: false,
          code: 'SINGLE_SELECT_REQUIRED',
          message: 'Expected parenthesized SELECT body in WITH CTE definition.',
        };
      }
      let cteDepth = 1;
      idx += 1;
      while (idx < effective.length && cteDepth > 0) {
        if (effective[idx].kind === 'lparen') cteDepth += 1;
        else if (effective[idx].kind === 'rparen') cteDepth -= 1;
        idx += 1;
      }

      // Another CTE if followed by comma
      if (idx < effective.length && effective[idx].kind === 'comma') {
        idx += 1;
        expectingCte = true;
      } else {
        expectingCte = false;
      }
    }

    if (
      idx >= effective.length ||
      !(
        (effective[idx].kind === 'word' && effective[idx].upper === 'SELECT') ||
        effective[idx].kind === 'lparen'
      )
    ) {
      return {
        ok: false,
        code: 'SINGLE_SELECT_REQUIRED',
        message: 'WITH CTE must be followed by a SELECT statement.',
      };
    }
  }

  // Scan from main query start (idx) through end of tokens
  let seenMainQueryStart = false;
  let expectingSetBranch = false;

  for (let i = idx; i < effective.length; i++) {
    const t = effective[i];

    if (t.kind === 'lparen') {
      if (depth === 0) {
        if (!seenMainQueryStart) {
          seenMainQueryStart = true;
        } else if (expectingSetBranch) {
          expectingSetBranch = false;
        }
      }
      depth += 1;
      continue;
    }

    if (t.kind === 'rparen') {
      depth -= 1;
      if (depth < 0) {
        return {
          ok: false,
          code: 'SINGLE_SELECT_REQUIRED',
          message: 'Unbalanced closing parenthesis in SQL query.',
        };
      }
      continue;
    }

    if (depth === 0 && t.kind === 'word') {
      if (DISALLOWED_TOP_LEVEL_KEYWORDS.has(t.upper)) {
        return {
          ok: false,
          code: 'MULTI_BATCH_NOT_ALLOWED',
          message: `Disallowed top-level statement keyword "${t.raw}" is not permitted.`,
        };
      }

      if (SET_OPERATOR_KEYWORDS.has(t.upper)) {
        expectingSetBranch = true;
        continue;
      }

      if (t.upper === 'ALL' && expectingSetBranch) {
        continue;
      }

      if (t.upper === 'SELECT') {
        if (!seenMainQueryStart) {
          seenMainQueryStart = true;
        } else if (expectingSetBranch) {
          expectingSetBranch = false;
        } else {
          return {
            ok: false,
            code: 'MULTI_BATCH_NOT_ALLOWED',
            message: 'Multiple top-level SELECT statements without set operators are not allowed.',
          };
        }
        continue;
      }

      if (t.upper === 'WITH') {
        // Allow SELECT TOP N WITH TIES and table hints WITH (NOLOCK)
        const next = effective[i + 1];
        const isWithTies = next && next.kind === 'word' && next.upper === 'TIES';
        const isTableHint = next && next.kind === 'lparen';
        if (!isWithTies && !isTableHint) {
          return {
            ok: false,
            code: 'MULTI_BATCH_NOT_ALLOWED',
            message: 'Multiple top-level WITH statements are not allowed.',
          };
        }
      }
    }
  }

  if (depth !== 0) {
    return {
      ok: false,
      code: 'SINGLE_SELECT_REQUIRED',
      message: 'Unbalanced parentheses in SQL query.',
    };
  }

  return { ok: true };
}
