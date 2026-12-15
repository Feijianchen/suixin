import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import type {
  AppSettings,
  AttachmentItem,
  AttachmentPreview,
  CreateTaskInput,
  DailySummary,
  PomodoroSession,
  StoreData,
  StoreSnapshot,
  TaskItem,
  UpdateTaskInput,
} from "../types";

export function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    ("__TAURI_INTERNALS__" in window || "__TAURI__" in window)
  );
}

// Browser-only localStorage fallback so `pnpm dev` in Chrome still previews cleanly
const LS_KEY = "suixin_preview_store_v1";

function defaultSettings(): AppSettings {
  return {
    theme: "light",
    floatingOpacity: 0.94,
    floatingAlwaysOnTop: true,
    globalShortcut: "Alt+K",
    closeToTray: true,
    pomodoroMinutes: 25,
    breakMinutes: 5,
    customDataDir: null,
    summaryPanelOpen: true,
  };
}

function readLocalStore(): StoreData {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return JSON.parse(raw) as StoreData;
  } catch {
    // ignore
  }
  return {
    version: 1,
    tasks: [],
    summaries: {},
    attachments: [],
    pomodoroSessions: [],
    settings: defaultSettings(),
  };
}

function writeLocalStore(data: StoreData) {
  localStorage.setItem(LS_KEY, JSON.stringify(data));
  window.dispatchEvent(new Event("suixin-local-change"));
}

export const api = {
  async getAllData(): Promise<StoreSnapshot> {
    if (isTauriRuntime()) {
      return invoke<StoreSnapshot>("get_all_data");
    }
    return { data: readLocalStore(), dataDir: "(浏览器预览模式 · LocalStorage)" };
  },

  async createTask(input: CreateTaskInput): Promise<TaskItem> {
    if (isTauriRuntime()) {
      return invoke<TaskItem>("create_task", { input });
    }
    const store = readLocalStore();
    const ts = new Date().toISOString();
    const task: TaskItem = {
      id: crypto.randomUUID(),
      date: input.date,
      title: input.title.trim(),
      note: input.note?.trim() ?? "",
      startTime: input.startTime || null,
      endTime: input.endTime || null,
      remindBeforeMinutes: input.remindBeforeMinutes ?? null,
      reminded: false,
      completed: false,
      sortOrder: store.tasks.filter((t) => t.date === input.date).length,
      createdAt: ts,
      updatedAt: ts,
    };
    store.tasks.push(task);
    writeLocalStore(store);
    return task;
  },

  async updateTask(input: UpdateTaskInput): Promise<TaskItem> {
    if (isTauriRuntime()) {
      return invoke<TaskItem>("update_task", { input });
    }
    const store = readLocalStore();
    const idx = store.tasks.findIndex((t) => t.id === input.id);
    if (idx === -1) throw new Error("未找到该任务");
    const cur = store.tasks[idx];
    const next: TaskItem = {
      ...cur,
      date: input.date ?? cur.date,
      title: input.title !== undefined ? input.title.trim() : cur.title,
      note: input.note !== undefined ? input.note.trim() : cur.note,
      startTime: input.startTime !== undefined ? input.startTime : cur.startTime,
      endTime: input.endTime !== undefined ? input.endTime : cur.endTime,
      remindBeforeMinutes:
        input.remindBeforeMinutes !== undefined
          ? input.remindBeforeMinutes
          : cur.remindBeforeMinutes,
      completed: input.completed ?? cur.completed,
      updatedAt: new Date().toISOString(),
    };
    store.tasks[idx] = next;
    writeLocalStore(store);
    return next;
  },

  async deleteTask(id: string): Promise<void> {
    if (isTauriRuntime()) {
      return invoke("delete_task", { id });
    }
    const store = readLocalStore();
    store.tasks = store.tasks.filter((t) => t.id !== id);
    writeLocalStore(store);
  },

  async batchUpdateTasks(ids: string[], completed: boolean): Promise<void> {
    if (isTauriRuntime()) {
      return invoke("batch_update_tasks", { ids, completed });
    }
    const store = readLocalStore();
    const set = new Set(ids);
    store.tasks.forEach((t) => {
      if (set.has(t.id)) t.completed = completed;
    });
    writeLocalStore(store);
  },

  async batchDeleteTasks(ids: string[]): Promise<void> {
    if (isTauriRuntime()) {
      return invoke("batch_delete_tasks", { ids });
    }
    const store = readLocalStore();
    const set = new Set(ids);
    store.tasks = store.tasks.filter((t) => !set.has(t.id));
    writeLocalStore(store);
  },

  async reorderTasks(date: string, orderedIds: string[]): Promise<void> {
    if (isTauriRuntime()) {
      return invoke("reorder_tasks", { date, orderedIds });
    }
    const store = readLocalStore();
    orderedIds.forEach((id, i) => {
      const t = store.tasks.find((item) => item.date === date && item.id === id);
      if (t) t.sortOrder = i;
    });
    writeLocalStore(store);
  },

  async postponeUnfinishedTasks(fromDate: string, toDate: string): Promise<number> {
    if (isTauriRuntime()) {
      return invoke<number>("postpone_unfinished_tasks", { fromDate, toDate });
    }
    const store = readLocalStore();
    let count = 0;
    store.tasks.forEach((t) => {
      if (t.date === fromDate && !t.completed) {
        t.date = toDate;
        count++;
      }
    });
    writeLocalStore(store);
    return count;
  },

  async saveDailySummary(date: string, content: string): Promise<DailySummary> {
    if (isTauriRuntime()) {
      return invoke<DailySummary>("save_daily_summary", { date, content });
    }
    const store = readLocalStore();
    const summary: DailySummary = {
      date,
      content,
      updatedAt: new Date().toISOString(),
    };
    if (!content.trim()) {
      delete store.summaries[date];
    } else {
      store.summaries[date] = summary;
    }
    writeLocalStore(store);
    return summary;
  },

  async pickFilesForAttachment(): Promise<string[]> {
    if (!isTauriRuntime()) return [];
    const selected = await openDialog({
      multiple: true,
      title: "选择要提交归档的总结文档",
    });
    if (!selected) return [];
    return Array.isArray(selected) ? selected : [selected];
  },

  async addAttachments(date: string, sourcePaths: string[]): Promise<AttachmentItem[]> {
    if (isTauriRuntime()) {
      return invoke<AttachmentItem[]>("add_attachments", { date, sourcePaths });
    }
    return [];
  },

  async deleteAttachment(id: string): Promise<void> {
    if (isTauriRuntime()) {
      return invoke("delete_attachment", { id });
    }
    const store = readLocalStore();
    store.attachments = store.attachments.filter((a) => a.id !== id);
    writeLocalStore(store);
  },

  async readAttachmentPreview(id: string): Promise<AttachmentPreview> {
    if (isTauriRuntime()) {
      return invoke<AttachmentPreview>("read_attachment_preview", { id });
    }
    return { kind: "external", content: null, fullPath: "", truncated: false };
  },

  async openAttachmentExternal(id: string): Promise<void> {
    if (isTauriRuntime()) {
      return invoke("open_attachment_external", { id });
    }
  },

  async revealAttachmentInFolder(id: string): Promise<void> {
    if (isTauriRuntime()) {
      return invoke("reveal_attachment_in_folder", { id });
    }
  },

  async logPomodoroSession(input: {
    date: string;
    taskId?: string | null;
    taskTitle?: string | null;
    mode: string;
    durationMinutes: number;
  }): Promise<PomodoroSession> {
    if (isTauriRuntime()) {
      return invoke<PomodoroSession>("log_pomodoro_session", { input });
    }
    const store = readLocalStore();
    const item: PomodoroSession = {
      id: crypto.randomUUID(),
      date: input.date,
      taskId: input.taskId ?? null,
      taskTitle: input.taskTitle ?? null,
      mode: input.mode,
      durationMinutes: input.durationMinutes,
      completedAt: new Date().toISOString(),
    };
    store.pomodoroSessions.push(item);
    writeLocalStore(store);
    return item;
  },

  async generateExportText(params: {
    startDate: string;
    endDate: string;
    format: "md" | "txt";
    includeSummary: boolean;
    includeAttachments: boolean;
  }): Promise<string> {
    if (isTauriRuntime()) {
      return invoke<string>("generate_export_text", params);
    }
    return `# 随心导出预览（${params.startDate} ~ ${params.endDate}）\n`;
  },

  async exportToFile(defaultName: string, format: "md" | "txt", content: string): Promise<boolean> {
    if (!isTauriRuntime()) {
      const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = defaultName;
      a.click();
      URL.revokeObjectURL(url);
      return true;
    }
    const target = await saveDialog({
      title: "导出工作计划与总结",
      defaultPath: defaultName,
      filters: [
        format === "md"
          ? { name: "Markdown 文档", extensions: ["md"] }
          : { name: "纯文本文档", extensions: ["txt"] },
      ],
    });
    if (!target) return false;
    await invoke("save_export_to_file", { filePath: target, content });
    return true;
  },

  async updateSettings(settings: AppSettings): Promise<AppSettings> {
    if (isTauriRuntime()) {
      return invoke<AppSettings>("update_settings", { settings });
    }
    const store = readLocalStore();
    store.settings = settings;
    writeLocalStore(store);
    return settings;
  },

  async pickDirectory(title: string): Promise<string | null> {
    if (!isTauriRuntime()) return null;
    const selected = await openDialog({
      directory: true,
      multiple: false,
      title,
    });
    return typeof selected === "string" ? selected : null;
  },

  async changeDataDir(newDir: string | null, migrate: boolean): Promise<string> {
    if (isTauriRuntime()) {
      return invoke<string>("change_data_dir", { newDir, migrate });
    }
    return "(浏览器预览模式)";
  },

  async openDataDir(): Promise<void> {
    if (isTauriRuntime()) {
      return invoke("open_data_dir");
    }
  },

  async toggleFloatingWindow(): Promise<boolean> {
    if (isTauriRuntime()) {
      return invoke<boolean>("toggle_floating_window");
    }
    return false;
  },

  async showMainWindow(): Promise<void> {
    if (isTauriRuntime()) {
      return invoke("show_main_window");
    }
  },

  async setFloatingAlwaysOnTop(alwaysOnTop: boolean): Promise<void> {
    if (isTauriRuntime()) {
      return invoke("set_floating_always_on_top", { alwaysOnTop });
    }
  },

  async notify(title: string, body: string): Promise<void> {
    if (!isTauriRuntime()) return;
    try {
      let granted = await isPermissionGranted();
      if (!granted) {
        const perm = await requestPermission();
        granted = perm === "granted";
      }
      if (granted) {
        sendNotification({ title, body });
      }
    } catch {
      // ignore notification errors gracefully
    }
  },

  async onDataChanged(cb: () => void): Promise<UnlistenFn> {
    if (isTauriRuntime()) {
      return listen("suixin://data-changed", () => cb());
    }
    const handler = () => cb();
    window.addEventListener("suixin-local-change", handler);
    return () => window.removeEventListener("suixin-local-change", handler);
  },
};
