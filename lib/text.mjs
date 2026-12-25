// Text that came from a project — folder names, file lines, ids — on its way to a terminal, a
// model's context or a file name. `node:*` only: copied into projects as `sdlc/.hooks/lib/`.

// Control characters become visible escapes and the result is length-capped, so a name cannot
// repaint the output or bury the message it is quoted in.
export function escapeEntry(value, max = Infinity) {
  let out = '';
  for (const ch of String(value)) {
    // Cc (C0, DEL and C1) repaint the line; Cf (bidi overrides, zero-width) reorder what it says.
    const hazard = /[\p{Cc}\p{Cf}\u2028\u2029]/u.test(ch);
    out += hazard ? `\\u{${ch.codePointAt(0).toString(16)}}` : ch;
  }
  return out.length > max ? `${out.slice(0, max)}…` : out;
}

// Windows resolves these to devices no matter what extension follows.
export const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

// An id that becomes a file name must be one safe path segment. Refused, never normalized: `:`
// opens an NTFS alternate stream, and a trailing dot or space is stripped silently.
export function isSafeSegment(id) {
  return typeof id === 'string'
    && id.length > 0
    && id.length <= 100
    && id !== '.'
    && id !== '..'
    && !id.includes('\0')
    && !/[/\\:]/.test(id)
    && !/[. ]$/.test(id)
    && !WINDOWS_RESERVED.test(id);
}
