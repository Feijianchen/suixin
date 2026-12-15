import React, { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ExternalLink,
  FileText,
  FolderOpen,
  Loader2,
  X,
} from "lucide-react";
import { api } from "../services/api";
import type { AttachmentItem, AttachmentPreview } from "../types";
import { formatFileSize } from "../utils/date";

interface PreviewModalProps {
  attachment: AttachmentItem | null;
  onClose: () => void;
}

export const PreviewModal: React.FC<PreviewModalProps> = ({
  attachment,
  onClose,
}) => {
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<AttachmentPreview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!attachment) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [attachment, onClose]);

  useEffect(() => {
    if (!attachment) return;
    let active = true;
    setLoading(true);
    setError(null);
    setPreview(null);
    api
      .readAttachmentPreview(attachment.id)
      .then((res) => {
        if (active) setPreview(res);
      })
      .catch((err) => {
        if (active) setError(String(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attachment]);

  if (!attachment) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-5 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[84vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700/80 dark:bg-[#151B26]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-3.5 dark:border-slate-800">
          <div className="min-w-0 pr-4">
            <h3 className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
              {attachment.originalName}
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
              归档日期：{attachment.date} · 大小：{formatFileSize(attachment.fileSize)}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              onClick={() => api.openAttachmentExternal(attachment.id)}
              className="flex items-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-600"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>系统打开</span>
            </button>
            <button
              onClick={() => api.revealAttachmentInFolder(attachment.id)}
              className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>所在位置</span>
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading && (
            <div className="flex items-center justify-center py-16 text-slate-400">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              <span className="text-xs">正在读取文档...</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-rose-50 p-4 text-xs text-rose-600 dark:bg-rose-500/10 dark:text-rose-300">
              {error}
            </div>
          )}

          {!loading && !error && preview && (
            <>
              {preview.kind === "markdown" && preview.content !== null && (
                <div className="md-prose text-slate-800 dark:text-slate-100">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {preview.content}
                  </ReactMarkdown>
                  {preview.truncated && (
                    <p className="mt-4 text-xs text-amber-600">
                      文件较大，仅展示前 512 KB 内容，请点击右上角「系统打开」查看全文。
                    </p>
                  )}
                </div>
              )}

              {preview.kind === "text" && preview.content !== null && (
                <pre className="overflow-x-auto rounded-xl bg-slate-50 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap text-slate-800 dark:bg-slate-900/70 dark:text-slate-200">
                  {preview.content}
                </pre>
              )}

              {preview.kind === "image" && preview.content && (
                <div className="flex justify-center">
                  <img
                    src={preview.content}
                    alt={attachment.originalName}
                    className="max-h-[65vh] rounded-xl object-contain shadow-xs"
                  />
                </div>
              )}

              {preview.kind === "external" && (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 text-sky-500 dark:bg-sky-500/15 dark:text-sky-300">
                    <FileText className="h-7 w-7" />
                  </div>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                    {attachment.originalName}
                  </p>
                  <p className="mt-1.5 max-w-md text-xs text-slate-500 dark:text-slate-400">
                    该格式（.{attachment.extension || "文件"}）已安全归档至随心本地目录，点击下方按钮即可使用系统默认程序打开阅读或编辑。
                  </p>
                  <button
                    onClick={() => api.openAttachmentExternal(attachment.id)}
                    className="mt-5 flex items-center gap-1.5 rounded-xl bg-sky-500 px-5 py-2 text-xs font-medium text-white shadow-xs hover:bg-sky-600"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>用默认软件打开文档</span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
