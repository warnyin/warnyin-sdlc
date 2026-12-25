// Minimal reader for sdlc/config.yaml — supports exactly what the template
// documents: scalar keys and inline arrays. Anything else is ignored (never crash a hook on
// config).

export function parseConfig(text) {
  const config = { tools: [] };
  const lines = (text ?? '').split(/\r?\n/);
  for (const raw of lines) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;

    const kv = raw.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!kv) continue;
    const [, key, valueRaw] = kv;
    const value = valueRaw.replace(/\s+#.*$/, '').trim();
    if (value.startsWith('[') && value.endsWith(']')) {
      config[key] = value.slice(1, -1).split(',').map((s) => s.trim()).filter(Boolean);
    } else if (value !== '') {
      config[key] = value;
    }
  }
  return config;
}
