import React, { useMemo, useState } from "react";
import {
  Archive,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Maximize2,
  Plus,
  RotateCcw,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import type { MemoItem } from "../types";
import {
  formatTimeShort,
  getFriendlyDateTitle,
  getTodayISO,
} from "../utils/date";

interface MemoPanelProps {
  variant: "dock" | "page";
  memos: MemoItem[];
  selectedDate: string;
  // Dock-only props
  open?: boolean;
  height?: number;
  onToggleOpen?: () => void;
  onExpandToPage?: () => void;
  // CRUD
  onCreateMemo: (content: string, pinned: boolean) => Promise<void>;
  onUpdateMemo: (
    id: string,
    patch: { content?: string; pinned?: boolean; completed?: boolean }
  ) => Promise<void>;
  onDeleteMemo: (id: string) => Promise<void>;
  onPromoteToDayTask?: (memo: MemoItem, date: string) => Promise<void>;
}

export const MemoPanel: React.FC<MemoPanelProps> = ({
  variant,
  memos,
  selectedDate,
  open = true,
  height = 210,
  onToggleOpen,
  onExpandToPage,
  onCreateMemo,
  onUpdateMemo,
  onDeleteMemo,
  onPromoteToDayTask,
}) => {
  const [input, setInput] = useState("");
  const [pinDraft, setPinDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [dockTab, setDockTab] = useState<"active" | "done">("active");
  const [archiveFilterDate, setArchiveFilterDate] = useState("");
  const [collapsedDays, setCollapsedDays] = useState<Set<string>>(new Set());

  const today = getTodayISO();

  const activeMemos = useMemo(() => {
    return memos
      .filter((m) => !m.completed)
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [memos]);

  const completedByDate = useMemo(() => {
    const map = new Map<string, MemoItem[]>();
    const done = memos
      .filter((m) => m.completed)
      .filter((m) =>
        archiveFilterDate ? (m.completedDate ?? "") === archiveFilterDate : true
      )
      .sort((a, b) =>
        (b.completedAt ?? b.updatedAt).localeCompare(
          a.completedAt ?? a.updatedAt
        )
      );

    for (const item of done) {
      const key = item.completedDate || item.updatedAt.slice(0, 10) || today;
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }

    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [memos, archiveFilterDate, today]);

  const totalCompletedCount = useMemo(
    () => memos.filter((m) => m.completed).length,
    [memos]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = input.trim();
    if (!val || submitting) return;
    setSubmitting(true);
    try {
      await onCreateMemo(val, pinDraft);
      setInput("");
      setPinDraft(false);
    } finally {
      setSubmitting(false);
    }
  };

  const toggleDayCollapse = (date: string) => {
    setCollapsedDays((prev) => {
      const next = new Set(prev);
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });
  };

  const renderActiveList = (compact: boolean) => (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Quick-add input */}
      <form
        onSubmit={handleSubmit}
        className={`flex items-center gap-1.5 rounded-xl border border-amber-200/80 bg-white px-2.5 transition focus-within:border-amber-400 focus-within:ring-2 focus-within:ring-amber-400/15 dark:border-amber-500/25 dark:bg-slate-900/70 dark:focus-within:border-amber-400/60 ${
          compact ? "py-1.5" : "py-2"
        }`}
      >
        <Plus className="h-3.5 w-3.5 shrink-0 text-amber-500/80" />
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="随手记一条不限时间、想起来就要尽快做的事（回车即存）..."
          className={`min-w-0 flex-1 bg-transparent text-slate-800 outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500 ${
            compact ? "text-xs" : "text-sm"
          }`}
        />
        <button
          type="button"
          onClick={() => setPinDraft((v) => !v)}
          title={pinDraft ? "取消标星优先" : "标星优先提醒"}
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition ${
            pinDraft
              ? "bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300"
              : "text-slate-400 hover:bg-slate-100 hover:text-amber-500 dark:hover:bg-slate-800"
          }`}
        >
          <Star className={`h-3.5 w-3.5 ${pinDraft ? "fill-current" : ""}`} />
        </button>
        <button
          type="submit"
          disabled={!input.trim() || submitting}
          className="shrink-0 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-amber-600 disabled:opacity-40"
        >
          记下
        </button>
      </form>

      {/* Active uncompleted list */}
      <div className="mt-2 min-h-0 flex-1 overflow-y-auto pr-0.5">
        {activeMemos.length === 0 ? (
          <div className="flex h-full min-h-[68px] flex-col items-center justify-center text-center text-xs text-slate-400 dark:text-slate-500">
            <p>暂无待处理的随心记</p>
            <p className="mt-0.5 text-[11px] opacity-80">
              未勾选前会跨天一直留在这里，勾选后自动消失并按天归档
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            {activeMemos.map((memo) => (
              <ActiveMemoRow
                key={memo.id}
                memo={memo}
                compact={compact}
                selectedDate={selectedDate}
                onComplete={() => onUpdateMemo(memo.id, { completed: true })}
                onTogglePin={() =>
                  onUpdateMemo(memo.id, { pinned: !memo.pinned })
                }
                onRename={(content) => onUpdateMemo(memo.id, { content })}
                onDelete={() => onDeleteMemo(memo.id)}
                onPromote={
                  onPromoteToDayTask
                    ? () => onPromoteToDayTask(memo, selectedDate)
                    : undefined
                }
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );

  const renderArchiveList = (compact: boolean) => (
    <div className="flex min-h-0 flex-1 flex-col">
      {!compact && (
        <div className="mb-3 flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400">
            所有已勾选的随心记按完成日期自动按天归档
          </span>
          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={archiveFilterDate}
              onChange={(e) => setArchiveFilterDate(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs tabular-nums outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            />
            {archiveFilterDate && (
              <button
                type="button"
                onClick={() => setArchiveFilterDate("")}
                className="rounded-md px-2 py-1 text-[11px] text-sky-600 hover:bg-sky-50 dark:text-sky-400"
              >
                全部日期
              </button>
            )}
          </div>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
        {completedByDate.length === 0 ? (
          <div className="flex h-full min-h-[72px] flex-col items-center justify-center text-center text-xs text-slate-400 dark:text-slate-500">
            <Archive className="mb-1.5 h-5 w-5 opacity-50" />
            <p>
              {archiveFilterDate
                ? `${archiveFilterDate} 暂无已完成的随心记`
                : "暂无已完成归档，勾选待办后会自动按天存放于此"}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5 pb-2">
            {completedByDate.map(([date, list]) => {
              const info = getFriendlyDateTitle(date);
              const isCollapsed = collapsedDays.has(date);
              return (
                <div
                  key={date}
                  className="rounded-xl border border-slate-200/75 bg-white/90 dark:border-slate-800 dark:bg-[#141A24]"
                >
                  <button
                    type="button"
                    onClick={() => toggleDayCollapse(date)}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-xs transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <div className="flex items-center gap-1.5">
                      {isCollapsed ? (
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                      )}
                      <span className="font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                        {date}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {info.weekday}
                      </span>
                      {info.badge && (
                        <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
                          {info.badge}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      完成 {list.length} 项
                    </span>
                  </button>

                  {!isCollapsed && (
                    <div className="space-y-0.5 border-t border-slate-100 px-2 py-1.5 dark:border-slate-800/80">
                      {list.map((item) => (
                        <div
                          key={item.id}
                          className="group flex items-center gap-2 rounded-lg px-2 py-1.5 transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateMemo(item.id, { completed: false })
                            }
                            title="取消勾选（恢复回随心记待办面板）"
                            className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-emerald-500 bg-emerald-500 text-white transition hover:bg-emerald-600"
                          >
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </button>

                          <span className="min-w-0 flex-1 text-xs break-words text-slate-500 line-through dark:text-slate-400">
                            {item.content}
                          </span>

                          {item.completedAt && (
                            <span className="shrink-0 text-[10.5px] text-slate-400 tabular-nums">
                              {formatTimeShort(item.completedAt)}
                            </span>
                          )}

                          <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateMemo(item.id, { completed: false })
                              }
                              title="恢复到随心记待办"
                              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-sky-500/15 dark:hover:text-sky-300"
                            >
                              <RotateCcw className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteMemo(item.id)}
                              title="彻底删除"
                              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-500/15"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  // Full dedicated 2-column page view
  if (variant === "page") {
    return (
      <section className="flex h-full min-w-0 flex-1 flex-col bg-white dark:bg-[#0F141C]">
        <header className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-500 dark:bg-amber-500/15 dark:text-amber-300">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                随心记
              </h1>
              <p className="text-[11.5px] text-slate-400 dark:text-slate-500">
                不限日期的临时备忘与待办——未勾选常驻面板，勾选即消失并按天归档
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            <span className="rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
              待处理 {activeMemos.length}
            </span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              已完成归档 {totalCompletedCount}
            </span>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-slate-200/80 overflow-hidden lg:grid-cols-2 lg:divide-x lg:divide-y-0 dark:divide-slate-800/80">
          {/* Left: Persistent Active Memos */}
          <div className="flex min-h-0 flex-col bg-amber-50/20 p-5 dark:bg-amber-500/[0.02]">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                待办随心记（未勾选常驻）
              </h2>
              <span className="text-xs text-slate-400 tabular-nums">
                {activeMemos.length} 项
              </span>
            </div>
            {renderActiveList(false)}
          </div>

          {/* Right: Daily Completed Archive */}
          <div className="flex min-h-0 flex-col bg-[#FAFBFC] p-5 dark:bg-[#11161F]">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Archive className="h-4 w-4 text-emerald-500" />
                <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  已完成归档（按天存放）
                </h2>
              </div>
              <span className="text-xs text-slate-400 tabular-nums">
                共 {totalCompletedCount} 项
              </span>
            </div>
            {renderArchiveList(false)}
          </div>
        </div>
      </section>
    );
  }

  // Independent docked widget inside Main Workspace (persists across all dates!)
  return (
    <div
      style={open ? { height: `${height}px` } : undefined}
      className={`flex shrink-0 flex-col bg-amber-50/35 dark:bg-[#121721] ${
        open
          ? "px-5 pt-2.5 pb-3"
          : "border-t border-slate-200/80 px-5 py-2 dark:border-slate-800/80"
      }`}
    >
      {/* Dock Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleOpen}
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 transition hover:text-amber-600 dark:text-slate-200 dark:hover:text-amber-300"
        >
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          ) : (
            <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
          )}
          <Sparkles className="h-3.5 w-3.5 text-amber-500" />
          <span>随心记</span>
          {activeMemos.length > 0 && (
            <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 tabular-nums dark:text-amber-300">
              {activeMemos.length}
            </span>
          )}
          <span className="hidden text-[11px] font-normal text-slate-400 sm:inline">
            · 跨天常驻备忘
          </span>
        </button>

        <div className="flex items-center gap-1.5">
          {open && (
            <div className="flex rounded-lg border border-slate-200/80 bg-white/80 p-0.5 text-[11px] dark:border-slate-800 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setDockTab("active")}
                className={`rounded-md px-2 py-0.5 font-medium transition ${
                  dockTab === "active"
                    ? "bg-amber-500 text-white"
                    : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
                }`}
              >
                待办 {activeMemos.length > 0 ? `(${activeMemos.length})` : ""}
              </button>
              <button
                type="button"
                onClick={() => setDockTab("done")}
                className={`rounded-md px-2 py-0.5 font-medium transition ${
                  dockTab === "done"
                    ? "bg-emerald-500 text-white"
                    : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
                }`}
              >
                按天归档 {totalCompletedCount > 0 ? `(${totalCompletedCount})` : ""}
              </button>
            </div>
          )}

          {onExpandToPage && (
            <button
              type="button"
              onClick={onExpandToPage}
              title="打开随心记独立双栏视图"
              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {open && (
        <div className="mt-2 flex min-h-0 flex-1 flex-col">
          {dockTab === "active"
            ? renderActiveList(true)
            : renderArchiveList(true)}
        </div>
      )}
    </div>
  );
};

interface ActiveMemoRowProps {
  memo: MemoItem;
  compact: boolean;
  selectedDate: string;
  onComplete: () => Promise<void>;
  onTogglePin: () => Promise<void>;
  onRename: (content: string) => Promise<void>;
  onDelete: () => Promise<void>;
  onPromote?: () => Promise<void>;
}

const ActiveMemoRow: React.FC<ActiveMemoRowProps> = ({
  memo,
  compact,
  selectedDate,
  onComplete,
  onTogglePin,
  onRename,
  onDelete,
  onPromote,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(memo.content);

  const commit = async () => {
    const trimmed = draft.trim();
    setEditing(false);
    if (trimmed && trimmed !== memo.content) {
      await onRename(trimmed);
    } else {
      setDraft(memo.content);
    }
  };

  return (
    <div
      className={`group flex items-center gap-2 rounded-xl border transition ${
        memo.pinned
          ? "border-amber-200/90 bg-amber-50/75 dark:border-amber-500/30 dark:bg-amber-500/10"
          : "border-slate-200/70 bg-white hover:border-amber-200/80 dark:border-slate-800/80 dark:bg-[#141A24] dark:hover:border-slate-700"
      } ${compact ? "px-2.5 py-1.5" : "px-3 py-2"}`}
    >
      <button
        type="button"
        onClick={() => void onComplete()}
        title="勾选完成（将立即消失并按天归档）"
        className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white transition hover:border-emerald-500 hover:bg-emerald-50 dark:border-slate-600 dark:bg-slate-900 dark:hover:border-emerald-400"
      >
        <Check className="h-2.5 w-2.5 text-transparent transition group-hover:text-emerald-400/70" />
      </button>

      {editing ? (
        <input
          type="text"
          value={draft}
          autoFocus
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => void commit()}
          onKeyDown={(e) => {
            if (e.key === "Enter") void commit();
            if (e.key === "Escape") {
              setDraft(memo.content);
              setEditing(false);
            }
          }}
          className="min-w-0 flex-1 rounded border border-amber-400 bg-white px-2 py-0.5 text-xs text-slate-800 outline-none dark:bg-slate-900 dark:text-slate-100"
        />
      ) : (
        <span
          onDoubleClick={() => {
            setDraft(memo.content);
            setEditing(true);
          }}
          title="双击编辑内容"
          className={`min-w-0 flex-1 break-words text-slate-700 dark:text-slate-200 ${
            compact ? "text-xs leading-snug" : "text-[13.5px] leading-snug"
          }`}
        >
          {memo.pinned && (
            <Star className="mr-1 inline h-3 w-3 -translate-y-[1px] fill-amber-400 text-amber-500" />
          )}
          {memo.content}
        </span>
      )}

      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
        <button
          type="button"
          onClick={() => void onTogglePin()}
          title={memo.pinned ? "取消标星置顶" : "标星置顶"}
          className={`flex h-6 w-6 items-center justify-center rounded-md transition ${
            memo.pinned
              ? "text-amber-500 hover:bg-amber-100/80 dark:hover:bg-amber-500/20"
              : "text-slate-400 hover:bg-slate-100 hover:text-amber-500 dark:hover:bg-slate-800"
          }`}
        >
          <Star className={`h-3.5 w-3.5 ${memo.pinned ? "fill-current" : ""}`} />
        </button>
        {onPromote && (
          <button
            type="button"
            onClick={() => void onPromote()}
            title={`转入 ${selectedDate} 的日计划`}
            className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-sky-500/15 dark:hover:text-sky-300"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => void onDelete()}
          title="删除"
          className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-500/15"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
