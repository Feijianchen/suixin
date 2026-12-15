import React, { useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  ListTodo,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PictureInPicture2,
  Search,
  Sparkles,
  Sun,
  Timer,
} from "lucide-react";
import type {
  AttachmentItem,
  DailySummary,
  MainView,
  MemoItem,
  TaskItem,
} from "../types";
import { isTauriRuntime } from "../services/api";
import { getMonthDaysGrid, getTodayISO, parseISODate } from "../utils/date";

interface SidebarProps {
  collapsed: boolean;
  width: number;
  onToggleCollapse: () => void;
  activeView: MainView;
  onSelectView: (view: MainView) => void;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  calendarMonth: { year: number; month: number }; // month: 0..11
  onChangeCalendarMonth: (year: number, month: number) => void;
  onShiftCalendarMonth: (deltaMonths: number) => void;
  tasks: TaskItem[];
  memos: MemoItem[];
  summaries: Record<string, DailySummary>;
  attachments: AttachmentItem[];
  theme: string;
  onToggleTheme: () => void;
  onToggleFloating: () => void;
  onOpenSearch: () => void;
  pomodoroBadge: { running: boolean; display: string } | null;
}

const WEEKDAY_HEADERS = ["一", "二", "三", "四", "五", "六", "日"];
const MONTH_LABELS = [
  "1月",
  "2月",
  "3月",
  "4月",
  "5月",
  "6月",
  "7月",
  "8月",
  "9月",
  "10月",
  "11月",
  "12月",
];

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  width,
  onToggleCollapse,
  activeView,
  onSelectView,
  selectedDate,
  onSelectDate,
  calendarMonth,
  onChangeCalendarMonth,
  onShiftCalendarMonth,
  tasks,
  memos,
  summaries,
  attachments,
  theme,
  onToggleTheme,
  onToggleFloating,
  onOpenSearch,
  pomodoroBadge,
}) => {
  const today = getTodayISO();
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  const activeMemoCount = useMemo(
    () => memos.filter((m) => !m.completed).length,
    [memos]
  );

  const dayMeta = useMemo(() => {
    const map = new Map<
      string,
      { total: number; done: number; hasSummary: boolean; hasDocs: boolean }
    >();
    for (const t of tasks) {
      const entry = map.get(t.date) ?? {
        total: 0,
        done: 0,
        hasSummary: false,
        hasDocs: false,
      };
      entry.total += 1;
      if (t.completed) entry.done += 1;
      map.set(t.date, entry);
    }
    for (const [date, s] of Object.entries(summaries)) {
      if (s.content.trim()) {
        const entry = map.get(date) ?? {
          total: 0,
          done: 0,
          hasSummary: false,
          hasDocs: false,
        };
        entry.hasSummary = true;
        map.set(date, entry);
      }
    }
    for (const a of attachments) {
      const entry = map.get(a.date) ?? {
        total: 0,
        done: 0,
        hasSummary: false,
        hasDocs: false,
      };
      entry.hasDocs = true;
      map.set(a.date, entry);
    }
    return map;
  }, [tasks, summaries, attachments]);

  const cells = useMemo(
    () => getMonthDaysGrid(calendarMonth.year, calendarMonth.month),
    [calendarMonth.year, calendarMonth.month]
  );

  const shiftMonth = (delta: number) => {
    onShiftCalendarMonth(delta);
  };

  const jumpToday = () => {
    const d = parseISODate(today);
    onChangeCalendarMonth(d.getFullYear(), d.getMonth());
    onSelectDate(today);
    onSelectView("today");
    setShowMonthPicker(false);
  };

  const navItems: {
    id: MainView;
    label: string;
    icon: React.ReactNode;
    extra?: React.ReactNode;
  }[] = [
    {
      id: "today",
      label: "日计划",
      icon: <ListTodo className="h-4 w-4" />,
    },
    {
      id: "memo",
      label: "随心记",
      icon: <Sparkles className="h-4 w-4" />,
      extra:
        activeMemoCount > 0 ? (
          <span className="ml-auto rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 tabular-nums dark:text-amber-300">
            {activeMemoCount}
          </span>
        ) : null,
    },
    {
      id: "month",
      label: "月历总览",
      icon: <CalendarDays className="h-4 w-4" />,
    },
    {
      id: "pomodoro",
      label: "番茄专注",
      icon: <Timer className="h-4 w-4" />,
      extra: pomodoroBadge ? (
        <span
          className={`ml-auto rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums ${
            pomodoroBadge.running
              ? "bg-sky-500/15 text-sky-600 dark:text-sky-300"
              : "bg-slate-200/70 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
          }`}
        >
          {pomodoroBadge.display}
        </span>
      ) : null,
    },
    {
      id: "export",
      label: "导出与设置",
      icon: <Download className="h-4 w-4" />,
    },
  ];

  // Collapsed slim icon rail
  if (collapsed) {
    return (
      <aside className="flex h-full w-12 shrink-0 flex-col items-center border-r border-slate-200/80 bg-[#F7F8FA] py-3 select-none dark:border-slate-800/80 dark:bg-[#121720]">
        <button
          onClick={onToggleCollapse}
          title="展开侧边栏"
          className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200/70 hover:text-sky-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-sky-400"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </button>

        <button
          onClick={onOpenSearch}
          title="全局搜索 (Ctrl+K)"
          className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          <Search className="h-4 w-4" />
        </button>

        <nav className="flex flex-1 flex-col items-center gap-1.5 pt-1">
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectView(item.id)}
                title={item.label}
                className={`relative flex h-9 w-9 items-center justify-center rounded-xl transition ${
                  active
                    ? "bg-white text-sky-600 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-sky-400 dark:ring-slate-700"
                    : "text-slate-500 hover:bg-slate-200/60 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200"
                }`}
              >
                {item.icon}
                {item.id === "memo" && activeMemoCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-amber-500" />
                )}
                {item.id === "pomodoro" && pomodoroBadge?.running && (
                  <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 animate-pulse rounded-full bg-sky-500" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex flex-col items-center gap-1.5">
          <button
            onClick={onToggleFloating}
            title="呼出/隐藏桌面迷你悬浮窗"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200/70 hover:text-sky-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-sky-400"
          >
            <PictureInPicture2 className="h-4 w-4" />
          </button>
          <button
            onClick={onToggleTheme}
            title={theme === "dark" ? "切换为浅色主题" : "切换为深色主题"}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside
      style={{ width: `${width}px` }}
      className="flex h-full shrink-0 flex-col bg-[#F7F8FA] select-none dark:bg-[#121720]"
    >
      {/* Brand header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-sm shadow-sky-500/20">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
              <path
                d="M12.2 3.5L20 11.2L12.2 13.8L4.8 11.2L12.2 3.5Z"
                fill="currentColor"
              />
              <path
                d="M12.2 13.8L20 11.2L12.2 20.5L9.5 15.6L12.2 13.8Z"
                fill="currentColor"
                fillOpacity="0.72"
              />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="truncate text-[15px] font-semibold tracking-tight text-slate-800 dark:text-slate-100">
              随心
            </div>
            <div className="truncate text-[11px] leading-none text-slate-400 dark:text-slate-500">
              工作计划 · 每日总结
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            onClick={onToggleFloating}
            title="呼出/隐藏桌面迷你悬浮窗"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200/70 hover:text-sky-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-sky-400"
          >
            <PictureInPicture2 className="h-4 w-4" />
          </button>
          <button
            onClick={onToggleCollapse}
            title="收起侧边栏"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Quick search button */}
      <div className="px-3 pb-2.5">
        <button
          onClick={onOpenSearch}
          className="flex w-full items-center gap-2 rounded-lg border border-slate-200/80 bg-white/80 px-2.5 py-1.5 text-xs text-slate-400 transition hover:border-slate-300 hover:text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-500 dark:hover:border-slate-700 dark:hover:text-slate-300"
        >
          <Search className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">搜索计划、总结或文档</span>
          <kbd className="ml-auto shrink-0 rounded bg-slate-100 px-1 py-0.5 text-[10px] font-medium text-slate-400 dark:bg-slate-800 dark:text-slate-500">
            Ctrl K
          </kbd>
        </button>
      </div>

      {/* Primary Nav */}
      <nav className="space-y-0.5 px-2.5">
        {navItems.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectView(item.id)}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition ${
                active
                  ? "bg-white text-sky-600 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-800/90 dark:text-sky-400 dark:ring-slate-700/70"
                  : "text-slate-600 hover:bg-slate-200/50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-200"
              }`}
            >
              {item.icon}
              <span className="truncate">{item.label}</span>
              {item.extra}
            </button>
          );
        })}
      </nav>

      {/* Mini Calendar */}
      <div className="mt-4 flex-1 overflow-y-auto px-3 pb-3">
        <div className="rounded-xl border border-slate-200/75 bg-white/85 p-2.5 dark:border-slate-800/80 dark:bg-slate-900/55">
          <div className="mb-2 flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => setShowMonthPicker((v) => !v)}
              title="点击快速选择年份和月份"
              className="flex min-w-0 items-center gap-0.5 rounded-md px-1 py-0.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <span className="truncate tabular-nums">
                {calendarMonth.year}年{calendarMonth.month + 1}月
              </span>
              <ChevronDown
                className={`h-3 w-3 shrink-0 text-slate-400 transition-transform ${
                  showMonthPicker ? "rotate-180" : ""
                }`}
              />
            </button>

            <div className="relative z-10 flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                onClick={jumpToday}
                className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium text-sky-600 transition hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-500/10"
              >
                今天
              </button>
              <button
                type="button"
                aria-label="上个月"
                title="上个月"
                onClick={(e) => {
                  e.stopPropagation();
                  shiftMonth(-1);
                }}
                className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="下个月"
                title="下个月"
                onClick={(e) => {
                  e.stopPropagation();
                  shiftMonth(1);
                }}
                className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {showMonthPicker ? (
            <div className="py-1">
              <div className="mb-2 flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() =>
                    onChangeCalendarMonth(calendarMonth.year - 1, calendarMonth.month)
                  }
                  className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                  {calendarMonth.year}年
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeCalendarMonth(calendarMonth.year + 1, calendarMonth.month)
                  }
                  className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {MONTH_LABELS.map((label, mIdx) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      onChangeCalendarMonth(calendarMonth.year, mIdx);
                      setShowMonthPicker(false);
                    }}
                    className={`rounded-lg py-1.5 text-xs font-medium transition ${
                      calendarMonth.month === mIdx
                        ? "bg-sky-500 text-white"
                        : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-medium text-slate-400 dark:text-slate-500">
                {WEEKDAY_HEADERS.map((w) => (
                  <div key={w} className="py-0.5">
                    {w}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-y-0.5 text-center">
                {cells.map((cell) => {
                  const isSelected = cell.date === selectedDate;
                  const isToday = cell.date === today;
                  const meta = dayMeta.get(cell.date);
                  const hasPending = meta && meta.total > meta.done;
                  const allDone = meta && meta.total > 0 && meta.total === meta.done;
                  const hasNote = meta && (meta.hasSummary || meta.hasDocs);

                  return (
                    <button
                      key={cell.date}
                      type="button"
                      onClick={() => {
                        onSelectDate(cell.date);
                        if (!cell.inCurrentMonth) {
                          const d = parseISODate(cell.date);
                          onChangeCalendarMonth(d.getFullYear(), d.getMonth());
                        }
                        if (activeView !== "today") {
                          onSelectView("today");
                        }
                      }}
                      className={`relative flex h-7 flex-col items-center justify-center rounded-lg text-[11px] tabular-nums transition ${
                        isSelected
                          ? "bg-sky-500 font-semibold text-white shadow-xs"
                          : isToday
                            ? "bg-sky-50 font-semibold text-sky-600 dark:bg-sky-500/15 dark:text-sky-300"
                            : cell.inCurrentMonth
                              ? "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                              : "text-slate-300 hover:bg-slate-100/60 dark:text-slate-600 dark:hover:bg-slate-800/40"
                      }`}
                    >
                      <span className="leading-none">{cell.day}</span>
                      {(hasPending || allDone || hasNote) && (
                        <span className="mt-0.5 flex items-center gap-0.5">
                          {hasPending && (
                            <span
                              className={`h-1 w-1 rounded-full ${
                                isSelected ? "bg-white/90" : "bg-sky-500"
                              }`}
                            />
                          )}
                          {allDone && (
                            <span
                              className={`h-1 w-1 rounded-full ${
                                isSelected ? "bg-white/90" : "bg-emerald-500"
                              }`}
                            />
                          )}
                          {hasNote && (
                            <span
                              className={`h-1 w-1 rounded-full ${
                                isSelected ? "bg-amber-200" : "bg-amber-400"
                              }`}
                            />
                          )}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          <div className="mt-2.5 flex items-center justify-center gap-3 border-t border-slate-100 pt-2 text-[10px] text-slate-400 dark:border-slate-800 dark:text-slate-500">
            <span className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
              待办
            </span>
            <span className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              已完成
            </span>
            <span className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
              总结/文档
            </span>
          </div>
        </div>
      </div>

      {/* Footer status & theme switch */}
      <div className="flex items-center justify-between border-t border-slate-200/75 px-3.5 py-2.5 text-xs text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
        <span className="truncate text-[11px] text-slate-400 dark:text-slate-500">
          {isTauriRuntime() ? "纯本地离线存储" : "在线实时预览模式"}
        </span>
        <button
          onClick={onToggleTheme}
          title={theme === "dark" ? "切换为浅色主题" : "切换为深色主题"}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>
    </aside>
  );
};
