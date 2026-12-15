import React, { useMemo, useState } from "react";
import {
  Archive,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronRight,
  PanelRightClose,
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
  variant: "column" | "page";
  memos: MemoItem[];
  selectedDate: string;
  // Column-only props
  width?: number;
  onCollapseSelf?: () => void;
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
  width = 256,
  onCollapseSelf,
  onCreateMemo,
  onUpdateMemo,
  onDeleteMemo,
  onPromoteToDayTask,
}) => {
  const [input, setInput] = useState("");
  const [pinDraft, setPinDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [colTab, setColTab] = useState<"active" | "done">("active");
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
        className={`flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-2.5 transition focus-within:border-amber-400 focus-within:ring-2 focus-within:ring-amber-400/15 dark:border-slate-800 dark:bg-slate-900/70 dark:focus-within:border-amber-400/60 ${
          compact ? "py-1.5" : "py-2"
        }`}
      >
        <Plus className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="随心记"
          className={`min-w-0 flex-1 bg-transparent text-slate-800 outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500 ${
            compact ? "text-xs" : "text-sm"
          }`}
        />
        <button
          type="button"
          onClick={() => setPinDraft((v) => !v)}
          title={pinDraft ? "取消标星" : "标星置顶"}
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
          className="shrink-0 rounded-lg bg-amber-500 px-2 py-1 text-[11px] font-medium text-white transition hover:bg-amber-600 disabled:opacity-40"
        >
          添加
        </button>
      </form>

      {/* Active uncompleted list */}
      <div className="mt-2.5 min-h-0 flex-1 overflow-y-auto pr-0.5">
        {activeMemos.length === 0 ? (
          <div className="flex h-full min-h-[80px] items-center justify-center text-xs text-slate-400 dark:text-slate-500">
            暂无待办
          </div>
        ) : (
          <div className="space-y-1.5">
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
      <div className="mb-2.5 flex items-center justify-end gap-1.5 text-xs">
        <input
          type="date"
          value={archiveFilterDate}
          onChange={(e) => setArchiveFilterDate(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] tabular-nums outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        />
        {archiveFilterDate && (
          <button
            type="button"
            onClick={() => setArchiveFilterDate("")}
            className="rounded-md px-1.5 py-1 text-[11px] text-sky-600 hover:bg-sky-50 dark:text-sky-400"
          >
            全部
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
        {completedByDate.length === 0 ? (
          <div className="flex h-full min-h-[80px] flex-col items-center justify-center text-xs text-slate-400 dark:text-slate-500">
            <Archive className="mb-1.5 h-4 w-4 opacity-50" />
            <span>暂无记录</span>
          </div>
        ) : (
          <div className="space-y-2 pb-2">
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
                    className="flex w-full items-center justify-between px-2.5 py-2 text-left text-xs transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      {isCollapsed ? (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      )}
                      <span className="truncate font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                        {date}
                      </span>
                      <span className="shrink-0 text-[10.5px] text-slate-400">
                        {info.weekday}
                      </span>
                      {info.badge && (
                        <span className="shrink-0 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
                          {info.badge}
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 text-[10.5px] text-slate-400 tabular-nums">
                      {list.length}
                    </span>
                  </button>

                  {!isCollapsed && (
                    <div className="space-y-0.5 border-t border-slate-100 px-1.5 py-1.5 dark:border-slate-800/80">
                      {list.map((item) => (
                        <div
                          key={item.id}
                          className="group flex items-start gap-2 rounded-lg px-2 py-1.5 transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateMemo(item.id, { completed: false })
                            }
                            title="取消勾选"
                            className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border border-emerald-500 bg-emerald-500 text-white transition hover:bg-emerald-600"
                          >
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </button>

                          <span
                            className={`min-w-0 flex-1 break-words text-slate-500 line-through dark:text-slate-400 ${
                              compact ? "text-xs" : "text-[13px]"
                            }`}
                          >
                            {item.content}
                          </span>

                          {item.completedAt && (
                            <span className="mt-0.5 shrink-0 text-[10px] text-slate-400 tabular-nums">
                              {formatTimeShort(item.completedAt)}
                            </span>
                          )}

                          <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateMemo(item.id, { completed: false })
                              }
                              title="恢复待办"
                              className="flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-sky-500/15 dark:hover:text-sky-300"
                            >
                              <RotateCcw className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteMemo(item.id)}
                              title="删除"
                              className="flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-500/15"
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

  // Dedicated 2-column full page view (from Sidebar nav)
  if (variant === "page") {
    return (
      <section className="flex h-full min-w-0 flex-1 flex-col bg-white dark:bg-[#0F141C]">
        <header className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-500 dark:bg-amber-500/15 dark:text-amber-300">
              <Sparkles className="h-4 w-4" />
            </div>
            <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              随心记
            </h1>
          </div>

          <div className="flex items-center gap-2.5 text-xs tabular-nums">
            <span className="rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
              待办 {activeMemos.length}
            </span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              已完成 {totalCompletedCount}
            </span>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-slate-200/80 overflow-hidden lg:grid-cols-2 lg:divide-x lg:divide-y-0 dark:divide-slate-800/80">
          <div className="flex min-h-0 flex-col bg-amber-50/20 p-5 dark:bg-amber-500/[0.02]">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                待办
              </h2>
              <span className="text-xs text-slate-400 tabular-nums">
                {activeMemos.length}
              </span>
            </div>
            {renderActiveList(false)}
          </div>

          <div className="flex min-h-0 flex-col bg-[#FAFBFC] p-5 dark:bg-[#11161F]">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Archive className="h-4 w-4 text-emerald-500" />
                <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  已完成（按天）
                </h2>
              </div>
              <span className="text-xs text-slate-400 tabular-nums">
                {totalCompletedCount}
              </span>
            </div>
            {renderArchiveList(false)}
          </div>
        </div>
      </section>
    );
  }

  // Independent vertical column on the right side of Day Plan
  return (
    <aside
      style={{ width: `${width}px` }}
      className="flex h-full shrink-0 flex-col bg-[#FCFBF8] dark:bg-[#121721]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 px-3.5 py-3.5 dark:border-slate-800/80">
        <div className="flex min-w-0 items-center gap-1.5">
          <Sparkles className="h-4 w-4 shrink-0 text-amber-500" />
          <h2 className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
            随心记
          </h2>
          {activeMemos.length > 0 && (
            <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-700 tabular-nums dark:text-amber-300">
              {activeMemos.length}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <div className="flex rounded-lg border border-slate-200/80 bg-white/80 p-0.5 text-[11px] dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setColTab("active")}
              className={`rounded-md px-2 py-0.5 font-medium transition ${
                colTab === "active"
                  ? "bg-amber-500 text-white"
                  : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
              }`}
            >
              待办
            </button>
            <button
              type="button"
              onClick={() => setColTab("done")}
              className={`rounded-md px-2 py-0.5 font-medium transition ${
                colTab === "done"
                  ? "bg-emerald-500 text-white"
                  : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
              }`}
            >
              归档{totalCompletedCount > 0 ? ` ${totalCompletedCount}` : ""}
            </button>
          </div>

          {onCollapseSelf && (
            <button
              type="button"
              onClick={onCollapseSelf}
              title="收起随心记"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <PanelRightClose className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="flex min-h-0 flex-1 flex-col p-3">
        {colTab === "active" ? renderActiveList(true) : renderArchiveList(true)}
      </div>
    </aside>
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
      className={`group flex items-start gap-2 rounded-xl border transition ${
        memo.pinned
          ? "border-amber-200/90 bg-amber-50/75 dark:border-amber-500/30 dark:bg-amber-500/10"
          : "border-slate-200/70 bg-white hover:border-amber-200/80 dark:border-slate-800/80 dark:bg-[#141A24] dark:hover:border-slate-700"
      } ${compact ? "px-2.5 py-2" : "px-3 py-2.5"}`}
    >
      <button
        type="button"
        onClick={() => void onComplete()}
        title="完成并按天归档"
        className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border border-slate-300 bg-white transition hover:border-emerald-500 hover:bg-emerald-50 dark:border-slate-600 dark:bg-slate-900 dark:hover:border-emerald-400"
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
          title={memo.pinned ? "取消标星" : "标星置顶"}
          className={`flex h-5 w-5 items-center justify-center rounded transition ${
            memo.pinned
              ? "text-amber-500 hover:bg-amber-100/80 dark:hover:bg-amber-500/20"
              : "text-slate-400 hover:bg-slate-100 hover:text-amber-500 dark:hover:bg-slate-800"
          }`}
        >
          <Star className={`h-3 w-3 ${memo.pinned ? "fill-current" : ""}`} />
        </button>
        {onPromote && (
          <button
            type="button"
            onClick={() => void onPromote()}
            title={`转入 ${selectedDate}`}
            className="flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-sky-500/15 dark:hover:text-sky-300"
          >
            <CalendarPlus className="h-3 w-3" />
          </button>
        )}
        <button
          type="button"
          onClick={() => void onDelete()}
          title="删除"
          className="flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-500/15"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
};
