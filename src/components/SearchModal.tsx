import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Circle,
  FileText,
  Paperclip,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import type { AttachmentItem, DailySummary, MemoItem, TaskItem } from "../types";
import { formatTimeRange } from "../utils/date";

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
  tasks: TaskItem[];
  memos: MemoItem[];
  summaries: Record<string, DailySummary>;
  attachments: AttachmentItem[];
  onJumpToDate: (date: string) => void;
  onJumpToMemo: () => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  open,
  onClose,
  tasks,
  memos,
  summaries,
  attachments,
  onJumpToDate,
  onJumpToMemo,
}) => {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return { tasks: [], memos: [], summaries: [], attachments: [] };

    const matchedTasks = tasks
      .filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.note.toLowerCase().includes(q) ||
          (t.subtasks ?? []).some((s) => s.title.toLowerCase().includes(q))
      )
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 12);

    const matchedMemos = memos
      .filter((m) => m.content.toLowerCase().includes(q))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 10);

    const matchedSummaries = Object.values(summaries)
      .filter((s) => s.content.toLowerCase().includes(q))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 8);

    const matchedAttachments = attachments
      .filter((a) => a.originalName.toLowerCase().includes(q))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 8);

    return {
      tasks: matchedTasks,
      memos: matchedMemos,
      summaries: matchedSummaries,
      attachments: matchedAttachments,
    };
  }, [query, tasks, memos, summaries, attachments]);

  if (!open) return null;

  const hasAny =
    results.tasks.length +
      results.memos.length +
      results.summaries.length +
      results.attachments.length >
    0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/35 px-4 pt-[12vh] backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700/80 dark:bg-[#151B26]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-slate-200/80 px-4 py-3 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
            }}
            placeholder="搜索历史工作计划、每日总结正文或已提交文档名..."
            className="flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400 dark:text-slate-100"
          />
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-3">
          {!query.trim() ? (
            <p className="py-10 text-center text-xs text-slate-400">
              输入关键词即可检索全部日期的待办事项、总结内容与归档文档
            </p>
          ) : !hasAny ? (
            <p className="py-10 text-center text-xs text-slate-400">
              没有找到与「{query}」相关的记录
            </p>
          ) : (
            <div className="space-y-4">
              {results.tasks.length > 0 && (
                <div>
                  <div className="mb-1.5 px-2 text-[11px] font-semibold text-slate-400">
                    工作计划
                  </div>
                  <div className="space-y-0.5">
                    {results.tasks.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => {
                          onJumpToDate(t.date);
                          onClose();
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800/70"
                      >
                        {t.completed ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        ) : (
                          <Circle className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                        )}
                        <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
                          {t.date}
                        </span>
                        {formatTimeRange(t.startTime, t.endTime) && (
                          <span className="shrink-0 rounded bg-sky-50 px-1.5 py-0.5 text-[10px] text-sky-600 tabular-nums dark:bg-sky-500/15 dark:text-sky-300">
                            {formatTimeRange(t.startTime, t.endTime)}
                          </span>
                        )}
                        <span className="truncate text-slate-700 dark:text-slate-200">
                          {t.title}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.memos.length > 0 && (
                <div>
                  <div className="mb-1.5 px-2 text-[11px] font-semibold text-slate-400">
                    随心记
                  </div>
                  <div className="space-y-0.5">
                    {results.memos.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => {
                          onJumpToMemo();
                          onClose();
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800/70"
                      >
                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                        <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
                          {m.completed
                            ? `${m.completedDate ?? ""} 已完成`
                            : "待处理"}
                        </span>
                        <span
                          className={`truncate ${
                            m.completed
                              ? "text-slate-400 line-through"
                              : "text-slate-700 dark:text-slate-200"
                          }`}
                        >
                          {m.content}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.summaries.length > 0 && (
                <div>
                  <div className="mb-1.5 px-2 text-[11px] font-semibold text-slate-400">
                    每日总结
                  </div>
                  <div className="space-y-0.5">
                    {results.summaries.map((s) => (
                      <button
                        key={s.date}
                        onClick={() => {
                          onJumpToDate(s.date);
                          onClose();
                        }}
                        className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800/70"
                      >
                        <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                        <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
                          {s.date}
                        </span>
                        <span className="line-clamp-2 text-slate-600 dark:text-slate-300">
                          {s.content}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.attachments.length > 0 && (
                <div>
                  <div className="mb-1.5 px-2 text-[11px] font-semibold text-slate-400">
                    归档文档
                  </div>
                  <div className="space-y-0.5">
                    {results.attachments.map((a) => (
                      <button
                        key={a.id}
                        onClick={() => {
                          onJumpToDate(a.date);
                          onClose();
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800/70"
                      >
                        <Paperclip className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                        <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
                          {a.date}
                        </span>
                        <span className="truncate text-slate-700 dark:text-slate-200">
                          {a.originalName}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
