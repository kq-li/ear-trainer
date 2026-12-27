import { defaultSettings, type Settings, type Topic } from './topics';

const key = (topic: Topic) => `settings:${topic.id}`;

export function loadSettings(topic: Topic): Settings {
  const defaults = defaultSettings(topic);
  try {
    const saved = JSON.parse(localStorage.getItem(key(topic)) ?? 'null') as Partial<Settings> | null;
    if (!saved) return defaults;
    const merged = { ...defaults, ...saved };
    // Drop items that no longer exist; fall back if too few remain.
    merged.items = merged.items.filter((id) => topic.items.some((i) => i.id === id));
    if (merged.items.length < 2) merged.items = defaults.items;
    if (!merged.directions.length) merged.directions = defaults.directions;
    return merged;
  } catch {
    return defaults;
  }
}

export function saveSettings(topic: Topic, s: Settings) {
  localStorage.setItem(key(topic), JSON.stringify(s));
}
