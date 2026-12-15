import React, { useEffect, useMemo, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Maximize2,
  Pin,
  PinOff,
  Plus,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { api, isTauriRuntime } from "../services/api";
import type { StoreData } from "../types";
import {
  formatTimeRange,
  getFriendlyDateTitle,
  getTodayISO,
  isTaskOngoingNow,
  parseNaturalTimeFromInput,
  timeToMinutes,
} from "../utils/date";

export const FloatingWindow: React.FC = () => {
  const [store, setStore] = useState<StoreData | null>(null);
  const [tab, setTab] = useState<"today" | "memo">("today");
  const [quickInput, setQuickInput] = useState("");
  const [expandedTaskIds, setExpandedTaskIds] = useState<Set<string>>(new Set());
  const opacityTimerRef = useRef<number | null>(null);
  const today = getTodayISO();
  const dateInfo = getFriendlyDateTitle(today);

  const load = async () => {
    try {
      const snap = await api.getAllData();
      setStore(snap.data);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    document.documentElement.classList.add("floating-mode");
    void load();
    let unlisten: (() => void) | null = null;
    api.onDataChanged(() => void load()).then((fn) => {
      unlisten = fn;
    });
    return () => {
      document.documentElement.classList.remove("floating-mode");
      if (unlisten) unlisten();
    };
  }, []);

  const isDark = store?.settings.theme === "dark";
  useEffect(() => {
    document.documentElement.classList.toggle("dark", Boolean(isDark));
  }, [isDark]);

  const todayTasks = useMemo(() => {
    if (!store) return [];
    return store.tasks
      .filter((t) => t.date === today)
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        const am = timeToMinutes(a.startTime);
        const bm = timeToMinutes(b.startTime);
        if (am !== null && bm !== null && am !== bm) return am - bm;
        if (am !== null && bm === null) return -1;
        if (am === null && bm !== null) return 1;
        return a.sortOrder - b.sortOrder;
      });
  }, [store, today]);

  const activeMemos = useMemo(() => {
    if (!store) return [];
    return (store.memos ?? [])
      .filter((m) => !m.completed)
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [store]);

  const opacity = store?.settings.floatingOpacity ?? 0.94;
  const pinned = store?.settings.floatingAlwaysOnTop ?? true;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = quickInput.trim();
    if (!raw) return;
    if (tab === "memo") {
      await api.createMemo(raw, false);
    } else {
      const parsed = parseNaturalTimeFromInput(raw);
      await api.createTask({
        date: today,
        title: parsed.title,
        startTime: parsed.startTime,
        endTime: parsed.endTime,
      });
    }
    setQuickInput("");
  };

  const handleTogglePin = async () => {
    await api.setFloatingAlwaysOnTop(!pinned);
  };

  const handleHide = async () => {
    if (isTauriRuntime()) {
      await getCurrentWindow().hide();
    }
  };

  const doneCount = todayTasks.filter((t) => t.completed).length;

  return (
    <div
      className="flex h-screen w-screen flex-col overflow-hidden rounded-2xl border border-slate-300/80 shadow-xl backdrop-blur-md dark:border-slate-700/80"
      style={{
        backgroundColor: isDark
          ? `rgba(18, 24, 34, ${opacity})`
          : `rgba(255, 255, 255, ${opacity})`,
      }}
    >
      {/* Draggable Title Bar */}
      <div
        data-tauri-drag-region
        className="flex cursor-move items-center justify-between border-b border-slate-200/70 px-3.5 py-2.5 select-none dark:border-slate-800/80"
      >
        <div
          data-tauri-drag-region
          className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100"
        >
          <span className="h-2 w-2 rounded-full bg-sky-500" />
          <span data-tauri-drag-region>随心</span>
          <span
            data-tauri-drag-region
            className="font-normal text-slate-400 tabular-nums"
          >
            {dateInfo.main} · {doneCount}/{todayTasks.length}
          </span>
        </div>

        <div className="flex items-center gap-0.5">
          <button
            onClick={handleTogglePin}
            title={pinned ? "取消置顶" : "置顶窗口"}
            className={`flex h-6 w-6 items-center justify-center rounded-md transition ${
              pinned
                ? "text-sky-500 hover:bg-sky-500/15"
                : "text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
            }`}
          >
            {pinned ? <Pin className="h-3.5 w-3.5" /> : <PinOff className="h-3.5 w-3.5" />}
          </button>
          <button
            onClick={() => api.showMainWindow()}
            title="打开主窗口"
            className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={handleHide}
            title="隐藏悬浮窗"
            className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-500"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Mode switcher (Today vs Quick Memo) */}
      <div className="flex items-center gap-1 border-b border-slate-200/60 px-3 py-1.5 text-[11px] dark:border-slate-800/70">
        <button
          type="button"
          onClick={() => setTab("today")}
          className={`flex-1 rounded-md py-1 font-medium transition ${
            tab === "today"
              ? "bg-sky-500 text-white"
              : "text-slate-500 hover:bg-slate-100/80 dark:text-slate-400 dark:hover:bg-slate-800/60"
          }`}
        >
          今日计划 ({doneCount}/{todayTasks.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("memo")}
          className={`flex flex-1 items-center justify-center gap-1 rounded-md py-1 font-medium transition ${
            tab === "memo"
              ? "bg-amber-500 text-white"
              : "text-slate-500 hover:bg-slate-100/80 dark:text-slate-400 dark:hover:bg-slate-800/60"
          }`}
        >
          <Sparkles className="h-3 w-3" />
          随心记 ({activeMemos.length})
        </button>
      </div>

      {/* Compact Quick Input */}
      <form
        onSubmit={handleAdd}
        className="border-b border-slate-200/60 px-3 py-2 dark:border-slate-800/70"
      >
        <div className="flex items-center gap-1.5 rounded-lg bg-slate-100/80 px-2.5 py-1.5 dark:bg-slate-900/70">
          <Plus className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <input
            type="text"
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
            placeholder={
              tab === "memo"
                ? "快速添加一条随心记..."
                : "快速添加（支持 14:00-16:00 事件）"
            }
            className="min-w-0 flex-1 bg-transparent text-xs text-slate-800 outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        </div>
      </form>

      {/* Checklist */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2">
        {tab === "memo" ? (
          activeMemos.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-400 dark:text-slate-500">
              暂无待办随心记
            </div>
          ) : (
            <div className="space-y-1">
              {activeMemos.map((memo) => (
                <button
                  key={memo.id}
                  type="button"
                  onClick={() =>
                    api.updateMemo(memo.id, { completed: true })
                  }
                  className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-amber-50/70 dark:hover:bg-slate-800/60"
                >
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-slate-300 dark:border-slate-600" />
                  <span className="min-w-0 flex-1 text-xs leading-snug break-words text-slate-800 dark:text-slate-100">
                    {memo.pinned && (
                      <Star className="mr-1 inline h-3 w-3 -translate-y-[1px] fill-amber-400 text-amber-500" />
                    )}
                    {memo.content}
                  </span>
                </button>
              ))}
            </div>
          )
        ) : todayTasks.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-slate-400 dark:text-slate-500">
            今天暂无待办计划
          </div>
        ) : (
          <div className="space-y-1">
            {todayTasks.map((task) => {
              const range = formatTimeRange(task.startTime, task.endTime);
              const ongoing =
                !task.completed &&
                isTaskOngoingNow(task.date, task.startTime, task.endTime);
              const subs = task.subtasks ?? [];
              const subDone = subs.filter((s) => s.completed).length;
              const isExp = expandedTaskIds.has(task.id);
              return (
                <div
                  key={task.id}
                  className={`rounded-lg transition ${
                    ongoing
                      ? "bg-sky-500/12 ring-1 ring-sky-400/40"
                      : "hover:bg-slate-100/70 dark:hover:bg-slate-800/50"
                  }`}
                >
                  <div className="flex w-full items-start gap-2 px-2 py-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        api.updateTask({ id: task.id, completed: !task.completed })
                      }
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                        task.completed
                          ? "border-emerald-500 bg-emerald-500 text-white"
                          : "border-slate-300 dark:border-slate-600"
                      }`}
                    >
                      {task.completed && (
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      )}
                    </button>
                    <div
                      onClick={() =>
                        api.updateTask({ id: task.id, completed: !task.completed })
                      }
                      className="min-w-0 flex-1 cursor-pointer text-left"
                    >
                      {range && (
                        <span
                          className={`mr-1.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-medium tabular-nums ${
                            task.completed
                              ? "bg-slate-200/70 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
                              : ongoing
                                ? "bg-sky-500 text-white"
                                : "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                          }`}
                        >
                          {range}
                        </span>
                      )}
                      <span
                        className={`text-xs leading-snug break-words ${
                          task.completed
                            ? "text-slate-400 line-through dark:text-slate-500"
                            : "text-slate-800 dark:text-slate-100"
                        }`}
                      >
                        {task.title}
                      </span>
                    </div>
                    {subs.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedTaskIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(task.id)) next.delete(task.id);
                            else next.add(task.id);
                            return next;
                          })
                        }
                        className="mt-0.5 flex shrink-0 items-center gap-0.5 rounded-full bg-slate-200/70 px-1.5 py-0.5 text-[10px] text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300"
                      >
                        {isExp ? (
                          <ChevronDown className="h-2.5 w-2.5" />
                        ) : (
                          <ChevronRight className="h-2.5 w-2.5" />
                        )}
                        {subDone}/{subs.length}
                      </button>
                    )}
                  </div>
                  {subs.length > 0 && isExp && (
                    <div className="space-y-0.5 pr-2 pb-1.5 pl-7">
                      {subs.map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() =>
                            api.updateSubtask(task.id, sub.id, {
                              completed: !sub.completed,
                            })
                          }
                          className="flex w-full items-center gap-1.5 rounded px-1.5 py-0.5 text-left hover:bg-slate-200/50 dark:hover:bg-slate-800/70"
                        >
                          <span
                            className={`flex h-3 w-3 shrink-0 items-center justify-center rounded-full border ${
                              sub.completed
                                ? "border-emerald-500 bg-emerald-500 text-white"
                                : "border-slate-300 dark:border-slate-600"
                            }`}
                          >
                            {sub.completed && (
                              <Check className="h-2 w-2 stroke-[3]" />
                            )}
                          </span>
                          <span
                            className={`truncate text-[11px] ${
                              sub.completed
                                ? "text-slate-400 line-through"
                                : "text-slate-600 dark:text-slate-300"
                            }`}
                          >
                            {sub.title}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Tiny opacity bar footer */}
      <div className="flex items-center justify-between border-t border-slate-200/60 px-3 py-1.5 text-[10px] text-slate-400 dark:border-slate-800/70">
        <span>透明度</span>
        <input
          type="range"
          min={45}
          max={100}
          value={Math.round(opacity * 100)}
          onChange={(e) => {
            if (!store) return;
            const nextVal = Number(e.target.value) / 100;
            const nextSettings = { ...store.settings, floatingOpacity: nextVal };
            setStore({ ...store, settings: nextSettings });
            if (opacityTimerRef.current) {
              window.clearTimeout(opacityTimerRef.current);
            }
            opacityTimerRef.current = window.setTimeout(() => {
              void api.updateSettings(nextSettings);
            }, 150);
          }}
          className="w-24 accent-sky-500"
        />
      </div>
    </div>
  );
};
