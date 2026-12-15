import React from "react";
import {
  CheckCircle2,
  Coffee,
  Flame,
  Hourglass,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import type { PomodoroSession, TaskItem } from "../types";
import { formatTimeShort, getTodayISO } from "../utils/date";

export type TimerMode = "pomodoro" | "break" | "countdown";

export interface PomodoroController {
  mode: TimerMode;
  totalSeconds: number;
  remainingSeconds: number;
  running: boolean;
  customMinutes: number;
  linkedTaskId: string | null;
  setMode: (mode: TimerMode) => void;
  setCustomMinutes: (minutes: number) => void;
  setLinkedTaskId: (id: string | null) => void;
  toggleRunning: () => void;
  reset: () => void;
}

interface PomodoroViewProps {
  controller: PomodoroController;
  todayTasks: TaskItem[];
  sessions: PomodoroSession[];
  onCompleteLinkedTask: (taskId: string) => Promise<void>;
}

export const PomodoroView: React.FC<PomodoroViewProps> = ({
  controller,
  todayTasks,
  sessions,
  onCompleteLinkedTask,
}) => {
  const today = getTodayISO();
  const todaySessions = sessions
    .filter((s) => s.date === today)
    .slice()
    .reverse();
  const todayTotalMinutes = todaySessions.reduce(
    (sum, s) => sum + s.durationMinutes,
    0
  );

  const mins = Math.floor(controller.remainingSeconds / 60);
  const secs = controller.remainingSeconds % 60;
  const formatted = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  const progress =
    controller.totalSeconds > 0
      ? 1 - controller.remainingSeconds / controller.totalSeconds
      : 0;
  const radius = 104;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - Math.min(1, Math.max(0, progress)));

  const activeTask = todayTasks.find((t) => t.id === controller.linkedTaskId);
  const pendingTodayTasks = todayTasks.filter((t) => !t.completed);

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col overflow-y-auto bg-white p-6 dark:bg-[#0F141C]">
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center">
        {/* Mode tabs */}
        <div className="mb-8 flex rounded-xl border border-slate-200/80 bg-slate-100/70 p-1 text-xs dark:border-slate-800 dark:bg-slate-900">
          {(
            [
              { id: "pomodoro", label: "番茄专注", icon: <Flame className="h-3.5 w-3.5" /> },
              { id: "break", label: "短暂休息", icon: <Coffee className="h-3.5 w-3.5" /> },
              { id: "countdown", label: "自定义倒计时", icon: <Hourglass className="h-3.5 w-3.5" /> },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => controller.setMode(tab.id)}
              className={`flex items-center gap-1.5 rounded-lg px-4 py-1.5 font-medium transition ${
                controller.mode === tab.id
                  ? "bg-white text-sky-600 shadow-xs dark:bg-slate-800 dark:text-sky-400"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Circular Timer */}
        <div className="relative flex h-64 w-64 items-center justify-center">
          <svg className="h-full w-full -rotate-90" viewBox="0 0 240 240">
            <circle
              cx="120"
              cy="120"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="8"
              className="text-slate-100 dark:text-slate-800"
            />
            <circle
              cx="120"
              cy="120"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className={`transition-all duration-500 ${
                controller.mode === "break" ? "text-emerald-500" : "text-sky-500"
              }`}
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-5xl font-semibold tracking-tight text-slate-900 tabular-nums dark:text-slate-100">
              {formatted}
            </span>
            <span className="mt-2 text-xs text-slate-400 dark:text-slate-500">
              {controller.running
                ? controller.mode === "break"
                  ? "放松一下..."
                  : "保持专注中"
                : "准备就绪"}
            </span>
          </div>
        </div>

        {/* Custom Countdown slider */}
        {controller.mode === "countdown" && (
          <div className="mt-5 flex items-center gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">倒计时时长：</span>
            {[10, 15, 30, 45, 60].map((m) => (
              <button
                key={m}
                disabled={controller.running}
                onClick={() => controller.setCustomMinutes(m)}
                className={`rounded-lg px-2.5 py-1 font-medium tabular-nums transition disabled:opacity-40 ${
                  controller.customMinutes === m
                    ? "bg-sky-500 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {m}分
              </button>
            ))}
            <input
              type="number"
              min={1}
              max={180}
              disabled={controller.running}
              value={controller.customMinutes}
              onChange={(e) =>
                controller.setCustomMinutes(
                  Math.max(1, Math.min(180, Number(e.target.value) || 1))
                )
              }
              className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center text-xs tabular-nums outline-none focus:border-sky-400 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            />
          </div>
        )}

        {/* Controls */}
        <div className="mt-6 flex items-center gap-3">
          <button
            onClick={controller.toggleRunning}
            className={`flex items-center gap-2 rounded-full px-7 py-2.5 text-sm font-medium text-white shadow-sm transition ${
              controller.running
                ? "bg-amber-500 hover:bg-amber-600"
                : "bg-sky-500 hover:bg-sky-600"
            }`}
          >
            {controller.running ? (
              <>
                <Pause className="h-4 w-4" />
                <span>暂停</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                <span>开始专注</span>
              </>
            )}
          </button>

          <button
            onClick={controller.reset}
            title="重置计时"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>

        {/* Linked Task selector */}
        <div className="mt-8 w-full max-w-md rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              当前关联任务（可选）
            </span>
            {activeTask && !activeTask.completed && (
              <button
                onClick={() => onCompleteLinkedTask(activeTask.id)}
                className="flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300"
              >
                <CheckCircle2 className="h-3 w-3" />
                标记完成
              </button>
            )}
          </div>
          <select
            value={controller.linkedTaskId ?? ""}
            onChange={(e) => controller.setLinkedTaskId(e.target.value || null)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="">自由专注（不绑定具体任务）</option>
            {pendingTodayTasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.startTime ? `[${t.startTime}] ` : ""}
                {t.title}
              </option>
            ))}
          </select>
        </div>

        {/* Today Focus Log */}
        <div className="mt-6 w-full max-w-md">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              今日专注记录
            </span>
            <span className="text-slate-400 tabular-nums dark:text-slate-500">
              完成 {todaySessions.length} 次 · 共 {todayTotalMinutes} 分钟
            </span>
          </div>

          {todaySessions.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 py-5 text-center text-xs text-slate-400 dark:border-slate-800 dark:text-slate-500">
              今天还没有完成的专注记录，点击「开始专注」试试吧
            </p>
          ) : (
            <div className="space-y-1.5">
              {todaySessions.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-800/80 dark:bg-slate-900/40"
                >
                  <div className="min-w-0 flex-1 truncate text-slate-700 dark:text-slate-200">
                    {s.taskTitle || (s.mode === "countdown" ? "自定义倒计时" : "番茄专注")}
                  </div>
                  <div className="ml-3 flex shrink-0 items-center gap-2 text-[11px] text-slate-400 tabular-nums">
                    <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300">
                      {s.durationMinutes} 分钟
                    </span>
                    <span>{formatTimeShort(s.completedAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
