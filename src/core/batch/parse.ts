import Papa from 'papaparse';
import type { BatchInputFormat, BatchParseResult } from '../types';
import { createFilenameAllocator } from './filenames';

export const MAX_INPUT_BYTES = 10 * 1024 * 1024;
export const inputSizeMessage = 'Bulk input must be 10 MiB or smaller.';
const MAX_DIAGNOSTICS = 20;

export function fitsBatchInput(input: string): boolean {
  return (
    input.length <= MAX_INPUT_BYTES / 3 ||
    (input.length <= MAX_INPUT_BYTES &&
      new TextEncoder().encode(input).byteLength <= MAX_INPUT_BYTES)
  );
}

export function parseBatchInput(
  input: string,
  {
    format = 'Plain text',
    hasHeader = false,
    maxRows = 1000,
  }: { format?: BatchInputFormat; hasHeader?: boolean; maxRows?: number } = {},
): BatchParseResult {
  if (!Number.isInteger(maxRows) || maxRows < 0)
    throw new RangeError('maxRows must be a non-negative integer');
  const parsed: BatchParseResult = { rows: [], errors: [] };
  if (!fitsBatchInput(input))
    return { ...parsed, blockingError: inputSizeMessage };

  const source = format === 'Plain text' ? input : input.replace(/^\ufeff/, '');
  let skipHeader = format !== 'Plain text' && hasHeader;
  let warnedExtraColumns = false;
  let examined = 0;

  function report(line: number, message: string) {
    if (parsed.errors.length < MAX_DIAGNOSTICS)
      parsed.errors.push({ line, message });
    else {
      // Keep the latest diagnostic visible, including the row limit.
      parsed.errors[MAX_DIAGNOSTICS - 1] = { line, message };
      parsed.omittedErrors = (parsed.omittedErrors ?? 0) + 1;
    }
  }
  function add(cells: string[], line: number): boolean {
    const blank = cells.every((cell) => !cell.trim());
    if (skipHeader && !blank) {
      skipHeader = false;
      return true;
    }
    if (++examined > maxRows) {
      report(
        line,
        `Input is limited to ${maxRows} rows, including blank and invalid rows`,
      );
      return false;
    }
    if (blank) return true;
    if (cells.length > 2 && !warnedExtraColumns) {
      report(line, 'Extra columns are ignored');
      warnedExtraColumns = true;
    }
    const data = cells[0] ?? '';
    if (!data.trim()) report(line, 'Data is required');
    else parsed.rows.push({ data, filename: cells[1] ?? '', line });
    return true;
  }

  if (format === 'Plain text') {
    let line = 1;
    for (const match of source.matchAll(/([^\r\n]*)(?:\r\n|[\r\n]|$)/g)) {
      if (match.index === source.length || !add([match[1]], line++)) break;
    }
  } else {
    let cursor = 0;
    let line = 1;
    Papa.parse<string[]>(source, {
      delimiter: format === 'CSV' ? ',' : '\t',
      // Fast mode splits the entire source into records before the step limit runs.
      fastMode: false,
      step(result, parser) {
        if (cursor === source.length) return;
        if (result.errors.length) {
          parsed.blockingError = `Line ${line}: ${result.errors[0].message}. Fix the input before exporting.`;
          parser.abort();
          return;
        }
        if (!add(result.data, line)) {
          parser.abort();
          return;
        }
        const end = result.meta.cursor;
        for (let i = cursor; i < end; i++) {
          if (
            source[i] === '\r' ||
            (source[i] === '\n' && source[i - 1] !== '\r')
          )
            line++;
        }
        cursor = end;
      },
    });
  }
  const allocate = createFilenameAllocator(parsed.rows.length);
  parsed.rows.forEach((row, index) => {
    row.filename = allocate(row.filename, index);
  });
  return parsed;
}
