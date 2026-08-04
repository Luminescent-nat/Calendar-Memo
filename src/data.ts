import { readTextFile, writeTextFile, exists } from '@tauri-apps/plugin-fs';
import { BaseDirectory } from '@tauri-apps/api/path';
import type { AppData, AppSettings, Schedule } from './types';
import { defaultSettings } from './types';

const DATA_FILE = 'calendar-data.json';
const opts = { baseDir: BaseDirectory.AppData };

function migrateSchedule(old: Record<string, unknown>): Schedule {
  return {
    id: (old.id as string) || Date.now().toString(),
    date: (old.date as string) || '',
    time: (old.time as string) || '09:00',
    title: (old.title as string) || '',
    note: (old.note as string) || '',
    category: (['default','work','life','important','study'].includes(old.category as string) ? old.category : 'default') as Schedule['category'],
    type: old.type === 'todo' ? 'todo' : 'event',
    done: !!old.done,
    reminderMinutes: typeof old.reminderMinutes === 'number' ? old.reminderMinutes : 0,
    createdAt: (old.createdAt as string) || new Date().toISOString(),
  };
}

export async function loadData(): Promise<AppData> {
  try {
    const fileExists = await exists(DATA_FILE, opts);
    if (fileExists) {
      const content = await readTextFile(DATA_FILE, opts);
      const raw = JSON.parse(content);
      return {
        schedules: (raw.schedules || []).map(migrateSchedule),
        settings: { ...defaultSettings, ...(raw.settings || {}) },
      };
    }
  } catch (e) {
    console.warn('读取文件失败，尝试 localStorage:', e);
  }
  // 从 localStorage 迁移
  try {
    const saved = localStorage.getItem('rili_schedules');
    const schedules = saved ? JSON.parse(saved).map(migrateSchedule) : [];
    const settings: AppSettings = {
      ...defaultSettings,
      lang: (localStorage.getItem('rili_lang') as AppSettings['lang']) || defaultSettings.lang,
      dnd: localStorage.getItem('rili_dnd') === 'true',
      shortcutKey: localStorage.getItem('rili_shortcut_key') || defaultSettings.shortcutKey,
      shortcutDisplay: localStorage.getItem('rili_shortcut_display') || defaultSettings.shortcutDisplay,
      pinnedToDesktop: localStorage.getItem('rili_pinned') === 'true',
    };
    const data: AppData = { schedules, settings };
    await saveData(data);
    // 清理旧数据
    ['rili_schedules','rili_lang','rili_dnd','rili_shortcut_key','rili_shortcut_display','rili_pinned']
      .forEach(k => localStorage.removeItem(k));
    return data;
  } catch {
    return { schedules: [], settings: { ...defaultSettings } };
  }
}

export async function saveData(data: AppData): Promise<void> {
  try {
    await writeTextFile(DATA_FILE, JSON.stringify(data, null, 2), opts);
  } catch (e) {
    console.error('保存数据失败:', e);
  }
}
