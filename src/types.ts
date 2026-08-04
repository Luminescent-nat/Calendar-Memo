export type CategoryKey = 'default' | 'work' | 'life' | 'important' | 'study';
export type Lang = 'zh' | 'en';

export interface Schedule {
  id: string;
  date: string;
  time: string;
  title: string;
  note: string;
  category: CategoryKey;
  type: 'event' | 'todo';
  done: boolean;
  reminderMinutes: number;
  createdAt: string;
}

export interface AppSettings {
  lang: Lang;
  dnd: boolean;
  shortcutKey: string;
  shortcutDisplay: string;
  pinnedToDesktop: boolean;
  darkMode: boolean;
  autoStart: boolean;
  opacity: number;
  themeColor: string;
}

export interface AppData {
  schedules: Schedule[];
  settings: AppSettings;
}

export const defaultSettings: AppSettings = {
  lang: 'zh', dnd: false,
  shortcutKey: 'CommandOrControl+Alt+C', shortcutDisplay: 'Ctrl + Alt + C',
  pinnedToDesktop: false, darkMode: false, autoStart: false,
  opacity: 0.92, themeColor: '#4a90e2',
};

export const themePresets = ['#4a90e2', '#2ecc71', '#9b59b6', '#e67e22', '#e74c3c', '#1abc9c', '#34495e', '#fd79a8'];

export const categories: Record<CategoryKey, { color: string; zh: string; en: string }> = {
  default:   { color: '#4a90e2', zh: '默认', en: 'Default' },
  work:      { color: '#3498db', zh: '工作', en: 'Work' },
  life:      { color: '#2ecc71', zh: '生活', en: 'Life' },
  important: { color: '#e74c3c', zh: '重要', en: 'Important' },
  study:     { color: '#f39c12', zh: '学习', en: 'Study' },
};

export const reminderOptions = [
  { value: -1, zh: '不提醒', en: 'None' },
  { value: 0,  zh: '准时',   en: 'On time' },
  { value: 5,  zh: '提前5分钟', en: '5 min before' },
  { value: 15, zh: '提前15分钟', en: '15 min before' },
  { value: 30, zh: '提前30分钟', en: '30 min before' },
  { value: 60, zh: '提前1小时', en: '1 hr before' },
  { value: 1440, zh: '提前1天', en: '1 day before' },
];

export const monthNamesEn = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
export const monthNamesZh = ['一月','二月','三月','四月','五月','六月','七月','八月','九月','十月','十一月','十二月'];

export const i18n = {
  zh: {
    today:'今天', year:'年', month:'月',
    weekdays:['日','一','二','三','四','五','六'],
    schedule:'日程', noSchedule:'暂无日程安排',
    addSchedule:'添加日程', editSchedule:'编辑日程',
    time:'时间', content:'标题', note:'备注', notePlaceholder:'添加备注...',
    inputContent:'输入日程标题...', cancel:'取消', save:'保存',
    notificationTitle:'日程提醒', settings:'设置', language:'语言',
    dnd:'免打扰模式', dndDesc:'关闭 Windows 系统通知',
    shortcut:'唤醒快捷键', shortcutDesc:'呼出 / 隐藏日历',
    recording:'请按下快捷键...', testNotification:'测试通知',
    testMessage:'这是一条测试通知！',
    pinToDesktop:'固定到桌面', pinToDesktopDesc:'壁纸上方、窗口下方',
    darkMode:'深色模式', autoStart:'开机自启', autoStartDesc:'Windows 启动时自动运行',
    category:'分类', reminder:'提醒', event:'日程', todo:'待办',
    todayOverview:'今日概览', items:'项', search:'搜索日程...',
    exportData:'导出数据', importData:'导入数据',
    opacity:'背景透明度', themeColor:'主题颜色',
  },
  en: {
    today:'Today', year:'', month:'',
    weekdays:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],
    schedule:'Schedules', noSchedule:'No schedules',
    addSchedule:'Add Schedule', editSchedule:'Edit Schedule',
    time:'Time', content:'Title', note:'Note', notePlaceholder:'Add a note...',
    inputContent:'Enter title...', cancel:'Cancel', save:'Save',
    notificationTitle:'Reminder', settings:'Settings', language:'Language',
    dnd:'Do Not Disturb', dndDesc:'Disable system notifications',
    shortcut:'Wake Shortcut', shortcutDesc:'Show / hide calendar',
    recording:'Press shortcut...', testNotification:'Test Notification',
    testMessage:'Test notification!',
    pinToDesktop:'Pin to Desktop', pinToDesktopDesc:'Widget mode',
    darkMode:'Dark Mode', autoStart:'Auto Start', autoStartDesc:'Launch on Windows startup',
    category:'Category', reminder:'Reminder', event:'Event', todo:'Todo',
    todayOverview:'Today', items:'items', search:'Search schedules...',
    exportData:'Export', importData:'Import',
    opacity:'Opacity', themeColor:'Theme Color',
  }
};
