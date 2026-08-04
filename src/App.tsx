import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
// @ts-ignore
import { Solar } from 'lunar-javascript';
import { Plus, ChevronLeft, ChevronRight, Trash2, X, Minus, Pencil, Settings } from 'lucide-react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { listen } from '@tauri-apps/api/event';
import { invoke } from '@tauri-apps/api/core';
import { isPermissionGranted, requestPermission, sendNotification } from '@tauri-apps/plugin-notification';
import { enable as enableAutostart, disable as disableAutostart, isEnabled as isAutostartEnabled } from '@tauri-apps/plugin-autostart';
import { save as saveDialog, open as openDialog } from '@tauri-apps/plugin-dialog';
import { readTextFile, writeTextFile } from '@tauri-apps/plugin-fs';
import type { Schedule, AppSettings, CategoryKey, Lang } from './types';
import { defaultSettings, categories, reminderOptions, monthNamesEn, monthNamesZh, i18n, themePresets } from './types';
import { loadData, saveData } from './data';
import './App.css';

const appWindow = getCurrentWindow();

type CalendarDay = {
  year: number; month: number; day: number; other: boolean;
  lunarText: string; mark: '' | 'festival' | 'jieqi';
};

function App() {
  const [loaded, setLoaded] = useState(false);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [settings, setSettings] = useState<AppSettings>({ ...defaultSettings });
  const t = i18n[settings.lang];

  // === UI 状态 ===
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<Schedule | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isYMPickerOpen, setIsYMPickerOpen] = useState(false);
  const [ymPickerYear, setYmPickerYear] = useState(new Date().getFullYear());
  const [searchQuery, setSearchQuery] = useState('');
  const [isRecordingShortcut, setIsRecordingShortcut] = useState(false);

  // === 表单状态 ===
  const [formTitle, setFormTitle] = useState('');
  const [formTime, setFormTime] = useState('09:00');
  const [formNote, setFormNote] = useState('');
  const [formCategory, setFormCategory] = useState<CategoryKey>('default');
  const [formType, setFormType] = useState<'event' | 'todo'>('event');
  const [formReminder, setFormReminder] = useState(0);

  const notifiedRef = useRef<Set<string>>(new Set());

  // === 数据加载 ===
  useEffect(() => {
    loadData().then(data => {
      setSchedules(data.schedules);
      setSettings(data.settings);
      setLoaded(true);
    });
  }, []);

  // === 数据保存 ===
  const saveRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (!loaded) return;
    clearTimeout(saveRef.current);
    saveRef.current = setTimeout(() => {
      saveData({ schedules, settings });
    }, 300);
  }, [schedules, settings, loaded]);

  // === 深色模式 ===
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.darkMode ? 'dark' : 'light');
  }, [settings.darkMode]);

  // === 主题色与透明度 ===
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--primary-color', settings.themeColor);
    root.style.setProperty('--app-opacity', String(settings.opacity));
  }, [settings.themeColor, settings.opacity]);

  // === 快捷键注册 ===
  useEffect(() => {
    if (!loaded) return;
    invoke('update_shortcut', { shortcutStr: settings.shortcutKey }).catch(console.error);
  }, [settings.shortcutKey, loaded]);

  // === 固定到桌面 ===
  useEffect(() => {
    if (!loaded) return;
    invoke('set_pinned_to_desktop', { pinned: settings.pinnedToDesktop }).catch(console.error);
  }, [settings.pinnedToDesktop, loaded]);

  // === 自动启动同步 ===
  useEffect(() => {
    if (!loaded) return;
    (async () => {
      try {
        const enabled = await isAutostartEnabled();
        if (settings.autoStart && !enabled) await enableAutostart();
        else if (!settings.autoStart && enabled) await disableAutostart();
      } catch (e) { console.error('自启动设置失败:', e); }
    })();
  }, [settings.autoStart, loaded]);

  // === 托盘事件 ===
  useEffect(() => {
    const u = listen('open-settings', () => setIsSettingsOpen(true));
    return () => { u.then(f => f()); };
  }, []);

  // === 通知系统 ===
  const triggerNotification = useCallback(async (title: string, body: string) => {
    if (settings.dnd) return;
    try {
      let ok = await isPermissionGranted();
      if (!ok) { const p = await requestPermission(); ok = p === 'granted'; }
      if (ok) sendNotification({ title, body });
    } catch (e) { console.error(e); }
  }, [settings.dnd]);

  useEffect(() => {
    const check = () => {
      const now = new Date();
      const nowMs = now.getTime();
      schedules.forEach(s => {
        if (s.reminderMinutes < 0) return;
        const [h, m] = s.time.split(':').map(Number);
        const eventDate = new Date(`${s.date}T${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:00`);
        const triggerMs = eventDate.getTime() - s.reminderMinutes * 60000;
        const diff = nowMs - triggerMs;
        const key = `${s.id}_${s.date}_${s.time}`;
        if (diff >= 0 && diff < 61000 && !notifiedRef.current.has(key)) {
          notifiedRef.current.add(key);
          const prefix = s.reminderMinutes > 0 ? `(${reminderOptions.find(r=>r.value===s.reminderMinutes)?.[settings.lang] || ''}) ` : '';
          triggerNotification(t.notificationTitle, `${prefix}${s.title}`);
        }
      });
    };
    const ms = 60000 - (new Date().getSeconds()*1000 + new Date().getMilliseconds());
    let iv: ReturnType<typeof setInterval>;
    const to = setTimeout(() => { check(); iv = setInterval(check, 60000); }, ms);
    return () => { clearTimeout(to); if(iv) clearInterval(iv); };
  }, [schedules, settings.dnd, settings.lang, t.notificationTitle, triggerNotification]);

  // === 工具函数 ===
  const fmt = (y:number, m:number, d:number) => `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
  const isToday = (y:number,m:number,d:number) => { const n=new Date(); return n.getFullYear()===y&&n.getMonth()===m&&n.getDate()===d; };
  const isSelected = (y:number,m:number,d:number) => selectedDate.getFullYear()===y&&selectedDate.getMonth()===m&&selectedDate.getDate()===d;

  // === 日历数据（含农历，按月缓存）===
  const cy = currentDate.getFullYear(), cm = currentDate.getMonth();
  const calendarDays = useMemo<CalendarDay[]>(() => {
    const dim = new Date(cy, cm+1, 0).getDate();
    const fd = new Date(cy, cm, 1).getDay();
    const pmd = new Date(cy, cm, 0).getDate();
    const arr: CalendarDay[] = [];
    const push = (year:number, month:number, day:number, other:boolean) => {
      const solar = Solar.fromYmd(year, month+1, day);
      const lunar = solar.getLunar();
      const sf: string[] = solar.getFestivals();
      const lf: string[] = lunar.getFestivals();
      const jq: string = lunar.getJieQi();
      let lunarText = '', mark: '' | 'festival' | 'jieqi' = '';
      if (sf.length > 0) { lunarText = sf[0]; mark = 'festival'; }
      else if (lf.length > 0) { lunarText = lf[0]; mark = 'festival'; }
      else if (jq) { lunarText = jq; mark = 'jieqi'; }
      else if (lunar.getDay() === 1) lunarText = lunar.getMonthInChinese() + '月';
      else lunarText = lunar.getDayInChinese();
      arr.push({ year, month, day, other, lunarText, mark });
    };
    for (let i=fd-1;i>=0;i--) push(cm===0?cy-1:cy, cm===0?11:cm-1, pmd-i, true);
    for (let i=1;i<=dim;i++) push(cy, cm, i, false);
    const rem = 42 - arr.length;
    for (let i=1;i<=rem;i++) push(cm===11?cy+1:cy, cm===11?0:cm+1, i, true);
    return arr;
  }, [cy, cm]);

  // === 日程按日期分组 ===
  const schedulesByDate = useMemo(() => {
    const m: Record<string, Schedule[]> = {};
    for (const s of schedules) (m[s.date] ||= []).push(s);
    return m;
  }, [schedules]);

  // === 侧栏数据 ===
  const selStr = fmt(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate());
  const todayStr = fmt(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
  const todaySchedules = schedules.filter(s => s.date === selStr).sort((a,b) => a.time.localeCompare(b.time));
  const todayAll = schedules.filter(s => s.date === todayStr);
  const todayEvents = todayAll.filter(s => s.type === 'event').length;
  const todayTodos = todayAll.filter(s => s.type === 'todo').length;
  const todayDone = todayAll.filter(s => s.type === 'todo' && s.done).length;

  // === 搜索 ===
  const searchResults = searchQuery.trim() ? schedules.filter(s =>
    s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.note.toLowerCase().includes(searchQuery.toLowerCase())
  ).slice(0, 20) : [];

  // === 表单操作 ===
  const openAddModal = () => {
    setEditingSchedule(null);
    setFormTitle(''); setFormTime('09:00'); setFormNote('');
    setFormCategory('default'); setFormType('event'); setFormReminder(0);
    setIsModalOpen(true);
  };
  const openEditModal = (s: Schedule) => {
    setEditingSchedule(s);
    setFormTitle(s.title); setFormTime(s.time); setFormNote(s.note);
    setFormCategory(s.category); setFormType(s.type); setFormReminder(s.reminderMinutes);
    setIsModalOpen(true);
  };
  const handleSave = () => {
    if (!formTitle.trim()) return;
    if (editingSchedule) {
      setSchedules(prev => prev.map(s => s.id === editingSchedule.id ? {
        ...s, title: formTitle, time: formTime, note: formNote,
        category: formCategory, type: formType, reminderMinutes: formReminder,
      } : s));
    } else {
      const ns: Schedule = {
        id: Date.now().toString(), date: selStr, time: formTime,
        title: formTitle, note: formNote, category: formCategory,
        type: formType, done: false, reminderMinutes: formReminder,
        createdAt: new Date().toISOString(),
      };
      setSchedules(prev => [...prev, ns]);
    }
    setIsModalOpen(false);
  };
  const handleDelete = (id: string) => setSchedules(prev => prev.filter(s => s.id !== id));
  const handleToggleDone = (id: string) => setSchedules(prev => prev.map(s => s.id===id ? {...s, done:!s.done} : s));

  // === 设置更新 ===
  const updateSetting = <K extends keyof AppSettings>(key: K, val: AppSettings[K]) =>
    setSettings(prev => ({ ...prev, [key]: val }));

  // === 快捷键录制 ===
  const handleShortcutKey = (e: React.KeyboardEvent) => {
    if (!isRecordingShortcut) return;
    e.preventDefault(); e.stopPropagation();
    if (e.key === 'Escape') { setIsRecordingShortcut(false); return; }
    const tk:string[] = [], dk:string[] = [];
    if (e.ctrlKey) { tk.push('CommandOrControl'); dk.push('Ctrl'); }
    if (e.altKey) { tk.push('Alt'); dk.push('Alt'); }
    if (e.shiftKey) { tk.push('Shift'); dk.push('Shift'); }
    if (['Control','Alt','Shift','Meta'].includes(e.key)) return;
    const k = e.key.toUpperCase(); tk.push(k); dk.push(k);
    updateSetting('shortcutKey', tk.join('+'));
    updateSetting('shortcutDisplay', dk.join(' + '));
    setIsRecordingShortcut(false);
  };

  // === 导出导入 ===
  const handleExport = async () => {
    try {
      const path = await saveDialog({ filters: [{ name: 'JSON', extensions: ['json'] }] });
      if (path) await writeTextFile(path, JSON.stringify({ schedules, settings }, null, 2));
    } catch (e) { console.error(e); }
  };
  const handleImport = async () => {
    try {
      const path = await openDialog({ multiple: false, filters: [{ name: 'JSON', extensions: ['json'] }] });
      if (path) {
        const raw = JSON.parse(await readTextFile(path as string));
        if (raw.schedules) setSchedules(raw.schedules);
        if (raw.settings) setSettings(prev => ({ ...prev, ...raw.settings }));
      }
    } catch (e) { console.error(e); }
  };

  // === 显示文本 ===
  const headerDate = settings.lang==='zh' ? `${cy}${t.year} ${cm+1}${t.month}` : `${monthNamesEn[cm]} ${cy}`;
  const selDateDisplay = settings.lang==='zh'
    ? `${selectedDate.getMonth()+1}${t.month}${selectedDate.getDate()}日`
    : `${monthNamesEn[selectedDate.getMonth()]} ${selectedDate.getDate()}`;

  if (!loaded) return <div className="app-container" style={{justifyContent:'center',alignItems:'center',fontSize:14,color:'#999'}}>加载中...</div>;

  return (
    <div className="app-container">
      <div className="calendar-section">
        {/* 头部 */}
        <div className="calendar-header" onMouseDown={() => !settings.pinnedToDesktop && appWindow.startDragging()}>
          <div className="header-left">
            <h2 onClick={() => { setYmPickerYear(cy); setIsYMPickerOpen(!isYMPickerOpen); }} onMouseDown={e => e.stopPropagation()}>{headerDate}</h2>
          </div>
          <div className="window-controls" onMouseDown={e => e.stopPropagation()}>
            <button title={t.settings} onClick={() => setIsSettingsOpen(true)}><Settings size={12}/></button>
            {!settings.pinnedToDesktop && <button onClick={() => appWindow.minimize()}><Minus size={12}/></button>}
            <button className="btn-close" onClick={() => appWindow.hide()}><X size={12}/></button>
          </div>
        </div>

        {/* 年月选择器 */}
        {isYMPickerOpen && (
          <div className="ym-picker" onMouseDown={e => e.stopPropagation()}>
            <div className="ym-year-row">
              <button onClick={() => setYmPickerYear(p=>p-1)}><ChevronLeft size={14}/></button>
              <span>{ymPickerYear}</span>
              <button onClick={() => setYmPickerYear(p=>p+1)}><ChevronRight size={14}/></button>
            </div>
            <div className="ym-month-grid">
              {(settings.lang==='zh' ? monthNamesZh : monthNamesEn).map((name, i) => (
                <button key={i} className={ymPickerYear===cy && i===cm ? 'active' : ''}
                  onClick={() => { setCurrentDate(new Date(ymPickerYear, i, 1)); setIsYMPickerOpen(false); }}>
                  {name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="nav-btns">
          <button onClick={() => setCurrentDate(new Date(cy,cm-1,1))}><ChevronLeft size={14}/></button>
          <button onClick={() => { const n=new Date(); setCurrentDate(n); setSelectedDate(n); }}>{t.today}</button>
          <button onClick={() => setCurrentDate(new Date(cy,cm+1,1))}><ChevronRight size={14}/></button>
        </div>

        <div className="weekdays">{t.weekdays.map(d => <div key={d}>{d}</div>)}</div>

        <div className="days-grid">
          {calendarDays.map((d, idx) => {
            const ds = fmt(d.year,d.month,d.day);
            const dayItems = schedulesByDate[ds] || [];
            const dotCats = [...new Set(dayItems.map(s => s.category))].slice(0, 3);
            const weekend = idx % 7 === 0 || idx % 7 === 6;
            const today = isToday(d.year,d.month,d.day);
            return (
              <div key={`${d.year}-${d.month}-${d.day}`}
                className={`day-cell${d.other?' other-month':''}${today?' today':''}${isSelected(d.year,d.month,d.day)&&!today?' selected':''}${weekend?' weekend':''}`}
                onClick={() => { setCurrentDate(new Date(d.year,d.month,1)); setSelectedDate(new Date(d.year,d.month,d.day)); setSearchQuery(''); }}>
                <div className="solar-day">{d.day}</div>
                {settings.lang==='zh' && <div className={`lunar-day${d.mark?` lunar-${d.mark}`:''}`}>{d.lunarText}</div>}
                {dotCats.length > 0 && (
                  <div className="day-dots">
                    {dotCats.map(c => <span key={c} className="day-dot" style={{background: categories[c].color}} />)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 侧栏 */}
      <div className="schedule-section">
        <div className="sidebar-date-info">{selDateDisplay}</div>

        {selStr === todayStr && (
          <div className="today-overview">
            <div><span className="ov-num">{todayEvents}</span> {t.event}</div>
            <div><span className="ov-num">{todayTodos > 0 ? `${todayDone}/${todayTodos}` : '0'}</span> {t.todo}</div>
          </div>
        )}

        <input className="search-box" placeholder={t.search} value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)} />

        <div className="schedule-header">
          <span>{searchQuery ? `${t.search}` : t.schedule}</span>
          <button className="add-btn" onClick={openAddModal}><Plus size={14}/></button>
        </div>

        <div className="schedule-list">
          {(searchQuery ? searchResults : todaySchedules).length === 0 ? (
            <div className="empty-state">{t.noSchedule}</div>
          ) : (
            (searchQuery ? searchResults : todaySchedules).map(s => (
              <div key={s.id} className={`schedule-item cat-${s.category}${s.done?' done':''}`}
                onClick={() => { if (!searchQuery) openEditModal(s); else { setSelectedDate(new Date(s.date+'T00:00:00')); setSearchQuery(''); } }}>
                {s.type === 'todo' && (
                  <input type="checkbox" className="todo-check" checked={s.done}
                    onChange={e => { e.stopPropagation(); handleToggleDone(s.id); }}
                    onClick={e => e.stopPropagation()} />
                )}
                <div className="schedule-info">
                  {searchQuery && <div className="search-date-tag">{s.date}</div>}
                  <div className="schedule-time">{s.time}</div>
                  <div className="schedule-title">{s.title}</div>
                  {s.note && <div className="schedule-note-preview">{s.note}</div>}
                  <div className="schedule-meta">
                    <span>{categories[s.category][settings.lang]}</span>
                    {s.reminderMinutes >= 0 && <span>🔔</span>}
                  </div>
                </div>
                <div className="schedule-actions" onClick={e => e.stopPropagation()}>
                  <button className="btn-icon" onClick={() => openEditModal(s)}><Pencil size={13}/></button>
                  <button className="btn-icon delete" onClick={() => handleDelete(s.id)}><Trash2 size={13}/></button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 添加/编辑弹窗 */}
      {isModalOpen && (
        <div className="modal-overlay" onClick={() => setIsModalOpen(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <h3>{editingSchedule ? t.editSchedule : t.addSchedule}</h3>
            <div className="type-toggle">
              <button className={formType==='event'?'active':''} onClick={() => setFormType('event')}>{t.event}</button>
              <button className={formType==='todo'?'active':''} onClick={() => setFormType('todo')}>{t.todo}</button>
            </div>
            <div className="form-group">
              <label>{t.content}</label>
              <input type="text" value={formTitle} onChange={e => setFormTitle(e.target.value)}
                placeholder={t.inputContent} autoFocus />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>{t.time}</label>
                <input type="time" value={formTime} onChange={e => setFormTime(e.target.value)} />
              </div>
              <div className="form-group">
                <label>{t.category}</label>
                <select value={formCategory} onChange={e => setFormCategory(e.target.value as CategoryKey)}>
                  {(Object.keys(categories) as CategoryKey[]).map(k => (
                    <option key={k} value={k}>{categories[k][settings.lang]}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="form-group">
              <label>{t.reminder}</label>
              <select value={formReminder} onChange={e => setFormReminder(Number(e.target.value))}>
                {reminderOptions.map(r => <option key={r.value} value={r.value}>{r[settings.lang]}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>{t.note}</label>
              <textarea value={formNote} onChange={e => setFormNote(e.target.value)} placeholder={t.notePlaceholder} />
            </div>
            <div className="modal-actions">
              <button className="btn-cancel" onClick={() => setIsModalOpen(false)}>{t.cancel}</button>
              <button className="btn-save" onClick={handleSave}>{t.save}</button>
            </div>
          </div>
        </div>
      )}

      {/* 设置弹窗 */}
      {isSettingsOpen && (
        <div className="modal-overlay" onClick={() => setIsSettingsOpen(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <h3>{t.settings}</h3>

            <div className="setting-item">
              <label>{t.language}</label>
              <select value={settings.lang} onChange={e => updateSetting('lang', e.target.value as Lang)}>
                <option value="zh">中文</option><option value="en">English</option>
              </select>
            </div>

            <div className="setting-item">
              <label>{t.darkMode}</label>
              <label className="toggle"><input type="checkbox" checked={settings.darkMode}
                onChange={e => updateSetting('darkMode', e.target.checked)} /><span className="slider"/></label>
            </div>

            <div className="setting-item" style={{flexDirection:'column',alignItems:'stretch'}}>
              <label style={{marginBottom:8}}>{t.themeColor}</label>
              <div className="theme-swatches">
                {themePresets.map(c => (
                  <button key={c} className={`swatch${settings.themeColor.toLowerCase()===c.toLowerCase()?' active':''}`}
                    style={{background:c}} onClick={() => updateSetting('themeColor', c)} />
                ))}
                <label className="swatch swatch-custom" style={{background:settings.themeColor}}>
                  <input type="color" value={settings.themeColor}
                    onChange={e => updateSetting('themeColor', e.target.value)} />
                </label>
              </div>
            </div>

            <div className="setting-item" style={{flexDirection:'column',alignItems:'stretch'}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:8}}>
                <label>{t.opacity}</label>
                <span style={{fontSize:12,color:'var(--text-secondary)'}}>{Math.round(settings.opacity*100)}%</span>
              </div>
              <input type="range" className="opacity-range" min={30} max={100} step={1}
                value={Math.round(settings.opacity*100)}
                onChange={e => updateSetting('opacity', Number(e.target.value)/100)} />
            </div>

            <div className="setting-item">
              <label>{t.dnd}<small>{t.dndDesc}</small></label>
              <label className="toggle"><input type="checkbox" checked={settings.dnd}
                onChange={e => updateSetting('dnd', e.target.checked)} /><span className="slider"/></label>
            </div>

            <div className="setting-item">
              <label>{t.pinToDesktop}<small>{t.pinToDesktopDesc}</small></label>
              <label className="toggle"><input type="checkbox" checked={settings.pinnedToDesktop}
                onChange={e => updateSetting('pinnedToDesktop', e.target.checked)} /><span className="slider"/></label>
            </div>

            <div className="setting-item">
              <label>{t.autoStart}<small>{t.autoStartDesc}</small></label>
              <label className="toggle"><input type="checkbox" checked={settings.autoStart}
                onChange={e => updateSetting('autoStart', e.target.checked)} /><span className="slider"/></label>
            </div>

            <div className="setting-item" style={{flexDirection:'column',alignItems:'stretch'}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                <label>{t.shortcut}<small>{t.shortcutDesc}</small></label>
                <input type="text" className="shortcut-input" readOnly
                  value={isRecordingShortcut ? t.recording : settings.shortcutDisplay}
                  onClick={() => setIsRecordingShortcut(true)}
                  onKeyDown={handleShortcutKey}
                  onBlur={() => setIsRecordingShortcut(false)} />
              </div>
            </div>

            <div className="setting-actions">
              <button onClick={() => triggerNotification(t.testNotification, t.testMessage)}>{t.testNotification}</button>
              <button onClick={handleExport}>{t.exportData}</button>
              <button onClick={handleImport}>{t.importData}</button>
            </div>

            <div className="modal-actions">
              <button className="btn-save" onClick={() => setIsSettingsOpen(false)}>{t.save}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
