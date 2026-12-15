import React, { useMemo, useState } from "react";
import {
  CalendarDays,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FileText,
  LayoutGrid,
  List,
  Paperclip,
  Square,
  Trash2,
} from "lucide-react";
import type { AttachmentItem, DailySummary, TaskItem } from "../types";
import {
  formatTimeRange,
  getMonthDaysGrid,
  getTodayISO,
  getWeekdayLabel,
  parseISODate,
  shiftYearMonth,
  timeToMinutes,
} from "../utils/date";

interface MonthOverviewProps {
  calendarMonth: { year: number; month: number };
  onChangeCalendarMonth: (year: number, month: number) => void;
  tasks: TaskItem[];
  summaries: Record<string, DailySummary>;
  attachments: AttachmentItem[];
  onJumpToDate: (date: string) => void;
  onToggleTask: (task: TaskItem) => Promise<void>;
  onBatchComplete: (ids: string[], completed: boolean) => Promise<void>;
  onBatchDelete: (ids: string[]) => Promise<void>;
}

const WEEKDAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

export const MonthOverview: React.FC<MonthOverviewProps> = ({
  calendarMonth,
  onChangeCalendarMonth,
  tasks,
  summaries,
  attachments,
  onJumpToDate,
  onToggleTask,
  onBatchComplete,
  onBatchDelete,
}) => {
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "done">("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const today = getTodayISO();
  const monthPrefix = `${calendarMonth.year}-${String(calendarMonth.month + 1).padStart(2, "0")}`;

  const shiftMonth = (delta: number) => {
    const next = shiftYearMonth(calendarMonth.year, calendarMonth.month, delta);
    onChangeCalendarMonth(next.year, next.month);
    setSelectedIds(new Set());
  };

  const jumpCurrentMonth = () => {
    const d = parseISODate(today);
    onChangeCalendarMonth(d.getFullYear(), d.getMonth());
    setSelectedIds(new Set());
  };

  const monthTasks = useMemo(() => {
    return tasks
      .filter((t) => t.date.startsWith(monthPrefix))
      .filter((t) => {
        if (statusFilter === "pending") return !t.completed;
        if (statusFilter === "done") return t.completed;
        return true;
      })
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        const am = timeToMinutes(a.startTime);
        const bm = timeToMinutes(b.startTime);
        if (am !== null && bm !== null && am !== bm) return am - bm;
        if (am !== null && bm === null) return -1;
        if (am === null && bm !== null) return 1;
        return a.sortOrder - b.sortOrder;
      });
  }, [tasks, monthPrefix, statusFilter]);

  const monthStats = useMemo(() => {
    const allMonthTasks = tasks.filter((t) => t.date.startsWith(monthPrefix));
    const done = allMonthTasks.filter((t) => t.completed).length;
    const summaryCount = Object.values(summaries).filter(
      (s) => s.date.startsWith(monthPrefix) && s.content.trim().length > 0
    ).length;
    const docCount = attachments.filter((a) => a.date.startsWith(monthPrefix)).length;
    return {
      total: allMonthTasks.length,
      done,
      summaryCount,
      docCount,
    };
  }, [tasks, summaries, attachments, monthPrefix]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, TaskItem[]>();
    for (const t of monthTasks) {
      const list = map.get(t.date) ?? [];
      list.push(t);
      map.set(t.date, list);
    }
    return map;
  }, [monthTasks]);

  const docsCountByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of attachments) {
      map.set(a.date, (map.get(a.date) ?? 0) + 1);
    }
    return map;
  }, [attachments]);

  const gridCells = useMemo(
    () => getMonthDaysGrid(calendarMonth.year, calendarMonth.month),
    [calendarMonth.year, calendarMonth.month]
  );

  // Dates that have tasks, summary, or attachments in this month (for List View)
  const listDates = useMemo(() => {
    const set = new Set<string>();
    for (const t of monthTasks) set.add(t.date);
    if (statusFilter === "all") {
      for (const s of Object.values(summaries)) {
        if (s.date.startsWith(monthPrefix) && s.content.trim()) set.add(s.date);
      }
      for (const a of attachments) {
        if (a.date.startsWith(monthPrefix)) set.add(a.date);
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [monthTasks, summaries, attachments, monthPrefix, statusFilter]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allSelected =
    monthTasks.length > 0 && selectedIds.size === monthTasks.length;

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(monthTasks.map((t) => t.id)));
    }
  };

  const handleBatch = async (action: "complete" | "uncomplete" | "delete") => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    if (action === "complete") await onBatchComplete(ids, true);
    else if (action === "uncomplete") await onBatchComplete(ids, false);
    else await onBatchDelete(ids);
    setSelectedIds(new Set());
  };

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col bg-white dark:bg-[#0F141C]">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4 dark:border-slate-800/80">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <button
              onClick={() => shiftMonth(-1)}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => shiftMonth(1)}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {calendarMonth.year}年{calendarMonth.month + 1}月总览
          </h1>
          <button
            onClick={jumpCurrentMonth}
            className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-sky-50 hover:text-sky-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-sky-500/15 dark:hover:text-sky-300"
          >
            本月
          </button>

          <div className="hidden items-center gap-3 pl-2 text-xs text-slate-400 tabular-nums lg:flex dark:text-slate-500">
            <span>
              任务 {monthStats.done}/{monthStats.total}
            </span>
            <span>总结 {monthStats.summaryCount} 篇</span>
            <span>文档 {monthStats.docCount} 份</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Filter */}
          <div className="flex rounded-lg border border-slate-200/80 bg-slate-100/70 p-0.5 text-xs dark:border-slate-800 dark:bg-slate-900">
            {(
              [
                { id: "all", label: "全部" },
                { id: "pending", label: "未完成" },
                { id: "done", label: "已完成" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                onClick={() => {
                  setStatusFilter(f.id);
                  setSelectedIds(new Set());
                }}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  statusFilter === f.id
                    ? "bg-white text-slate-800 shadow-2xs dark:bg-slate-800 dark:text-slate-100"
                    : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Grid vs Batch List switcher */}
          <div className="flex rounded-lg border border-slate-200/80 bg-slate-100/70 p-0.5 text-xs dark:border-slate-800 dark:bg-slate-900">
            <button
              onClick={() => setViewMode("grid")}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                viewMode === "grid"
                  ? "bg-white text-sky-600 shadow-2xs dark:bg-slate-800 dark:text-sky-400"
                  : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              月历
            </button>
            <button
              onClick={() => setViewMode("list")}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                viewMode === "list"
                  ? "bg-white text-sky-600 shadow-2xs dark:bg-slate-800 dark:text-sky-400"
                  : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              批量清单
            </button>
          </div>
        </div>
      </header>

      {/* Body */}
      {viewMode === "grid" ? (
        <div className="flex min-h-0 flex-1 flex-col p-4">
          <div className="mb-1.5 grid grid-cols-7 text-center text-xs font-medium text-slate-400 dark:text-slate-500">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-7 grid-rows-6 gap-1.5">
            {gridCells.map((cell) => {
              const dayTasks = tasksByDate.get(cell.date) ?? [];
              const hasSummary = Boolean(summaries[cell.date]?.content.trim());
              const docCount = docsCountByDate.get(cell.date) ?? 0;
              const isToday = cell.date === today;

              return (
                <div
                  key={cell.date}
                  onClick={() => onJumpToDate(cell.date)}
                  className={`flex cursor-pointer flex-col overflow-hidden rounded-xl border p-2 transition ${
                    isToday
                      ? "border-sky-400/80 bg-sky-50/35 dark:border-sky-500/50 dark:bg-sky-500/10"
                      : cell.inCurrentMonth
                        ? "border-slate-200/75 bg-white hover:border-sky-300/80 dark:border-slate-800/80 dark:bg-[#131923] dark:hover:border-slate-700"
                        : "border-transparent bg-slate-50/50 opacity-45 hover:opacity-75 dark:bg-slate-900/30"
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span
                      className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-semibold tabular-nums ${
                        isToday
                          ? "bg-sky-500 text-white"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {cell.day}
                    </span>

                    <div className="flex items-center gap-1">
                      {hasSummary && (
                        <span
                          title="有每日总结"
                          className="text-amber-500 dark:text-amber-400"
                        >
                          <FileText className="h-3 w-3" />
                        </span>
                      )}
                      {docCount > 0 && (
                        <span
                          title={`${docCount} 份归档文档`}
                          className="flex items-center text-[10px] font-medium text-sky-500 tabular-nums"
                        >
                          <Paperclip className="h-2.5 w-2.5" />
                          {docCount}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="min-h-0 flex-1 space-y-0.5 overflow-hidden">
                    {dayTasks.slice(0, 3).map((t) => (
                      <div
                        key={t.id}
                        className={`truncate rounded px-1.5 py-0.5 text-[11px] leading-tight ${
                          t.completed
                            ? "bg-slate-100/80 text-slate-400 line-through dark:bg-slate-800/60 dark:text-slate-500"
                            : t.startTime
                              ? "bg-sky-50 text-sky-800 dark:bg-sky-500/15 dark:text-sky-200"
                              : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        }`}
                      >
                        {t.startTime && (
                          <span className="mr-1 font-medium text-sky-600 tabular-nums dark:text-sky-400">
                            {t.startTime}
                          </span>
                        )}
                        {t.title}
                      </div>
                    ))}
                    {dayTasks.length > 3 && (
                      <div className="px-1 text-[10px] font-medium text-slate-400 tabular-nums">
                        +{dayTasks.length - 3} 项
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Kite-style Batch Management List View */
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Batch Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-6 py-2.5 text-xs dark:border-slate-800/80 dark:bg-slate-900/50">
            <div className="flex items-center gap-3">
              <button
                onClick={toggleSelectAll}
                className="flex items-center gap-1.5 font-medium text-slate-600 hover:text-sky-600 dark:text-slate-300 dark:hover:text-sky-400"
              >
                {allSelected ? (
                  <CheckSquare className="h-4 w-4 text-sky-500" />
                ) : (
                  <Square className="h-4 w-4 text-slate-400" />
                )}
                <span>全选本月任务（{monthTasks.length}）</span>
              </button>
              {selectedIds.size > 0 && (
                <span className="text-sky-600 tabular-nums dark:text-sky-400">
                  已选 {selectedIds.size} 项
                </span>
              )}
            </div>

            {selectedIds.size > 0 && (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handleBatch("complete")}
                  className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-medium text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300"
                >
                  批量标为完成
                </button>
                <button
                  onClick={() => handleBatch("uncomplete")}
                  className="rounded-lg bg-slate-200/80 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-300/80 dark:bg-slate-800 dark:text-slate-200"
                >
                  批量标为未完成
                </button>
                <button
                  onClick={() => handleBatch("delete")}
                  className="flex items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-1 font-medium text-rose-600 hover:bg-rose-500/25 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  批量删除
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-4">
            {listDates.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-slate-400">
                <CalendarDays className="mb-2 h-8 w-8 opacity-50" />
                <p className="text-sm">本月暂无符合条件的计划或总结记录</p>
              </div>
            ) : (
              <div className="mx-auto max-w-4xl space-y-4 pb-8">
                {listDates.map((date) => {
                  const dayList = tasksByDate.get(date) ?? [];
                  const daySummary = summaries[date];
                  const dayDocs = docsCountByDate.get(date) ?? 0;

                  return (
                    <div
                      key={date}
                      className="rounded-xl border border-slate-200/80 bg-white p-4 dark:border-slate-800/80 dark:bg-[#131923]"
                    >
                      <div className="mb-2.5 flex items-center justify-between">
                        <button
                          onClick={() => onJumpToDate(date)}
                          className="flex items-center gap-2 text-sm font-semibold text-slate-800 hover:text-sky-600 dark:text-slate-100 dark:hover:text-sky-400"
                        >
                          <span className="tabular-nums">{date}</span>
                          <span className="text-xs font-normal text-slate-400">
                            {getWeekdayLabel(date)}
                          </span>
                        </button>

                        <div className="flex items-center gap-2 text-[11px] text-slate-400">
                          {daySummary?.content.trim() && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                              <FileText className="h-3 w-3" />
                              有每日总结
                            </span>
                          )}
                          {dayDocs > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 font-medium text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                              <Paperclip className="h-3 w-3" />
                              {dayDocs} 份文档
                            </span>
                          )}
                        </div>
                      </div>

                      {dayList.length > 0 && (
                        <div className="space-y-1.5">
                          {dayList.map((task) => {
                            const checked = selectedIds.has(task.id);
                            const range = formatTimeRange(task.startTime, task.endTime);
                            return (
                              <div
                                key={task.id}
                                className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleSelect(task.id)}
                                  className="h-3.5 w-3.5 rounded accent-sky-500"
                                />
                                <button
                                  onClick={() => onToggleTask(task)}
                                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border ${
                                    task.completed
                                      ? "border-emerald-500 bg-emerald-500 text-white"
                                      : "border-slate-300 dark:border-slate-600"
                                  }`}
                                >
                                  {task.completed && (
                                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                                  )}
                                </button>
                                {range && (
                                  <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[11px] font-medium text-sky-700 tabular-nums dark:bg-sky-500/15 dark:text-sky-300">
                                    {range}
                                  </span>
                                )}
                                <span
                                  className={`flex-1 truncate text-xs ${
                                    task.completed
                                      ? "text-slate-400 line-through"
                                      : "text-slate-700 dark:text-slate-200"
                                  }`}
                                >
                                  {task.title}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {daySummary?.content.trim() && (
                        <div
                          onClick={() => onJumpToDate(date)}
                          className="mt-2.5 cursor-pointer rounded-lg bg-slate-50/90 px-3 py-2 text-xs text-slate-600 line-clamp-2 hover:bg-slate-100/80 dark:bg-slate-900/60 dark:text-slate-400"
                        >
                          {daySummary.content}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
