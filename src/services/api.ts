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
  MemoItem,
  PomodoroSession,
  StoreData,
  StoreSnapshot,
  TaskItem,
  UpdateTaskInput,
} from "../types";
import { getTodayISO } from "../utils/date";

export function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    ("__TAURI_INTERNALS__" in window || "__TAURI__" in window)
  );
}

// Browser preview storage (LocalStorage + in-memory file blobs for live doc preview)
const LS_KEY = "suixin_preview_store_v1";
const BROWSER_FILES_KEY = "suixin_preview_files_v1";

interface BrowserStoredFile {
  kind: "text" | "markdown" | "image" | "external";
  content: string | null;
  objectUrl?: string;
}

const memoryBlobUrls = new Map<string, string>();

function readBrowserFiles(): Record<string, BrowserStoredFile> {
  try {
    const raw = localStorage.getItem(BROWSER_FILES_KEY);
    if (raw) return JSON.parse(raw) as Record<string, BrowserStoredFile>;
  } catch {
    // ignore
  }
  return {};
}

function writeBrowserFiles(files: Record<string, BrowserStoredFile>) {
  try {
    localStorage.setItem(BROWSER_FILES_KEY, JSON.stringify(files));
  } catch {
    // quota exceeded: still keep objectUrl in memory
  }
}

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
    sidebarOpen: true,
    taskPanelOpen: true,
    sidebarWidth: 248,
    summaryWidth: 400,
    attachmentsOpen: true,
    attachmentsHeight: 220,
    memoPanelOpen: true,
    memoPanelWidth: 256,
  };
}

function seedOnlineDemoStore(): StoreData {
  const today = getTodayISO();
  const now = new Date().toISOString();
  return {
    version: 1,
    tasks: [
      {
        id: "demo-task-1",
        date: today,
        title: "晨会同步本周项目进度",
        note: "对齐接口交付时间",
        startTime: "09:30",
        endTime: "10:30",
        remindBeforeMinutes: 5,
        reminded: true,
        completed: true,
        subtasks: [],
        sortOrder: 0,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "demo-task-2",
        date: today,
        title: "评审新版工作计划方案",
        note: "重点核对时间段与每日总结导出格式",
        startTime: "14:00",
        endTime: "16:00",
        remindBeforeMinutes: 15,
        reminded: false,
        completed: false,
        subtasks: [
          {
            id: "demo-sub-1",
            title: "梳理核心交互流程",
            completed: true,
            createdAt: now,
          },
          {
            id: "demo-sub-2",
            title: "确认归档文档预览体验",
            completed: false,
            createdAt: now,
          },
        ],
        sortOrder: 1,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "demo-task-3",
        date: today,
        title: "整理本周工作周报",
        note: "",
        startTime: null,
        endTime: null,
        remindBeforeMinutes: null,
        reminded: false,
        completed: false,
        subtasks: [],
        sortOrder: 2,
        createdAt: now,
        updatedAt: now,
      },
    ],
    memos: [
      {
        id: "demo-memo-1",
        content: "给合作方回复方案确认邮件",
        pinned: true,
        completed: false,
        completedDate: null,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "demo-memo-2",
        content: "备份项目资料到移动硬盘",
        pinned: false,
        completed: false,
        completedDate: null,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "demo-memo-3",
        content: "提交上月差旅报销单",
        pinned: false,
        completed: true,
        completedDate: today,
        completedAt: now,
        createdAt: now,
        updatedAt: now,
      },
    ],
    summaries: {
      [today]: {
        date: today,
        content:
          "### 今日进展\n- 完成晨会同步，明确本周排期\n- 推进新版方案评审，整理待确认项\n\n### 明日计划\n- 落实方案细节并完成周报导出",
        updatedAt: now,
      },
    },
    attachments: [],
    pomodoroSessions: [],
    settings: defaultSettings(),
  };
}

function readLocalStore(): StoreData {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoreData>;
      return {
        version: parsed.version ?? 1,
        tasks: (parsed.tasks ?? []).map((t) => ({
          ...t,
          subtasks: t.subtasks ?? [],
        })),
        memos: parsed.memos ?? [],
        summaries: parsed.summaries ?? {},
        attachments: parsed.attachments ?? [],
        pomodoroSessions: parsed.pomodoroSessions ?? [],
        settings: { ...defaultSettings(), ...(parsed.settings ?? {}) },
      };
    }
  } catch {
    // ignore
  }
  const seeded = seedOnlineDemoStore();
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(seeded));
  } catch {
    // ignore
  }
  return seeded;
}

function writeLocalStore(data: StoreData) {
  localStorage.setItem(LS_KEY, JSON.stringify(data));
  window.dispatchEvent(new Event("suixin-local-change"));
}

function pickBrowserFiles(): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.onchange = () => {
      resolve(Array.from(input.files ?? []));
    };
    input.click();
  });
}

function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function generateBrowserExportText(
  store: StoreData,
  params: {
    startDate: string;
    endDate: string;
    format: "md" | "txt";
    includeSummary: boolean;
    includeAttachments: boolean;
  }
): string {
  const isMd = params.format !== "txt";
  const dateSet = new Set<string>();
  for (const t of store.tasks) {
    if (t.date >= params.startDate && t.date <= params.endDate) dateSet.add(t.date);
  }
  for (const m of store.memos ?? []) {
    if (
      m.completed &&
      m.completedDate &&
      m.completedDate >= params.startDate &&
      m.completedDate <= params.endDate
    ) {
      dateSet.add(m.completedDate);
    }
  }
  if (params.includeSummary) {
    for (const d of Object.keys(store.summaries)) {
      if (d >= params.startDate && d <= params.endDate) dateSet.add(d);
    }
  }
  if (params.includeAttachments) {
    for (const a of store.attachments) {
      if (a.date >= params.startDate && a.date <= params.endDate) dateSet.add(a.date);
    }
  }
  const dates = Array.from(dateSet).sort();
  let out = isMd
    ? `# 随心工作计划与总结（${params.startDate} ~ ${params.endDate}）\n\n`
    : `随心工作计划与总结（${params.startDate} ~ ${params.endDate}）\n${"=".repeat(36)}\n\n`;

  if (dates.length === 0) {
    return out + "该时间段内暂无计划或总结记录。\n";
  }

  for (const date of dates) {
    out += isMd ? `## ${date}\n\n` : `【${date}】\n`;
    const dayTasks = store.tasks
      .filter((t) => t.date === date)
      .sort((a, b) => {
        if (a.startTime && b.startTime && a.startTime !== b.startTime) {
          return a.startTime.localeCompare(b.startTime);
        }
        if (a.startTime && !b.startTime) return -1;
        if (!a.startTime && b.startTime) return 1;
        return a.sortOrder - b.sortOrder;
      });
    if (dayTasks.length > 0) {
      out += isMd ? "### 工作计划\n" : "工作计划：\n";
      for (const t of dayTasks) {
        const mark = t.completed ? "[x]" : "[ ]";
        const timePart = t.startTime
          ? t.endTime
            ? `[${t.startTime}-${t.endTime}] `
            : `[${t.startTime}] `
          : "";
        out += isMd ? `- ${mark} ${timePart}${t.title}\n` : `  ${mark} ${timePart}${t.title}\n`;
        if (t.note) out += `    备注：${t.note}\n`;
        for (const sub of t.subtasks ?? []) {
          const sm = sub.completed ? "[x]" : "[ ]";
          out += isMd ? `  - ${sm} ${sub.title}\n` : `    ${sm} ${sub.title}\n`;
        }
      }
      out += "\n";
    }
    const dayDoneMemos = (store.memos ?? []).filter(
      (m) => m.completed && m.completedDate === date
    );
    if (dayDoneMemos.length > 0) {
      out += isMd ? "### 随心记（当日完成）\n" : "随心记（当日完成）：\n";
      for (const m of dayDoneMemos) {
        out += isMd ? `- [x] ${m.content}\n` : `  [x] ${m.content}\n`;
      }
      out += "\n";
    }
    if (params.includeSummary) {
      const s = store.summaries[date];
      if (s?.content.trim()) {
        out += isMd ? "### 每日总结\n" : "每日总结：\n";
        out += `${s.content.trim()}\n\n`;
      }
    }
    if (params.includeAttachments) {
      const atts = store.attachments.filter((a) => a.date === date);
      if (atts.length > 0) {
        out += isMd ? "### 归档文档\n" : "归档文档：\n";
        for (const a of atts) {
          out += `- ${a.originalName} (${a.storedRelPath})\n`;
        }
        out += "\n";
      }
    }
  }
  return out;
}

export const api = {
  async getAllData(): Promise<StoreSnapshot> {
    if (isTauriRuntime()) {
      return invoke<StoreSnapshot>("get_all_data");
    }
    return { data: readLocalStore(), dataDir: "(在线预览模式 · 浏览器本地存储)" };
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
      subtasks: [],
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

  async addSubtask(taskId: string, title: string): Promise<TaskItem> {
    if (isTauriRuntime()) {
      return invoke<TaskItem>("add_subtask", { taskId, title });
    }
    const store = readLocalStore();
    const task = store.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error("未找到父任务");
    task.subtasks = task.subtasks ?? [];
    task.subtasks.push({
      id: crypto.randomUUID(),
      title: title.trim(),
      completed: false,
      createdAt: new Date().toISOString(),
    });
    writeLocalStore(store);
    return task;
  },

  async updateSubtask(
    taskId: string,
    subtaskId: string,
    patch: { title?: string; completed?: boolean }
  ): Promise<TaskItem> {
    if (isTauriRuntime()) {
      return invoke<TaskItem>("update_subtask", {
        taskId,
        subtaskId,
        title: patch.title ?? null,
        completed: patch.completed ?? null,
      });
    }
    const store = readLocalStore();
    const task = store.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error("未找到父任务");
    const sub = (task.subtasks ?? []).find((s) => s.id === subtaskId);
    if (!sub) throw new Error("未找到子任务");
    if (patch.title !== undefined) sub.title = patch.title.trim();
    if (patch.completed !== undefined) sub.completed = patch.completed;
    writeLocalStore(store);
    return task;
  },

  async deleteSubtask(taskId: string, subtaskId: string): Promise<TaskItem> {
    if (isTauriRuntime()) {
      return invoke<TaskItem>("delete_subtask", { taskId, subtaskId });
    }
    const store = readLocalStore();
    const task = store.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error("未找到父任务");
    task.subtasks = (task.subtasks ?? []).filter((s) => s.id !== subtaskId);
    writeLocalStore(store);
    return task;
  },

  async createMemo(content: string, pinned = false): Promise<MemoItem> {
    if (isTauriRuntime()) {
      return invoke<MemoItem>("create_memo", { content, pinned });
    }
    const store = readLocalStore();
    const ts = new Date().toISOString();
    const item: MemoItem = {
      id: crypto.randomUUID(),
      content: content.trim(),
      pinned,
      completed: false,
      completedDate: null,
      completedAt: null,
      createdAt: ts,
      updatedAt: ts,
    };
    store.memos = store.memos ?? [];
    store.memos.push(item);
    writeLocalStore(store);
    return item;
  },

  async updateMemo(
    id: string,
    patch: { content?: string; pinned?: boolean; completed?: boolean }
  ): Promise<MemoItem> {
    if (isTauriRuntime()) {
      return invoke<MemoItem>("update_memo", {
        id,
        content: patch.content ?? null,
        pinned: patch.pinned ?? null,
        completed: patch.completed ?? null,
      });
    }
    const store = readLocalStore();
    const memo = (store.memos ?? []).find((m) => m.id === id);
    if (!memo) throw new Error("未找到该随心记");
    if (patch.content !== undefined) memo.content = patch.content.trim();
    if (patch.pinned !== undefined) memo.pinned = patch.pinned;
    if (patch.completed !== undefined) {
      memo.completed = patch.completed;
      if (patch.completed) {
        memo.completedDate = getTodayISO();
        memo.completedAt = new Date().toISOString();
      } else {
        memo.completedDate = null;
        memo.completedAt = null;
      }
    }
    memo.updatedAt = new Date().toISOString();
    writeLocalStore(store);
    return memo;
  },

  async deleteMemo(id: string): Promise<void> {
    if (isTauriRuntime()) {
      return invoke("delete_memo", { id });
    }
    const store = readLocalStore();
    store.memos = (store.memos ?? []).filter((m) => m.id !== id);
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

  async pickAndAddAttachments(date: string): Promise<AttachmentItem[]> {
    if (isTauriRuntime()) {
      const selected = await openDialog({
        multiple: true,
        title: "选择要提交归档的总结文档",
      });
      if (!selected) return [];
      const paths = Array.isArray(selected) ? selected : [selected];
      return invoke<AttachmentItem[]>("add_attachments", { date, sourcePaths: paths });
    }
    const files = await pickBrowserFiles();
    return api.addBrowserFiles(date, files);
  },

  async addBrowserFiles(date: string, files: File[]): Promise<AttachmentItem[]> {
    if (files.length === 0) return [];
    const store = readLocalStore();
    const storedFiles = readBrowserFiles();
    const added: AttachmentItem[] = [];

    for (const file of files) {
      const id = crypto.randomUUID();
      const ext = (file.name.split(".").pop() ?? "").toLowerCase();
      const item: AttachmentItem = {
        id,
        date,
        originalName: file.name,
        storedRelPath: `browser-preview/${date}/${file.name}`,
        fileSize: file.size,
        mimeType: file.type || "application/octet-stream",
        extension: ext,
        createdAt: new Date().toISOString(),
      };
      store.attachments.push(item);
      added.push(item);

      const url = URL.createObjectURL(file);
      memoryBlobUrls.set(id, url);

      if (["md", "markdown", "txt", "json", "csv", "log"].includes(ext) && file.size <= 512 * 1024) {
        const text = await file.text();
        storedFiles[id] = {
          kind: ext === "md" || ext === "markdown" ? "markdown" : "text",
          content: text,
        };
      } else if (["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(ext) && file.size <= 3 * 1024 * 1024) {
        const dataUrl = await readFileAsDataURL(file);
        storedFiles[id] = { kind: "image", content: dataUrl };
      } else {
        storedFiles[id] = { kind: "external", content: null };
      }
    }

    writeBrowserFiles(storedFiles);
    writeLocalStore(store);
    return added;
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
    const files = readBrowserFiles();
    delete files[id];
    writeBrowserFiles(files);
    memoryBlobUrls.delete(id);
    writeLocalStore(store);
  },

  async readAttachmentPreview(id: string): Promise<AttachmentPreview> {
    if (isTauriRuntime()) {
      return invoke<AttachmentPreview>("read_attachment_preview", { id });
    }
    const files = readBrowserFiles();
    const entry = files[id];
    if (entry) {
      return {
        kind: entry.kind,
        content: entry.content,
        fullPath: "(在线预览模式)",
        truncated: false,
      };
    }
    return { kind: "external", content: null, fullPath: "(在线预览模式)", truncated: false };
  },

  async openAttachmentExternal(id: string): Promise<void> {
    if (isTauriRuntime()) {
      return invoke("open_attachment_external", { id });
    }
    const url = memoryBlobUrls.get(id);
    if (url) {
      window.open(url, "_blank");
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
    return generateBrowserExportText(readLocalStore(), params);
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
    return "(在线预览模式 · 浏览器本地存储)";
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
    const url = new URL("?mode=floating", window.location.href).toString();
    window.open(url, "suixin-floating", "width=340,height=480");
    return true;
  },

  async showMainWindow(): Promise<void> {
    if (isTauriRuntime()) {
      return invoke("show_main_window");
    }
    window.focus();
  },

  async setFloatingAlwaysOnTop(alwaysOnTop: boolean): Promise<void> {
    if (isTauriRuntime()) {
      return invoke("set_floating_always_on_top", { alwaysOnTop });
    }
    const store = readLocalStore();
    store.settings.floatingAlwaysOnTop = alwaysOnTop;
    writeLocalStore(store);
  },

  async notify(title: string, body: string): Promise<void> {
    if (!isTauriRuntime()) {
      if ("Notification" in window && Notification.permission === "granted") {
        new Notification(title, { body });
      }
      return;
    }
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
      // ignore
    }
  },

  async onDataChanged(cb: () => void): Promise<UnlistenFn> {
    if (isTauriRuntime()) {
      return listen("suixin://data-changed", () => cb());
    }
    const localHandler = () => cb();
    const storageHandler = (e: StorageEvent) => {
      if (e.key === LS_KEY) cb();
    };
    window.addEventListener("suixin-local-change", localHandler);
    window.addEventListener("storage", storageHandler);
    return () => {
      window.removeEventListener("suixin-local-change", localHandler);
      window.removeEventListener("storage", storageHandler);
    };
  },
};
