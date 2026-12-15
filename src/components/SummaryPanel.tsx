import React, { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  ExternalLink,
  File,
  FileImage,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  ListChecks,
  Maximize2,
  Minimize2,
  PanelRightClose,
  PenLine,
  Trash2,
  Upload,
} from "lucide-react";
import type { AttachmentItem, DailySummary, TaskItem } from "../types";
import {
  formatFileSize,
  formatTimeRange,
  formatTimeShort,
} from "../utils/date";
import { ResizeHandle } from "./ResizeHandle";

interface SummaryPanelProps {
  selectedDate: string;
  width: number;
  expandedFull: boolean;
  attachmentsOpen: boolean;
  attachmentsHeight: number;
  onToggleExpandFull: () => void;
  onCollapseSelf: () => void;
  onToggleAttachmentsOpen: () => void;
  onResizeAttachmentsHeight: (delta: number) => void;
  onCommitAttachmentsHeight: () => void;
  onResetAttachmentsHeight: () => void;
  summary: DailySummary | undefined;
  dayTasks: TaskItem[];
  attachments: AttachmentItem[];
  isDraggingFileOver: boolean;
  onSaveSummary: (date: string, content: string) => Promise<void>;
  onPickAndUploadDocs: (date: string) => Promise<void>;
  onPreviewAttachment: (att: AttachmentItem) => void;
  onOpenAttachmentExternal: (id: string) => Promise<void>;
  onRevealAttachment: (id: string) => Promise<void>;
  onDeleteAttachment: (id: string) => Promise<void>;
}

function getDocBadge(ext: string): {
  icon: React.ReactNode;
  colorClass: string;
  label: string;
} {
  const lower = ext.toLowerCase();
  if (lower === "md" || lower === "markdown" || lower === "txt") {
    return {
      icon: <FileText className="h-4 w-4" />,
      colorClass: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300",
      label: lower.toUpperCase(),
    };
  }
  if (lower === "pdf") {
    return {
      icon: <FileText className="h-4 w-4" />,
      colorClass: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300",
      label: "PDF",
    };
  }
  if (lower === "doc" || lower === "docx") {
    return {
      icon: <FileText className="h-4 w-4" />,
      colorClass: "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300",
      label: "WORD",
    };
  }
  if (lower === "xls" || lower === "xlsx" || lower === "csv") {
    return {
      icon: <FileSpreadsheet className="h-4 w-4" />,
      colorClass:
        "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
      label: "表格",
    };
  }
  if (["png", "jpg", "jpeg", "webp", "gif", "svg"].includes(lower)) {
    return {
      icon: <FileImage className="h-4 w-4" />,
      colorClass:
        "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300",
      label: "图片",
    };
  }
  return {
    icon: <File className="h-4 w-4" />,
    colorClass:
      "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    label: lower ? lower.toUpperCase() : "文档",
  };
}

export const SummaryPanel: React.FC<SummaryPanelProps> = ({
  selectedDate,
  width,
  expandedFull,
  attachmentsOpen,
  attachmentsHeight,
  onToggleExpandFull,
  onCollapseSelf,
  onToggleAttachmentsOpen,
  onResizeAttachmentsHeight,
  onCommitAttachmentsHeight,
  onResetAttachmentsHeight,
  summary,
  dayTasks,
  attachments,
  isDraggingFileOver,
  onSaveSummary,
  onPickAndUploadDocs,
  onPreviewAttachment,
  onOpenAttachmentExternal,
  onRevealAttachment,
  onDeleteAttachment,
}) => {
  const [draft, setDraft] = useState(summary?.content ?? "");
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const timerRef = useRef<number | null>(null);
  const lastSavedRef = useRef<string>(summary?.content ?? "");
  const activeDateRef = useRef<string>(selectedDate);
  const draftRef = useRef<string>(draft);
  draftRef.current = draft;
  const onSaveSummaryRef = useRef(onSaveSummary);
  onSaveSummaryRef.current = onSaveSummary;

  // Flush pending draft on date switch and sync incoming summary
  useEffect(() => {
    if (activeDateRef.current !== selectedDate) {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      const prevDate = activeDateRef.current;
      const prevDraft = draftRef.current;
      if (prevDraft !== lastSavedRef.current) {
        void onSaveSummaryRef.current(prevDate, prevDraft);
      }
      activeDateRef.current = selectedDate;
      const incoming = summary?.content ?? "";
      setDraft(incoming);
      draftRef.current = incoming;
      lastSavedRef.current = incoming;
      setSaveState("idle");
    } else if (
      summary?.content !== undefined &&
      summary.content !== lastSavedRef.current &&
      draft === lastSavedRef.current
    ) {
      setDraft(summary.content);
      draftRef.current = summary.content;
      lastSavedRef.current = summary.content;
    }
  }, [selectedDate, summary?.content, draft]);

  // Flush unsaved draft on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
      if (draftRef.current !== lastSavedRef.current) {
        void onSaveSummaryRef.current(activeDateRef.current, draftRef.current);
      }
    };
  }, []);

  const triggerSave = async (date: string, text: string) => {
    if (text === lastSavedRef.current) return;
    setSaveState("saving");
    try {
      await onSaveSummary(date, text);
      lastSavedRef.current = text;
      setSaveState("saved");
    } catch {
      setSaveState("idle");
    }
  };

  const handleChange = (val: string) => {
    setDraft(val);
    setSaveState("saving");
    if (timerRef.current) window.clearTimeout(timerRef.current);
    const targetDate = selectedDate;
    timerRef.current = window.setTimeout(() => {
      void triggerSave(targetDate, val);
    }, 600);
  };

  const handleManualSave = () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    void triggerSave(selectedDate, draft);
  };

  const completedTasks = useMemo(
    () => dayTasks.filter((t) => t.completed),
    [dayTasks]
  );

  const insertCompletedTasks = () => {
    if (completedTasks.length === 0) return;
    const lines = completedTasks.map((t) => {
      const range = formatTimeRange(t.startTime, t.endTime);
      const main = range ? `- [${range}] ${t.title}` : `- ${t.title}`;
      const subLines = (t.subtasks ?? [])
        .filter((s) => s.completed)
        .map((s) => `  - ${s.title}`);
      return subLines.length > 0 ? `${main}\n${subLines.join("\n")}` : main;
    });
    const block = `### 今日完成\n${lines.join("\n")}\n\n### 复盘与明日计划\n- `;
    const next = draft.trim() ? `${draft.trim()}\n\n${block}` : block;
    handleChange(next);
    setMode("edit");
  };

  return (
    <aside
      style={expandedFull ? undefined : { width: `${width}px` }}
      className={`flex h-full min-w-0 flex-col bg-[#FAFBFC] dark:bg-[#11161F] ${
        expandedFull ? "flex-1" : "shrink-0"
      }`}
    >
      {/* Summary Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 px-4 py-3.5 dark:border-slate-800/80">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="shrink-0 text-sm font-semibold text-slate-800 dark:text-slate-100">
            每日总结
          </h2>
          {expandedFull && (
            <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[11px] font-medium text-sky-600 tabular-nums dark:bg-sky-500/15 dark:text-sky-300">
              {selectedDate}
            </span>
          )}
          {saveState === "saving" && (
            <span className="truncate text-[11px] text-slate-400">保存中...</span>
          )}
          {saveState === "saved" && (
            <span className="flex shrink-0 items-center gap-0.5 text-[11px] text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-3 w-3" />
              已保存
            </span>
          )}
          {saveState === "idle" && summary?.updatedAt && (
            <span className="truncate text-[11px] text-slate-400 tabular-nums">
              {formatTimeShort(summary.updatedAt)} 更新
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {completedTasks.length > 0 && (
            <button
              type="button"
              onClick={insertCompletedTasks}
              title="将今日已完成的计划一键插入总结"
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-sky-600 transition hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-500/15"
            >
              <ListChecks className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">引入已完成</span>
            </button>
          )}

          <div className="flex rounded-lg border border-slate-200/80 bg-slate-100/70 p-0.5 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setMode("edit")}
              className={`flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                mode === "edit"
                  ? "bg-white text-slate-800 shadow-2xs dark:bg-slate-800 dark:text-slate-100"
                  : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
              }`}
            >
              <PenLine className="h-3 w-3" />
              写
            </button>
            <button
              type="button"
              onClick={() => setMode("preview")}
              className={`flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                mode === "preview"
                  ? "bg-white text-slate-800 shadow-2xs dark:bg-slate-800 dark:text-slate-100"
                  : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
              }`}
            >
              <Eye className="h-3 w-3" />
              预览
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleExpandFull}
            title={expandedFull ? "恢复显示日计划面板" : "收起日计划（宽屏写总结）"}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            {expandedFull ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>

          {!expandedFull && (
            <button
              type="button"
              onClick={onCollapseSelf}
              title="收起每日总结面板"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <PanelRightClose className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Editor / Preview Area */}
      <div className="flex min-h-0 flex-1 flex-col px-4 pt-3 pb-2.5">
        {mode === "edit" ? (
          <textarea
            value={draft}
            onChange={(e) => handleChange(e.target.value)}
            onBlur={handleManualSave}
            placeholder="记录今天的工作进展、心得或复盘（支持 Markdown 语法，输入后自动保存）..."
            className="h-full w-full flex-1 resize-none rounded-xl border border-slate-200/70 bg-white p-3.5 text-[13.5px] leading-relaxed text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-sky-400/80 focus:ring-2 focus:ring-sky-500/10 dark:border-slate-800 dark:bg-[#151B26] dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        ) : (
          <div className="h-full flex-1 overflow-y-auto rounded-xl border border-slate-200/70 bg-white p-4 text-slate-800 dark:border-slate-800 dark:bg-[#151B26] dark:text-slate-100">
            {draft.trim() ? (
              <div className="md-prose">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{draft}</ReactMarkdown>
              </div>
            ) : (
              <p className="text-xs text-slate-400 dark:text-slate-500">
                暂无总结内容，切换回「写」开始记录吧。
              </p>
            )}
          </div>
        )}
      </div>

      {/* Resizable horizontal splitter between Summary editor and Attachments */}
      {attachmentsOpen && (
        <ResizeHandle
          direction="vertical"
          onDelta={(delta) => onResizeAttachmentsHeight(-delta)}
          onDragEnd={onCommitAttachmentsHeight}
          onReset={onResetAttachmentsHeight}
          title="上下拖动调整文档区高度（双击恢复默认）"
        />
      )}

      {/* Document Submission & Archive Zone (collapsible + resizable height) */}
      <div
        style={attachmentsOpen ? { height: `${attachmentsHeight}px` } : undefined}
        className={`flex shrink-0 flex-col px-4 ${
          attachmentsOpen
            ? "pt-2.5 pb-3.5"
            : "border-t border-slate-200/75 py-2.5 dark:border-slate-800/80"
        }`}
      >
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onToggleAttachmentsOpen}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 transition hover:text-sky-600 dark:text-slate-200 dark:hover:text-sky-400"
          >
            {attachmentsOpen ? (
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
            )}
            <span>总结文档归档</span>
            {attachments.length > 0 && (
              <span className="rounded-full bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                {attachments.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onPickAndUploadDocs(selectedDate)}
            className="flex items-center gap-1 rounded-lg bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-600 transition hover:bg-sky-500/20 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/25"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>提交文档</span>
          </button>
        </div>

        {attachmentsOpen && (
          <>
            <div
              onClick={() => onPickAndUploadDocs(selectedDate)}
              className={`mt-2 shrink-0 cursor-pointer rounded-xl border border-dashed px-3 py-2 text-center transition ${
                isDraggingFileOver
                  ? "border-sky-500 bg-sky-50/90 text-sky-700 dark:bg-sky-500/20 dark:text-sky-200"
                  : "border-slate-300/80 bg-white/70 text-slate-400 hover:border-sky-400 hover:text-slate-600 dark:border-slate-700/80 dark:bg-slate-900/40 dark:text-slate-500 dark:hover:border-sky-500/60 dark:hover:text-slate-300"
              }`}
            >
              <p className="text-[11.5px]">
                {isDraggingFileOver
                  ? "松开鼠标，立即将文档归档到当天"
                  : "拖拽 Word / PDF / Markdown / 图片到窗口，或点击提交文档"}
              </p>
            </div>

            {attachments.length > 0 && (
              <div className="mt-2 min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
                {attachments.map((att) => {
                  const badge = getDocBadge(att.extension);
                  return (
                    <div
                      key={att.id}
                      onClick={() => onPreviewAttachment(att)}
                      className="group flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200/75 bg-white px-2.5 py-2 transition hover:border-sky-300 hover:shadow-2xs dark:border-slate-800 dark:bg-[#151B26] dark:hover:border-sky-500/40"
                    >
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${badge.colorClass}`}
                      >
                        {badge.icon}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-medium text-slate-800 dark:text-slate-100">
                          {att.originalName}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[10.5px] text-slate-400 tabular-nums dark:text-slate-500">
                          <span>{badge.label}</span>
                          <span>{formatFileSize(att.fileSize)}</span>
                          <span>{formatTimeShort(att.createdAt)}</span>
                        </div>
                      </div>
                      <div
                        className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onOpenAttachmentExternal(att.id)}
                          title="用系统默认程序打开"
                          className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-sky-500/15 dark:hover:text-sky-300"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRevealAttachment(att.id)}
                          title="在文件夹中定位"
                          className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteAttachment(att.id)}
                          title="移除此归档文档"
                          className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
};
