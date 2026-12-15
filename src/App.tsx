import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { api, isTauriRuntime } from "./services/api";
import type {
  AppSettings,
  AttachmentItem,
  CreateTaskInput,
  MainView,
  StoreData,
  TaskItem,
  UpdateTaskInput,
} from "./types";
import { getTodayISO, parseISODate, shiftYearMonth } from "./utils/date";
import { Sidebar } from "./components/Sidebar";
import { TaskPanel } from "./components/TaskPanel";
import { SummaryPanel } from "./components/SummaryPanel";
import { MemoPanel } from "./components/MemoPanel";
import { MonthOverview } from "./components/MonthOverview";
import { PomodoroView, type TimerMode } from "./components/PomodoroView";
import { ExportSettingsView } from "./components/ExportSettingsView";
import { FloatingWindow } from "./components/FloatingWindow";
import { PreviewModal } from "./components/PreviewModal";
import { SearchModal } from "./components/SearchModal";
import { ResizeHandle } from "./components/ResizeHandle";

function playGentleChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.48);
    });
  } catch {
    // AudioContext blocked or unavailable
  }
}

export const App: React.FC = () => {
  const isFloating = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("mode") === "floating";
  }, []);

  if (isFloating) {
    return <FloatingWindow />;
  }

  return <MainApp />;
};

const MainApp: React.FC = () => {
  const today = getTodayISO();
  const initDate = parseISODate(today);

  const [store, setStore] = useState<StoreData | null>(null);
  const [dataDir, setDataDir] = useState("");
  const [dataRevision, setDataRevision] = useState(0);
  const [activeView, setActiveView] = useState<MainView>("today");
  const [selectedDate, setSelectedDate] = useState(today);
  const [calendarMonth, setCalendarMonth] = useState({
    year: initDate.getFullYear(),
    month: initDate.getMonth(),
  });
  const [searchOpen, setSearchOpen] = useState(false);
  const [previewAttachment, setPreviewAttachment] =
    useState<AttachmentItem | null>(null);
  const [isDraggingFileOver, setIsDraggingFileOver] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Live draggable panel dimensions (synced to settings on drag end)
  const [sidebarWidth, setSidebarWidth] = useState(248);
  const [summaryWidth, setSummaryWidth] = useState(400);
  const [attachmentsHeight, setAttachmentsHeight] = useState(220);
  const [memoPanelHeight, setMemoPanelHeight] = useState(210);
  const sidebarWidthRef = useRef(sidebarWidth);
  const summaryWidthRef = useRef(summaryWidth);
  const attachmentsHeightRef = useRef(attachmentsHeight);
  const memoPanelHeightRef = useRef(memoPanelHeight);
  sidebarWidthRef.current = sidebarWidth;
  summaryWidthRef.current = summaryWidth;
  attachmentsHeightRef.current = attachmentsHeight;
  memoPanelHeightRef.current = memoPanelHeight;

  // Persistent Pomodoro / Countdown state
  const [timerMode, setTimerMode] = useState<TimerMode>("pomodoro");
  const [customMinutes, setCustomMinutes] = useState(30);
  const [remainingSeconds, setRemainingSeconds] = useState(25 * 60);
  const [totalSeconds, setTotalSeconds] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [linkedTaskId, setLinkedTaskId] = useState<string | null>(null);

  const selectedDateRef = useRef(selectedDate);
  selectedDateRef.current = selectedDate;

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const snap = await api.getAllData();
      setStore(snap.data);
      setDataDir(snap.dataDir);
      setDataRevision((v) => v + 1);
      setSidebarWidth(snap.data.settings.sidebarWidth ?? 248);
      setSummaryWidth(snap.data.settings.summaryWidth ?? 400);
      setAttachmentsHeight(snap.data.settings.attachmentsHeight ?? 220);
      setMemoPanelHeight(snap.data.settings.memoPanelHeight ?? 210);
    } catch (err) {
      showToast(`加载数据失败: ${String(err)}`);
    }
  }, [showToast]);

  useEffect(() => {
    void loadAll();
    let unlisten: (() => void) | null = null;
    api.onDataChanged(() => void loadAll()).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, [loadAll]);

  // Apply light/dark theme class
  useEffect(() => {
    const isDark = store?.settings.theme === "dark";
    document.documentElement.classList.toggle("dark", Boolean(isDark));
  }, [store?.settings.theme]);

  // Global Ctrl+K shortcut for search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Native OS drag-and-drop (Tauri) OR HTML5 drag-and-drop (browser preview)
  useEffect(() => {
    if (isTauriRuntime()) {
      let unlisten: (() => void) | null = null;
      getCurrentWebview()
        .onDragDropEvent(async (event) => {
          if (event.payload.type === "enter" || event.payload.type === "over") {
            setIsDraggingFileOver(true);
          } else if (event.payload.type === "leave") {
            setIsDraggingFileOver(false);
          } else if (event.payload.type === "drop") {
            setIsDraggingFileOver(false);
            const paths = event.payload.paths;
            if (paths && paths.length > 0) {
              try {
                const targetDate = selectedDateRef.current;
                const added = await api.addAttachments(targetDate, paths);
                if (added.length > 0) {
                  showToast(`已归档 ${added.length} 份文档到 ${targetDate}`);
                  setActiveView("today");
                }
              } catch (err) {
                showToast(`文档归档失败: ${String(err)}`);
              }
            }
          }
        })
        .then((fn) => {
          unlisten = fn;
        })
        .catch(() => {});
      return () => {
        if (unlisten) unlisten();
      };
    }

    // Browser preview drag-and-drop fallback
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) {
        e.preventDefault();
        setIsDraggingFileOver(true);
      }
    };
    const onDragLeave = (e: DragEvent) => {
      if (e.relatedTarget === null) setIsDraggingFileOver(false);
    };
    const onDrop = async (e: DragEvent) => {
      if (!e.dataTransfer?.files || e.dataTransfer.files.length === 0) return;
      e.preventDefault();
      setIsDraggingFileOver(false);
      const targetDate = selectedDateRef.current;
      const added = await api.addBrowserFiles(
        targetDate,
        Array.from(e.dataTransfer.files)
      );
      if (added.length > 0) {
        showToast(`已提交 ${added.length} 份预览文档到 ${targetDate}`);
        setActiveView("today");
      }
    };
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [showToast]);

  // Sync timer defaults when settings change while timer is idle & untouched
  const pomoMinutesSetting = store?.settings.pomodoroMinutes ?? 25;
  const breakMinutesSetting = store?.settings.breakMinutes ?? 5;

  const getModeDurationSeconds = useCallback(
    (mode: TimerMode, customM: number) => {
      if (mode === "pomodoro") return pomoMinutesSetting * 60;
      if (mode === "break") return breakMinutesSetting * 60;
      return customM * 60;
    },
    [pomoMinutesSetting, breakMinutesSetting]
  );

  useEffect(() => {
    if (!timerRunning && remainingSeconds === totalSeconds) {
      const nextDur = getModeDurationSeconds(timerMode, customMinutes);
      if (nextDur !== totalSeconds) {
        setTotalSeconds(nextDur);
        setRemainingSeconds(nextDur);
      }
    }
  }, [
    timerMode,
    customMinutes,
    timerRunning,
    remainingSeconds,
    totalSeconds,
    getModeDurationSeconds,
  ]);

  // Tick timer
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setTimerRunning(false);
          playGentleChime();
          const minsDone = Math.max(1, Math.round(totalSeconds / 60));
          const linked = store?.tasks.find((t) => t.id === linkedTaskId);
          if (timerMode !== "break") {
            void api.logPomodoroSession({
              date: getTodayISO(),
              taskId: linked?.id ?? null,
              taskTitle: linked?.title ?? null,
              mode: timerMode,
              durationMinutes: minsDone,
            });
          }
          const notifyMsg =
            timerMode === "break"
              ? "休息时间结束，准备进入下一轮专注吧"
              : linked
                ? `已完成「${linked.title}」的 ${minsDone} 分钟专注！`
                : `已完成 ${minsDone} 分钟专注计时！`;
          void api.notify("随心 · 计时结束", notifyMsg);
          showToast(notifyMsg);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [
    timerRunning,
    timerMode,
    totalSeconds,
    linkedTaskId,
    store?.tasks,
    showToast,
  ]);

  const handleSelectTimerMode = (nextMode: TimerMode) => {
    setTimerRunning(false);
    setTimerMode(nextMode);
    const dur = getModeDurationSeconds(nextMode, customMinutes);
    setTotalSeconds(dur);
    setRemainingSeconds(dur);
  };

  const handleChangeCustomMinutes = (m: number) => {
    setCustomMinutes(m);
    if (timerMode === "countdown" && !timerRunning) {
      setTotalSeconds(m * 60);
      setRemainingSeconds(m * 60);
    }
  };

  const handleResetTimer = () => {
    setTimerRunning(false);
    const dur = getModeDurationSeconds(timerMode, customMinutes);
    setTotalSeconds(dur);
    setRemainingSeconds(dur);
  };

  const pomodoroBadge = useMemo(() => {
    if (!timerRunning && remainingSeconds === totalSeconds) return null;
    const m = String(Math.floor(remainingSeconds / 60)).padStart(2, "0");
    const s = String(remainingSeconds % 60).padStart(2, "0");
    return { running: timerRunning, display: `${m}:${s}` };
  }, [timerRunning, remainingSeconds, totalSeconds]);

  const jumpToDate = (date: string) => {
    setSelectedDate(date);
    const d = parseISODate(date);
    setCalendarMonth({ year: d.getFullYear(), month: d.getMonth() });
    setActiveView("today");
  };

  if (!store) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-white text-xs text-slate-400 dark:bg-[#0F141C]">
        正在加载随心...
      </div>
    );
  }

  const updateSettings = async (next: AppSettings) => {
    const saved = await api.updateSettings(next);
    setStore((prev) => (prev ? { ...prev, settings: saved } : prev));
  };

  const sidebarOpen = store.settings.sidebarOpen ?? true;
  const taskPanelOpen = store.settings.taskPanelOpen ?? true;
  const summaryPanelOpen = store.settings.summaryPanelOpen ?? true;
  const attachmentsOpen = store.settings.attachmentsOpen ?? true;
  const memoPanelOpen = store.settings.memoPanelOpen ?? true;
  const memos = store.memos ?? [];

  const handleUpdateMemo = async (
    id: string,
    patch: { content?: string; pinned?: boolean; completed?: boolean }
  ) => {
    const target = memos.find((m) => m.id === id);
    await api.updateMemo(id, patch);
    if (patch.completed === true) {
      showToast(
        `已完成「${target?.content ?? "随心记"}」，已按天归档至 ${getTodayISO()}`
      );
    } else if (patch.completed === false) {
      showToast("已恢复回随心记待办面板");
    }
  };

  const handlePromoteMemoToTask = async (
    memo: { id: string; content: string },
    date: string
  ) => {
    await api.createTask({ date, title: memo.content });
    await api.deleteMemo(memo.id);
    showToast(`已转入 ${date} 的日计划`);
  };

  const dayTasks = store.tasks.filter((t) => t.date === selectedDate);
  const todayTasks = store.tasks.filter((t) => t.date === today);
  const dayAttachments = store.attachments.filter((a) => a.date === selectedDate);

  return (
    <div className="relative flex h-screen w-screen overflow-hidden bg-white text-slate-900 dark:bg-[#0F141C] dark:text-slate-100">
      {/* Pane 1: Left Sidebar (collapsible + draggable width) */}
      <Sidebar
        collapsed={!sidebarOpen}
        width={sidebarWidth}
        onToggleCollapse={() =>
          void updateSettings({ ...store.settings, sidebarOpen: !sidebarOpen })
        }
        activeView={activeView}
        onSelectView={setActiveView}
        selectedDate={selectedDate}
        onSelectDate={(d) => {
          setSelectedDate(d);
          const parsed = parseISODate(d);
          setCalendarMonth({ year: parsed.getFullYear(), month: parsed.getMonth() });
        }}
        calendarMonth={calendarMonth}
        onChangeCalendarMonth={(year, month) => setCalendarMonth({ year, month })}
        onShiftCalendarMonth={(delta) =>
          setCalendarMonth((prev) => shiftYearMonth(prev.year, prev.month, delta))
        }
        tasks={store.tasks}
        memos={memos}
        summaries={store.summaries}
        attachments={store.attachments}
        theme={store.settings.theme}
        onToggleTheme={() =>
          void updateSettings({
            ...store.settings,
            theme: store.settings.theme === "dark" ? "light" : "dark",
          })
        }
        onToggleFloating={() => void api.toggleFloatingWindow()}
        onOpenSearch={() => setSearchOpen(true)}
        pomodoroBadge={pomodoroBadge}
      />

      {sidebarOpen && (
        <ResizeHandle
          direction="horizontal"
          onDelta={(delta) =>
            setSidebarWidth((w) => Math.max(190, Math.min(380, w + delta)))
          }
          onDragEnd={() =>
            void updateSettings({
              ...store.settings,
              sidebarWidth: sidebarWidthRef.current,
            })
          }
          onReset={() => {
            setSidebarWidth(248);
            void updateSettings({ ...store.settings, sidebarWidth: 248 });
          }}
          title="左右拖动调整侧边栏宽度（双击恢复默认）"
        />
      )}

      {/* Main Content Area */}
      <main className="flex min-w-0 flex-1 overflow-hidden">
        {activeView === "today" && (
          <>
            {/* Pane 2: Center Column (Day Plan + Independent Persistent Quick Memo Dock) */}
            {taskPanelOpen ? (
              <div className="flex h-full min-w-[280px] flex-1 flex-col overflow-hidden">
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                  <TaskPanel
                    selectedDate={selectedDate}
                    onSelectDate={(d) => {
                      setSelectedDate(d);
                      const parsed = parseISODate(d);
                      setCalendarMonth({
                        year: parsed.getFullYear(),
                        month: parsed.getMonth(),
                      });
                    }}
                    tasks={store.tasks}
                    summaries={store.summaries}
                    attachments={store.attachments}
                    summaryPanelOpen={summaryPanelOpen}
                    onToggleSummaryPanel={() =>
                      void updateSettings({
                        ...store.settings,
                        summaryPanelOpen: !summaryPanelOpen,
                        taskPanelOpen: true,
                      })
                    }
                    onCreateTask={async (input: CreateTaskInput) => {
                      await api.createTask(input);
                    }}
                    onUpdateTask={async (input: UpdateTaskInput) => {
                      await api.updateTask(input);
                    }}
                    onDeleteTask={async (id: string) => {
                      await api.deleteTask(id);
                    }}
                    onAddSubtask={async (taskId, title) => {
                      await api.addSubtask(taskId, title);
                    }}
                    onUpdateSubtask={async (taskId, subtaskId, patch) => {
                      await api.updateSubtask(taskId, subtaskId, patch);
                    }}
                    onDeleteSubtask={async (taskId, subtaskId) => {
                      await api.deleteSubtask(taskId, subtaskId);
                    }}
                    onReorderTasks={async (date, orderedIds) => {
                      await api.reorderTasks(date, orderedIds);
                    }}
                    onPostponeUnfinished={async (fromDate, toDate) => {
                      const count = await api.postponeUnfinishedTasks(
                        fromDate,
                        toDate
                      );
                      if (count > 0) {
                        showToast(`已将 ${count} 项未完成计划顺延至 ${toDate}`);
                      }
                    }}
                    onFocusTaskInPomodoro={(task: TaskItem) => {
                      setLinkedTaskId(task.id);
                      setTimerMode("pomodoro");
                      if (!timerRunning) {
                        const dur = pomoMinutesSetting * 60;
                        setTotalSeconds(dur);
                        setRemainingSeconds(dur);
                      }
                      setActiveView("pomodoro");
                    }}
                  />
                </div>

                {memoPanelOpen && (
                  <ResizeHandle
                    direction="vertical"
                    onDelta={(delta) =>
                      setMemoPanelHeight((h) =>
                        Math.max(110, Math.min(440, h - delta))
                      )
                    }
                    onDragEnd={() =>
                      void updateSettings({
                        ...store.settings,
                        memoPanelHeight: memoPanelHeightRef.current,
                      })
                    }
                    onReset={() => {
                      setMemoPanelHeight(210);
                      void updateSettings({
                        ...store.settings,
                        memoPanelHeight: 210,
                      });
                    }}
                    title="上下拖动调整随心记板块高度（双击恢复默认）"
                  />
                )}

                <MemoPanel
                  variant="dock"
                  memos={memos}
                  selectedDate={selectedDate}
                  open={memoPanelOpen}
                  height={memoPanelHeight}
                  onToggleOpen={() =>
                    void updateSettings({
                      ...store.settings,
                      memoPanelOpen: !memoPanelOpen,
                    })
                  }
                  onExpandToPage={() => setActiveView("memo")}
                  onCreateMemo={async (content, pinned) => {
                    await api.createMemo(content, pinned);
                  }}
                  onUpdateMemo={handleUpdateMemo}
                  onDeleteMemo={async (id) => {
                    await api.deleteMemo(id);
                  }}
                  onPromoteToDayTask={handlePromoteMemoToTask}
                />
              </div>
            ) : (
              /* Collapsed edge tab for Center Task Panel */
              <button
                type="button"
                onClick={() =>
                  void updateSettings({ ...store.settings, taskPanelOpen: true })
                }
                title="展开日计划面板"
                className="flex h-full w-9 shrink-0 flex-col items-center justify-center gap-2 border-r border-slate-200/80 bg-slate-50/80 text-slate-400 transition hover:bg-sky-50/70 hover:text-sky-600 dark:border-slate-800/80 dark:bg-[#10151E] dark:hover:bg-sky-500/10 dark:hover:text-sky-300"
              >
                <ChevronRight className="h-4 w-4" />
                <span className="text-[11px] font-medium tracking-widest [writing-mode:vertical-rl]">
                  展开日计划
                </span>
              </button>
            )}

            {/* Resizable Divider between Pane 2 and Pane 3 */}
            {taskPanelOpen && summaryPanelOpen && (
              <ResizeHandle
                direction="horizontal"
                onDelta={(delta) =>
                  setSummaryWidth((w) => Math.max(260, Math.min(760, w - delta)))
                }
                onDragEnd={() =>
                  void updateSettings({
                    ...store.settings,
                    summaryWidth: summaryWidthRef.current,
                  })
                }
                onReset={() => {
                  setSummaryWidth(400);
                  void updateSettings({ ...store.settings, summaryWidth: 400 });
                }}
                title="左右拖动调整计划栏与总结栏宽度（双击恢复默认）"
              />
            )}

            {/* Pane 3: Right Daily Summary & Document Panel (collapsible + draggable) */}
            {summaryPanelOpen ? (
              <SummaryPanel
                selectedDate={selectedDate}
                width={summaryWidth}
                expandedFull={!taskPanelOpen}
                attachmentsOpen={attachmentsOpen}
                attachmentsHeight={attachmentsHeight}
                onToggleExpandFull={() =>
                  void updateSettings({
                    ...store.settings,
                    taskPanelOpen: !taskPanelOpen,
                    summaryPanelOpen: true,
                  })
                }
                onCollapseSelf={() =>
                  void updateSettings({
                    ...store.settings,
                    summaryPanelOpen: false,
                    taskPanelOpen: true,
                  })
                }
                onToggleAttachmentsOpen={() =>
                  void updateSettings({
                    ...store.settings,
                    attachmentsOpen: !attachmentsOpen,
                  })
                }
                onResizeAttachmentsHeight={(delta) =>
                  setAttachmentsHeight((h) =>
                    Math.max(110, Math.min(420, h + delta))
                  )
                }
                onCommitAttachmentsHeight={() =>
                  void updateSettings({
                    ...store.settings,
                    attachmentsHeight: attachmentsHeightRef.current,
                  })
                }
                onResetAttachmentsHeight={() => {
                  setAttachmentsHeight(220);
                  void updateSettings({
                    ...store.settings,
                    attachmentsHeight: 220,
                  });
                }}
                summary={store.summaries[selectedDate]}
                dayTasks={dayTasks}
                attachments={dayAttachments}
                isDraggingFileOver={isDraggingFileOver}
                onSaveSummary={async (date, content) => {
                  await api.saveDailySummary(date, content);
                }}
                onPickAndUploadDocs={async (date) => {
                  const added = await api.pickAndAddAttachments(date);
                  if (added.length > 0) {
                    showToast(`已提交并归档 ${added.length} 份文档`);
                  }
                }}
                onPreviewAttachment={(att) => setPreviewAttachment(att)}
                onOpenAttachmentExternal={async (id) => {
                  try {
                    await api.openAttachmentExternal(id);
                  } catch (err) {
                    showToast(`打开失败: ${String(err)}`);
                  }
                }}
                onRevealAttachment={async (id) => {
                  try {
                    await api.revealAttachmentInFolder(id);
                  } catch (err) {
                    showToast(`定位文件失败: ${String(err)}`);
                  }
                }}
                onDeleteAttachment={async (id) => {
                  await api.deleteAttachment(id);
                  showToast("已移除归档文档");
                }}
              />
            ) : (
              /* Collapsed edge tab for Right Summary Panel */
              <button
                type="button"
                onClick={() =>
                  void updateSettings({
                    ...store.settings,
                    summaryPanelOpen: true,
                  })
                }
                title="展开每日总结与文档面板"
                className="flex h-full w-9 shrink-0 flex-col items-center justify-center gap-2 border-l border-slate-200/80 bg-[#FAFBFC] text-slate-400 transition hover:bg-sky-50/70 hover:text-sky-600 dark:border-slate-800/80 dark:bg-[#11161F] dark:hover:bg-sky-500/10 dark:hover:text-sky-300"
              >
                <ChevronLeft className="h-4 w-4" />
                <span className="text-[11px] font-medium tracking-widest [writing-mode:vertical-rl]">
                  每日总结
                </span>
                {dayAttachments.length > 0 && (
                  <span className="rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-600 tabular-nums dark:text-sky-300">
                    {dayAttachments.length}
                  </span>
                )}
              </button>
            )}
          </>
        )}

        {activeView === "memo" && (
          <MemoPanel
            variant="page"
            memos={memos}
            selectedDate={selectedDate}
            onCreateMemo={async (content, pinned) => {
              await api.createMemo(content, pinned);
            }}
            onUpdateMemo={handleUpdateMemo}
            onDeleteMemo={async (id) => {
              await api.deleteMemo(id);
            }}
            onPromoteToDayTask={handlePromoteMemoToTask}
          />
        )}

        {activeView === "month" && (
          <MonthOverview
            calendarMonth={calendarMonth}
            onChangeCalendarMonth={(year, month) =>
              setCalendarMonth({ year, month })
            }
            tasks={store.tasks}
            summaries={store.summaries}
            attachments={store.attachments}
            onJumpToDate={jumpToDate}
            onToggleTask={async (task) => {
              await api.updateTask({ id: task.id, completed: !task.completed });
            }}
            onBatchComplete={async (ids, completed) => {
              await api.batchUpdateTasks(ids, completed);
              showToast(
                completed
                  ? `已批量标记 ${ids.length} 项完成`
                  : `已批量恢复 ${ids.length} 项未完成`
              );
            }}
            onBatchDelete={async (ids) => {
              await api.batchDeleteTasks(ids);
              showToast(`已批量删除 ${ids.length} 项任务`);
            }}
          />
        )}

        {activeView === "pomodoro" && (
          <PomodoroView
            controller={{
              mode: timerMode,
              totalSeconds,
              remainingSeconds,
              running: timerRunning,
              customMinutes,
              linkedTaskId,
              setMode: handleSelectTimerMode,
              setCustomMinutes: handleChangeCustomMinutes,
              setLinkedTaskId,
              toggleRunning: () => {
                if (remainingSeconds <= 0) {
                  const dur = getModeDurationSeconds(timerMode, customMinutes);
                  setTotalSeconds(dur);
                  setRemainingSeconds(dur);
                }
                setTimerRunning((v) => !v);
              },
              reset: handleResetTimer,
            }}
            todayTasks={todayTasks}
            sessions={store.pomodoroSessions}
            onCompleteLinkedTask={async (taskId) => {
              await api.updateTask({ id: taskId, completed: true });
              setLinkedTaskId(null);
              showToast("已勾选完成该任务");
            }}
          />
        )}

        {activeView === "export" && (
          <ExportSettingsView
            settings={store.settings}
            dataDir={dataDir}
            dataRevision={dataRevision}
            onUpdateSettings={updateSettings}
            onDataDirChanged={loadAll}
            onToggleFloating={() => void api.toggleFloatingWindow()}
            onNotifyToast={showToast}
          />
        )}
      </main>

      {/* Dragging overlay when dragging files from Explorer */}
      {isDraggingFileOver && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-sky-500/10 backdrop-blur-[1px]">
          <div className="rounded-2xl border-2 border-dashed border-sky-500 bg-white/95 px-8 py-6 text-center shadow-xl dark:bg-slate-900/95">
            <p className="text-sm font-semibold text-sky-600 dark:text-sky-300">
              松开即可提交文档并归档到 {selectedDate}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              文档会自动备份保存在随心本地附件目录中
            </p>
          </div>
        </div>
      )}

      {/* Modals */}
      <PreviewModal
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />

      <SearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        tasks={store.tasks}
        memos={memos}
        summaries={store.summaries}
        attachments={store.attachments}
        onJumpToDate={jumpToDate}
        onJumpToMemo={() => setActiveView("memo")}
      />

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900/90 px-4 py-2 text-xs font-medium text-white shadow-lg dark:bg-slate-100 dark:text-slate-900">
          {toast}
        </div>
      )}
    </div>
  );
};

export default App;
