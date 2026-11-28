export interface MathEvalResult {
  ok: boolean;
  formattedExpression: string;
  rawExpression: string;
  result?: number;
  error?: string;
}

const NUMBER_WORDS: Record<string, number> = {
  zero: 0,
  un: 1,
  une: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  huit: 8,
  neuf: 9,
  dix: 10,
  onze: 11,
  douze: 12,
  treize: 13,
  quatorze: 14,
  quinze: 15,
  seize: 16,
  vingt: 20,
  trente: 30,
  quarante: 40,
  cinquante: 50,
  soixante: 60,
  cent: 100,
  cents: 100,
  mille: 1000,
  milles: 1000,
  million: 1000000,
  millions: 1000000,
};

function normalizeRaw(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, ' ')
    .trim();
}

/**
 * Converts sequences of French number words inside a string into digits,
 * e.g. "trois mille cinq cents plus deux fois cinquante" -> "3500 plus 2 fois 50".
 */
function convertFrenchNumberSequences(text: string): string {
  const words = text
    .replace(/-/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const out: string[] = [];
  let i = 0;

  while (i < words.length) {
    const w = words[i];
    if (w in NUMBER_WORDS) {
      let total = 0;
      let current = 0;
      let consumed = false;

      while (i < words.length) {
        const tok = words[i];
        if (tok === 'et' && i + 1 < words.length && words[i + 1] in NUMBER_WORDS) {
          i += 1;
          continue;
        }
        if (!(tok in NUMBER_WORDS)) break;
        const val = NUMBER_WORDS[tok];
        consumed = true;

        if (val === 1000000) {
          current = (current === 0 ? 1 : current) * val;
          total += current;
          current = 0;
        } else if (val === 1000) {
          current = (current === 0 ? 1 : current) * 1000;
          total += current;
          current = 0;
        } else if (val === 100) {
          current = (current === 0 ? 1 : current) * 100;
        } else {
          current += val;
        }
        i += 1;
      }

      if (consumed) {
        out.push(String(total + current));
        continue;
      }
    }

    out.push(w);
    i += 1;
  }

  return out.join(' ');
}

function normalizeSpokenOperators(input: string): string {
  let s = normalizeRaw(input);

  // Strip currency words that don't affect arithmetic
  s = s.replace(/\b(fcfa|cdf|francs?|fc|dollars?|euros?|eur)\b/g, ' ');

  // Convert French spoken decimal marker ("virgule" / "point") between numbers
  s = s.replace(/\b(virgule|point)\b/g, '.');

  // Convert French number words before replacing operators ("et" between numbers stays handled)
  s = convertFrenchNumberSequences(s);

  // Spoken multi-word operators -> symbolic operators
  s = s
    .replace(/\bmultiplie(?:e|s)?\s+par\b/g, ' * ')
    .replace(/\bdivise(?:e|s)?\s+par\b/g, ' / ')
    .replace(/\badditionne(?:e|s)?\s+(?:a|avec)\b/g, ' + ')
    .replace(/\bajoute(?:e|s)?\s+(?:a|avec)\b/g, ' + ')
    .replace(/\bparenthese\s+ouverte\b/g, ' ( ')
    .replace(/\bparenthese\s+fermee\b/g, ' ) ')
    .replace(/\bplus\b/g, ' + ')
    .replace(/\bmoins\b/g, ' - ')
    .replace(/\bfois\b/g, ' * ')
    .replace(/\bsur\b/g, ' / ')
    .replace(/[×x]/gi, ' * ')
    .replace(/[÷:]/g, ' / ')
    .replace(/\bavec\b/g, ' + ')
    .replace(/\bet\b/g, ' + ');

  // Clean decimal dot spaces ("3 . 5" -> "3.5") and comma decimals ("3,5" -> "3.5")
  s = s.replace(/(\d)\s*,\s*(\d)/g, '$1.$2');
  s = s.replace(/(\d)\s+\.\s+(\d)/g, '$1.$2');

  // Keep only digits, decimals, operators, parentheses, spaces
  s = s.replace(/[^0-9.+\-*/()\s]/g, ' ').replace(/\s+/g, ' ').trim();
  return s;
}

type Token =
  | { type: 'num'; value: number }
  | { type: 'op'; value: '+' | '-' | '*' | '/' }
  | { type: 'paren'; value: '(' | ')' };

function tokenizeMath(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (ch === ' ') {
      i += 1;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        numStr += expr[i];
        i += 1;
      }
      const val = parseFloat(numStr);
      if (Number.isNaN(val)) {
        throw new Error(`Nombre invalide : "${numStr}"`);
      }
      tokens.push({ type: 'num', value: val });
      continue;
    }

    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i += 1;
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      // Handle unary minus at start, after '(' or after another operator
      const prev = tokens[tokens.length - 1];
      if (ch === '-' && (!prev || prev.type === 'op' || (prev.type === 'paren' && prev.value === '('))) {
        let j = i + 1;
        while (j < expr.length && expr[j] === ' ') j += 1;
        if (j < expr.length && /[0-9.]/.test(expr[j])) {
          let numStr = '-';
          while (j < expr.length && /[0-9.]/.test(expr[j])) {
            numStr += expr[j];
            j += 1;
          }
          const val = parseFloat(numStr);
          if (!Number.isNaN(val)) {
            tokens.push({ type: 'num', value: val });
            i = j;
            continue;
          }
        }
      }
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }

    i += 1;
  }

  return tokens;
}

function evaluateTokens(tokens: Token[]): number {
  let pos = 0;

  function parseExpression(): number {
    let left = parseTerm();
    while (
      pos < tokens.length &&
      tokens[pos].type === 'op' &&
      (tokens[pos].value === '+' || tokens[pos].value === '-')
    ) {
      const op = (tokens[pos] as { type: 'op'; value: '+' | '-' }).value;
      pos += 1;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseFactor();
    while (
      pos < tokens.length &&
      tokens[pos].type === 'op' &&
      (tokens[pos].value === '*' || tokens[pos].value === '/')
    ) {
      const op = (tokens[pos] as { type: 'op'; value: '*' | '/' }).value;
      pos += 1;
      const right = parseFactor();
      if (op === '/' && right === 0) {
        throw new Error('Division par zéro impossible.');
      }
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  function parseFactor(): number {
    if (pos >= tokens.length) {
      throw new Error('Expression incomplète.');
    }
    const tok = tokens[pos];
    if (tok.type === 'num') {
      pos += 1;
      return tok.value;
    }
    if (tok.type === 'paren' && tok.value === '(') {
      pos += 1;
      const val = parseExpression();
      if (
        pos >= tokens.length ||
        tokens[pos].type !== 'paren' ||
        tokens[pos].value !== ')'
      ) {
        throw new Error('Parenthèse non fermée.');
      }
      pos += 1;
      return val;
    }
    throw new Error('Syntaxe mathématique invalide.');
  }

  const value = parseExpression();
  if (pos !== tokens.length) {
    throw new Error('Expression mathématique non reconnue.');
  }
  return value;
}

export function formatReadableMath(rawExpression: string): string {
  return rawExpression
    .replace(/\*/g, '×')
    .replace(/\//g, ':')
    .replace(/\s+/g, ' ')
    .trim();
}

export function evaluateSpokenMath(rawInput: string): MathEvalResult {
  const normalized = normalizeSpokenOperators(rawInput);
  if (!normalized) {
    return {
      ok: false,
      formattedExpression: '',
      rawExpression: '',
      error: 'Dictez ou tapez des chiffres et signes (+, -, ×, :). Exemple : "1500 + 2 × 500 - 300 : 2".',
    };
  }

  try {
    const tokens = tokenizeMath(normalized);
    if (tokens.length === 0) {
      return {
        ok: false,
        formattedExpression: normalized,
        rawExpression: normalized,
        error: 'Aucun chiffre détecté dans votre calcul.',
      };
    }

    const rawResult = evaluateTokens(tokens);
    const rounded = Math.round(rawResult * 10000) / 10000;

    return {
      ok: true,
      rawExpression: normalized,
      formattedExpression: formatReadableMath(normalized),
      result: rounded,
    };
  } catch (err) {
    return {
      ok: false,
      rawExpression: normalized,
      formattedExpression: formatReadableMath(normalized),
      error:
        err instanceof Error
          ? err.message
          : 'Calcul invalide. Vérifiez les chiffres et signes (+, -, ×, :).',
    };
  }
}

export async function parseAudioMathWithAI(
  audioBase64: string,
  mimeType: string
): Promise<{ transcript: string; expression: string }> {
  const response = await fetch('/api/parse-audio-math', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audioBase64, mimeType }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    transcript?: string;
    expression?: string;
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error || 'Impossible de transcrire ce calcul vocal.');
  }

  return {
    transcript: (data.transcript || '').trim(),
    expression: (data.expression || data.transcript || '').trim(),
  };
}
