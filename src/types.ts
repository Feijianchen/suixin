export interface SubTaskItem {
  id: string;
  title: string;
  completed: boolean;
  createdAt: string;
}

export interface TaskItem {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  note: string;
  startTime: string | null; // HH:mm
  endTime: string | null; // HH:mm
  remindBeforeMinutes: number | null; // null=off, 0=on time, 5=5m before, 15=15m before
  reminded: boolean;
  completed: boolean;
  subtasks: SubTaskItem[];
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface MemoItem {
  id: string;
  content: string;
  pinned: boolean;
  completed: boolean;
  completedDate: string | null; // YYYY-MM-DD
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DailySummary {
  date: string; // YYYY-MM-DD
  content: string;
  updatedAt: string;
}

export interface AttachmentItem {
  id: string;
  date: string;
  originalName: string;
  storedRelPath: string;
  fileSize: number;
  mimeType: string;
  extension: string;
  createdAt: string;
}

export interface PomodoroSession {
  id: string;
  date: string;
  taskId: string | null;
  taskTitle: string | null;
  mode: "pomodoro" | "countdown" | string;
  durationMinutes: number;
  completedAt: string;
}

export interface AppSettings {
  theme: "light" | "dark" | string;
  floatingOpacity: number;
  floatingAlwaysOnTop: boolean;
  globalShortcut: string;
  closeToTray: boolean;
  pomodoroMinutes: number;
  breakMinutes: number;
  customDataDir: string | null;
  summaryPanelOpen: boolean;
  sidebarOpen: boolean;
  taskPanelOpen: boolean;
  sidebarWidth: number;
  summaryWidth: number;
  attachmentsOpen: boolean;
  attachmentsHeight: number;
  memoPanelOpen: boolean;
  memoPanelHeight: number;
}

export interface StoreData {
  version: number;
  tasks: TaskItem[];
  memos: MemoItem[];
  summaries: Record<string, DailySummary>;
  attachments: AttachmentItem[];
  pomodoroSessions: PomodoroSession[];
  settings: AppSettings;
}

export interface StoreSnapshot {
  data: StoreData;
  dataDir: string;
}

export interface CreateTaskInput {
  date: string;
  title: string;
  note?: string;
  startTime?: string | null;
  endTime?: string | null;
  remindBeforeMinutes?: number | null;
}

export interface UpdateTaskInput {
  id: string;
  date?: string;
  title?: string;
  note?: string;
  startTime?: string | null;
  endTime?: string | null;
  remindBeforeMinutes?: number | null;
  completed?: boolean;
}

export interface AttachmentPreview {
  kind: "text" | "markdown" | "image" | "external";
  content: string | null;
  fullPath: string;
  truncated: boolean;
}

export type MainView = "today" | "memo" | "month" | "pomodoro" | "export";
