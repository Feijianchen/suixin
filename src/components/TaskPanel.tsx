import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Bell,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  GripVertical,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Play,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { CreateTaskInput, TaskItem, UpdateTaskInput } from "../types";
import {
  addDaysISO,
  addMinutesToTime,
  formatTimeRange,
  getFriendlyDateTitle,
  getTodayISO,
  isTaskOngoingNow,
  parseNaturalTimeFromInput,
  timeToMinutes,
} from "../utils/date";

interface TaskPanelProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  tasks: TaskItem[];
  summaryPanelOpen: boolean;
  onToggleSummaryPanel: () => void;
  onCreateTask: (input: CreateTaskInput) => Promise<void>;
  onUpdateTask: (input: UpdateTaskInput) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
  onReorderTasks: (date: string, orderedIds: string[]) => Promise<void>;
  onPostponeUnfinished: (fromDate: string, toDate: string) => Promise<void>;
  onFocusTaskInPomodoro: (task: TaskItem) => void;
}

const REMIND_OPTIONS: { value: string; label: string }[] = [
  { value: "", label: "不提醒" },
  { value: "0", label: "准点提醒" },
  { value: "5", label: "提前 5 分钟" },
  { value: "15", label: "提前 15 分钟" },
  { value: "30", label: "提前 30 分钟" },
];

export const TaskPanel: React.FC<TaskPanelProps> = ({
  selectedDate,
  onSelectDate,
  tasks,
  summaryPanelOpen,
  onToggleSummaryPanel,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
  onReorderTasks,
  onPostponeUnfinished,
  onFocusTaskInPomodoro,
}) => {
  const [titleInput, setTitleInput] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [remindBefore, setRemindBefore] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);

  const today = getTodayISO();
  const dateInfo = getFriendlyDateTitle(selectedDate);

  // Live natural time hint when user hasn't explicitly picked time
  const naturalParsed = useMemo(() => {
    if (startTime || endTime) return null;
    const parsed = parseNaturalTimeFromInput(titleInput);
    return parsed.startTime ? parsed : null;
  }, [titleInput, startTime, endTime]);

  const { timedTasks, untimedTasks, completedCount, totalCount } = useMemo(() => {
    const dayTasks = tasks.filter((t) => t.date === selectedDate);
    const timed = dayTasks
      .filter((t) => Boolean(t.startTime))
      .sort((a, b) => {
        const am = timeToMinutes(a.startTime) ?? 0;
        const bm = timeToMinutes(b.startTime) ?? 0;
        if (am !== bm) return am - bm;
        return a.sortOrder - b.sortOrder;
      });
    const untimed = dayTasks
      .filter((t) => !t.startTime)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const done = dayTasks.filter((t) => t.completed).length;
    return {
      timedTasks: timed,
      untimedTasks: untimed,
      completedCount: done,
      totalCount: dayTasks.length,
    };
  }, [tasks, selectedDate]);

  const unfinishedCount = totalCount - completedCount;
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const clearTimeDraft = () => {
    setStartTime("");
    setEndTime("");
    setRemindBefore("");
    setShowTimePicker(false);
  };

  const applyQuickDuration = (minutes: number) => {
    const base = startTime || "14:00";
    setStartTime(base);
    setEndTime(addMinutesToTime(base, minutes));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = titleInput.trim();
    if (!raw || submitting) return;

    let finalTitle = raw;
    let finalStart: string | null = startTime || null;
    let finalEnd: string | null = endTime || null;

    if (!finalStart && naturalParsed) {
      finalTitle = naturalParsed.title;
      finalStart = naturalParsed.startTime;
      finalEnd = naturalParsed.endTime;
    }

    // Ensure startTime <= endTime if both set; if endTime only, move to startTime
    if (!finalStart && finalEnd) {
      finalStart = finalEnd;
      finalEnd = null;
    }
    if (finalStart && finalEnd) {
      const sm = timeToMinutes(finalStart);
      const em = timeToMinutes(finalEnd);
      if (sm !== null && em !== null && em < sm) {
        [finalStart, finalEnd] = [finalEnd, finalStart];
      }
    }

    setSubmitting(true);
    try {
      await onCreateTask({
        date: selectedDate,
        title: finalTitle,
        note: noteInput.trim(),
        startTime: finalStart,
        endTime: finalEnd,
        remindBeforeMinutes:
          finalStart && remindBefore !== "" ? Number(remindBefore) : null,
      });
      setTitleInput("");
      setNoteInput("");
      clearTimeDraft();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDropUntimed = async (targetId: string) => {
    if (!draggedId || draggedId === targetId) return;
    const ids = untimedTasks.map((t) => t.id);
    const fromIdx = ids.indexOf(draggedId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, draggedId);
    setDraggedId(null);
    await onReorderTasks(selectedDate, ids);
  };

  const postponeTarget = selectedDate < today ? today : addDaysISO(selectedDate, 1);
  const postponeLabel = selectedDate < today ? "顺延未完成至今天" : "顺延未完成至明天";

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col bg-white dark:bg-[#0F141C]">
      {/* Top date header */}
      <header className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800/80">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <button
              onClick={() => onSelectDate(addDaysISO(selectedDate, -1))}
              title="前一天"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => onSelectDate(addDaysISO(selectedDate, 1))}
              title="后一天"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                {dateInfo.main}
              </h1>
              <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
                {dateInfo.weekday}
              </span>
              {dateInfo.badge && (
                <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-600 dark:bg-sky-500/15 dark:text-sky-300">
                  {dateInfo.badge}
                </span>
              )}
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400 dark:text-slate-500">
              <span className="tabular-nums">
                {totalCount === 0
                  ? "暂无计划"
                  : `已完成 ${completedCount} / ${totalCount}`}
              </span>
              {totalCount > 0 && (
                <span className="inline-block h-1.5 w-16 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <span
                    className="block h-full rounded-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {unfinishedCount > 0 && (
            <button
              onClick={() => onPostponeUnfinished(selectedDate, postponeTarget)}
              className="flex items-center gap-1 rounded-lg border border-slate-200/80 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-sky-300 hover:bg-sky-50/50 hover:text-sky-600 dark:border-slate-800 dark:text-slate-300 dark:hover:border-sky-500/40 dark:hover:bg-sky-500/10 dark:hover:text-sky-300"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              <span>{postponeLabel}</span>
            </button>
          )}
          <button
            onClick={onToggleSummaryPanel}
            title={summaryPanelOpen ? "收起每日总结栏" : "展开每日总结栏"}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200/80 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {summaryPanelOpen ? (
              <>
                <PanelRightClose className="h-3.5 w-3.5" />
                <span>收起总结</span>
              </>
            ) : (
              <>
                <PanelRightOpen className="h-3.5 w-3.5" />
                <span>每日总结</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Quick-add bar with optional time range */}
      <div className="px-6 pt-4 pb-2">
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200/90 bg-slate-50/60 transition focus-within:border-sky-400 focus-within:bg-white focus-within:ring-2 focus-within:ring-sky-500/15 dark:border-slate-800 dark:bg-slate-900/50 dark:focus-within:border-sky-500/60 dark:focus-within:bg-slate-900"
        >
          <div className="flex items-center gap-2 px-3 py-2.5">
            <Plus className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              type="text"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder="输入事件后回车添加（可选：点击右侧时钟，或输入 14:00-16:00 评审需求）"
              className="min-w-0 flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500"
            />

            {/* Active or toggleable time-range capsule */}
            {startTime ? (
              <span className="flex shrink-0 items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-700 tabular-nums dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300">
                <button
                  type="button"
                  onClick={() => setShowTimePicker((v) => !v)}
                  className="flex items-center gap-1"
                >
                  <Clock className="h-3 w-3" />
                  {formatTimeRange(startTime, endTime || null)}
                </button>
                <button
                  type="button"
                  onClick={clearTimeDraft}
                  title="清除时间段（改为不限时待办）"
                  className="ml-0.5 rounded-full p-0.5 hover:bg-sky-200/60 dark:hover:bg-sky-500/30"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ) : naturalParsed ? (
              <span className="flex shrink-0 items-center gap-1 rounded-full bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-600 tabular-nums dark:text-sky-300">
                <Clock className="h-3 w-3" />
                识别 {formatTimeRange(naturalParsed.startTime, naturalParsed.endTime)}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setShowTimePicker((v) => !v);
                  if (!showTimePicker && !startTime) {
                    setStartTime("14:00");
                    setEndTime("16:00");
                  }
                }}
                className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-500 transition hover:bg-slate-200/70 hover:text-sky-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-sky-400"
              >
                <Clock className="h-3.5 w-3.5" />
                <span>时间段</span>
              </button>
            )}

            <button
              type="submit"
              disabled={!titleInput.trim() || submitting}
              className="shrink-0 rounded-lg bg-sky-500 px-3 py-1 text-xs font-medium text-white shadow-xs transition hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-40"
            >
              添加
            </button>
          </div>

          {/* Optional time range & note drawer */}
          {showTimePicker && (
            <div className="border-t border-slate-200/70 px-3.5 py-2.5 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-medium text-slate-500 dark:text-slate-400">
                  起止时间（可选）
                </span>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 tabular-nums outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
                <span className="text-slate-400">至</span>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 tabular-nums outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
                <div className="flex items-center gap-1">
                  {[
                    { label: "+30分", mins: 30 },
                    { label: "+1小时", mins: 60 },
                    { label: "+2小时", mins: 120 },
                  ].map((preset) => (
                    <button
                      key={preset.mins}
                      type="button"
                      onClick={() => applyQuickDuration(preset.mins)}
                      className="rounded-md bg-slate-100 px-2 py-1 text-[11px] text-slate-600 transition hover:bg-sky-100 hover:text-sky-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-sky-500/20 dark:hover:text-sky-300"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="ml-auto flex items-center gap-1.5">
                  <Bell className="h-3.5 w-3.5 text-slate-400" />
                  <select
                    value={remindBefore}
                    onChange={(e) => setRemindBefore(e.target.value)}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600 outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {REMIND_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={clearTimeDraft}
                    className="rounded-md px-2 py-1 text-[11px] text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                  >
                    不限时间
                  </button>
                </div>
              </div>

              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="补充简短备注（可选）..."
                className="mt-2 w-full rounded-md border border-slate-200/70 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none placeholder:text-slate-400 focus:border-sky-400 dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-slate-200"
              />
            </div>
          )}
        </form>
      </div>

      {/* Main Task Lists */}
      <div className="flex-1 overflow-y-auto px-6 py-3">
        {totalCount === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-slate-400 dark:text-slate-500">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800/80 dark:text-slate-500">
              <CalendarClock className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              这一天还没有安排计划
            </p>
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
              在上方输入任务直接回车，或像「14:00-16:00 写方案」一样划定时间段
            </p>
          </div>
        ) : (
          <div className="space-y-6 pb-8">
            {/* Timed Schedule Section */}
            {timedTasks.length > 0 && (
              <div>
                <div className="mb-2 flex items-center gap-2">
                  <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
                    日程时间段
                  </span>
                  <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 tabular-nums dark:bg-slate-800 dark:text-slate-400">
                    {timedTasks.length}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {timedTasks.map((task) => {
                    const ongoing =
                      !task.completed &&
                      isTaskOngoingNow(task.date, task.startTime, task.endTime);
                    return (
                      <TaskRow
                        key={task.id}
                        task={task}
                        ongoing={ongoing}
                        draggable={false}
                        onToggle={() =>
                          onUpdateTask({ id: task.id, completed: !task.completed })
                        }
                        onEdit={() => setEditingTask(task)}
                        onDelete={() => onDeleteTask(task.id)}
                        onFocus={() => onFocusTaskInPomodoro(task)}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* Untimed Todo Section */}
            {untimedTasks.length > 0 && (
              <div>
                <div className="mb-2 flex items-center gap-2">
                  <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
                    {timedTasks.length > 0 ? "全天 / 不限时待办" : "待办事项"}
                  </span>
                  <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 tabular-nums dark:bg-slate-800 dark:text-slate-400">
                    {untimedTasks.length}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {untimedTasks.map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      ongoing={false}
                      draggable
                      onDragStart={() => setDraggedId(task.id)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDropUntimed(task.id)}
                      onToggle={() =>
                        onUpdateTask({ id: task.id, completed: !task.completed })
                      }
                      onEdit={() => setEditingTask(task)}
                      onDelete={() => onDeleteTask(task.id)}
                      onFocus={() => onFocusTaskInPomodoro(task)}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Edit Task Modal */}
      {editingTask && (
        <TaskEditModal
          task={editingTask}
          onClose={() => setEditingTask(null)}
          onSave={async (patch) => {
            await onUpdateTask(patch);
            setEditingTask(null);
          }}
        />
      )}
    </section>
  );
};

interface TaskRowProps {
  task: TaskItem;
  ongoing: boolean;
  draggable: boolean;
  onDragStart?: () => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: () => void;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onFocus: () => void;
}

const TaskRow: React.FC<TaskRowProps> = ({
  task,
  ongoing,
  draggable,
  onDragStart,
  onDragOver,
  onDrop,
  onToggle,
  onEdit,
  onDelete,
  onFocus,
}) => {
  const timeText = formatTimeRange(task.startTime, task.endTime);

  return (
    <div
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={`group flex items-start gap-2.5 rounded-xl border px-3 py-2.5 transition ${
        ongoing
          ? "border-sky-300/90 bg-sky-50/45 shadow-xs dark:border-sky-500/40 dark:bg-sky-500/10"
          : "border-slate-100 bg-white hover:border-slate-200 hover:bg-slate-50/50 dark:border-slate-800/70 dark:bg-[#131923] dark:hover:border-slate-700/80 dark:hover:bg-slate-800/40"
      }`}
    >
      {draggable && (
        <span className="mt-1 hidden cursor-grab text-slate-300 group-hover:inline-flex dark:text-slate-600">
          <GripVertical className="h-3.5 w-3.5" />
        </span>
      )}

      {/* Checkbox */}
      <button
        type="button"
        onClick={onToggle}
        className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition ${
          task.completed
            ? "border-emerald-500 bg-emerald-500 text-white"
            : "border-slate-300 bg-white hover:border-sky-500 dark:border-slate-600 dark:bg-slate-900 dark:hover:border-sky-400"
        }`}
      >
        {task.completed && <Check className="h-3 w-3 stroke-[2.6]" />}
      </button>

      {/* Content */}
      <div className="min-w-0 flex-1" onDoubleClick={onEdit}>
        <div className="flex flex-wrap items-center gap-2">
          {timeText && (
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                task.completed
                  ? "bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
                  : ongoing
                    ? "bg-sky-500 text-white"
                    : "bg-sky-50 text-sky-700 ring-1 ring-sky-200/70 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/25"
              }`}
            >
              {ongoing && (
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
              )}
              {timeText}
            </span>
          )}

          <span
            className={`text-[13.5px] leading-snug break-words ${
              task.completed
                ? "text-slate-400 line-through dark:text-slate-500"
                : "font-medium text-slate-800 dark:text-slate-100"
            }`}
          >
            {task.title}
          </span>

          {task.remindBeforeMinutes !== null && !task.completed && (
            <span
              title={
                task.remindBeforeMinutes === 0
                  ? "准点提醒"
                  : `提前 ${task.remindBeforeMinutes} 分钟提醒`
              }
              className="text-amber-500/90"
            >
              <Bell className="h-3 w-3" />
            </span>
          )}
        </div>

        {task.note && (
          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {task.note}
          </p>
        )}
      </div>

      {/* Hover Actions */}
      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
        {!task.completed && (
          <button
            type="button"
            onClick={onFocus}
            title="为此任务开启番茄专注"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-sky-500/15 dark:hover:text-sky-300"
          >
            <Play className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={onEdit}
          title="编辑内容或时间段"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          title="删除"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

interface TaskEditModalProps {
  task: TaskItem;
  onClose: () => void;
  onSave: (patch: UpdateTaskInput) => Promise<void>;
}

const TaskEditModal: React.FC<TaskEditModalProps> = ({ task, onClose, onSave }) => {
  const [title, setTitle] = useState(task.title);
  const [note, setNote] = useState(task.note);
  const [date, setDate] = useState(task.date);
  const [enableTime, setEnableTime] = useState(Boolean(task.startTime));
  const [startTime, setStartTime] = useState(task.startTime ?? "14:00");
  const [endTime, setEndTime] = useState(task.endTime ?? "16:00");
  const [remindBefore, setRemindBefore] = useState(
    task.remindBeforeMinutes !== null ? String(task.remindBeforeMinutes) : ""
  );
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      let s: string | null = enableTime ? startTime || null : null;
      let end: string | null = enableTime ? endTime || null : null;
      if (s && end) {
        const sm = timeToMinutes(s);
        const em = timeToMinutes(end);
        if (sm !== null && em !== null && em < sm) {
          [s, end] = [end, s];
        }
      }
      await onSave({
        id: task.id,
        title: title.trim(),
        note: note.trim(),
        date,
        startTime: s,
        endTime: end,
        remindBeforeMinutes:
          s && remindBefore !== "" ? Number(remindBefore) : null,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-700/80 dark:bg-[#161C27]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            编辑计划
          </h3>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="mb-1 block font-medium text-slate-500 dark:text-slate-400">
              事件内容
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-500/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-500 dark:text-slate-400">
                日期
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 tabular-nums outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              />
            </div>

            <div className="flex items-end pb-1">
              <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={enableTime}
                  onChange={(e) => setEnableTime(e.target.checked)}
                  className="h-4 w-4 rounded accent-sky-500"
                />
                <span>划定具体时间段</span>
              </label>
            </div>
          </div>

          {enableTime && (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 tabular-nums outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
                <span className="text-slate-400">至</span>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 tabular-nums outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>

              <div className="mt-2.5 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">到点提醒</span>
                <select
                  value={remindBefore}
                  onChange={(e) => setRemindBefore(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {REMIND_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block font-medium text-slate-500 dark:text-slate-400">
              备注（可选）
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="补充细节、会议链接或要点..."
              className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={!title.trim() || saving}
              className="rounded-lg bg-sky-500 px-4 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-sky-600 disabled:opacity-40"
            >
              保存修改
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
