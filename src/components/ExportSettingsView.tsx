import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FolderOpen,
  FolderSync,
  PictureInPicture2,
  RotateCcw,
  Sliders,
} from "lucide-react";
import { api } from "../services/api";
import type { AppSettings } from "../types";
import {
  getMonthRangeISO,
  getTodayISO,
  getWeekRangeISO,
  parseISODate,
} from "../utils/date";

interface ExportSettingsViewProps {
  settings: AppSettings;
  dataDir: string;
  dataRevision: number;
  onUpdateSettings: (next: AppSettings) => Promise<void>;
  onDataDirChanged: () => Promise<void>;
  onToggleFloating: () => void;
  onNotifyToast: (msg: string) => void;
}

export const ExportSettingsView: React.FC<ExportSettingsViewProps> = ({
  settings,
  dataDir,
  dataRevision,
  onUpdateSettings,
  onDataDirChanged,
  onToggleFloating,
  onNotifyToast,
}) => {
  const today = getTodayISO();
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [format, setFormat] = useState<"md" | "txt">("md");
  const [includeSummary, setIncludeSummary] = useState(true);
  const [includeAttachments, setIncludeAttachments] = useState(true);
  const [previewText, setPreviewText] = useState("");
  const [copied, setCopied] = useState(false);

  // Settings local draft for text inputs
  const [shortcutDraft, setShortcutDraft] = useState(settings.globalShortcut);
  const [pomoMinsDraft, setPomoMinsDraft] = useState(settings.pomodoroMinutes);
  const [breakMinsDraft, setBreakMinsDraft] = useState(settings.breakMinutes);
  const [shortcutError, setShortcutError] = useState<string | null>(null);

  useEffect(() => {
    setShortcutDraft(settings.globalShortcut);
    setPomoMinsDraft(settings.pomodoroMinutes);
    setBreakMinsDraft(settings.breakMinutes);
  }, [settings]);

  useEffect(() => {
    let active = true;
    const s = startDate <= endDate ? startDate : endDate;
    const e = startDate <= endDate ? endDate : startDate;
    api
      .generateExportText({
        startDate: s,
        endDate: e,
        format,
        includeSummary,
        includeAttachments,
      })
      .then((text) => {
        if (active) setPreviewText(text);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [startDate, endDate, format, includeSummary, includeAttachments, dataRevision]);

  const setPresetRange = (preset: "today" | "week" | "month") => {
    if (preset === "today") {
      setStartDate(today);
      setEndDate(today);
    } else if (preset === "week") {
      const r = getWeekRangeISO(today);
      setStartDate(r.start);
      setEndDate(r.end);
    } else {
      const d = parseISODate(today);
      const r = getMonthRangeISO(d.getFullYear(), d.getMonth());
      setStartDate(r.start);
      setEndDate(r.end);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(previewText);
      setCopied(true);
      onNotifyToast("已复制到剪贴板");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotifyToast("复制失败，请手动选中复制");
    }
  };

  const handleExportFile = async () => {
    const ext = format === "md" ? "md" : "txt";
    const defaultName =
      startDate === endDate
        ? `随心_${startDate}.${ext}`
        : `随心_${startDate}_${endDate}.${ext}`;
    const saved = await api.exportToFile(defaultName, format, previewText);
    if (saved) {
      onNotifyToast("导出文件成功");
    }
  };

  const saveShortcut = async () => {
    setShortcutError(null);
    try {
      await onUpdateSettings({ ...settings, globalShortcut: shortcutDraft.trim() || "Alt+K" });
      onNotifyToast("全局快捷键已更新");
    } catch (err) {
      setShortcutError(String(err));
    }
  };

  const handleChangeDataDir = async () => {
    const picked = await api.pickDirectory("选择新的本地数据存储文件夹");
    if (!picked) return;
    try {
      await api.changeDataDir(picked, true);
      await onDataDirChanged();
      onNotifyToast("已迁移并切换至新的数据目录");
    } catch (err) {
      onNotifyToast(`切换目录失败: ${String(err)}`);
    }
  };

  const handleResetDataDir = async () => {
    try {
      await api.changeDataDir(null, true);
      await onDataDirChanged();
      onNotifyToast("已恢复默认数据目录");
    } catch (err) {
      onNotifyToast(`恢复目录失败: ${String(err)}`);
    }
  };

  return (
    <section className="flex h-full min-w-0 flex-1 overflow-y-auto bg-white p-6 dark:bg-[#0F141C]">
      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-6 pb-8 lg:grid-cols-2">
        {/* Left: Export Card */}
        <div className="flex flex-col rounded-2xl border border-slate-200/80 bg-[#FAFBFC] p-5 dark:border-slate-800/80 dark:bg-[#131923]">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Download className="h-4 w-4 text-sky-500" />
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                计划与总结导出
              </h2>
            </div>
            <div className="flex items-center gap-1 text-[11px]">
              {(
                [
                  { id: "today", label: "今天" },
                  { id: "week", label: "本周" },
                  { id: "month", label: "本月" },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPresetRange(p.id)}
                  className="rounded-md bg-white px-2 py-1 font-medium text-slate-600 ring-1 ring-slate-200/80 hover:text-sky-600 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 tabular-nums outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              />
              <span className="text-slate-400">至</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 tabular-nums outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <label className="flex cursor-pointer items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={includeSummary}
                    onChange={(e) => setIncludeSummary(e.target.checked)}
                    className="accent-sky-500"
                  />
                  <span>包含每日总结</span>
                </label>
                <label className="flex cursor-pointer items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={includeAttachments}
                    onChange={(e) => setIncludeAttachments(e.target.checked)}
                    className="accent-sky-500"
                  />
                  <span>包含归档文档清单</span>
                </label>
              </div>

              <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
                <button
                  onClick={() => setFormat("md")}
                  className={`rounded-md px-2 py-0.5 font-medium ${
                    format === "md"
                      ? "bg-sky-500 text-white"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  Markdown
                </button>
                <button
                  onClick={() => setFormat("txt")}
                  className={`rounded-md px-2 py-0.5 font-medium ${
                    format === "txt"
                      ? "bg-sky-500 text-white"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  纯文本
                </button>
              </div>
            </div>

            <textarea
              readOnly
              value={previewText}
              rows={13}
              className="w-full resize-none rounded-xl border border-slate-200/80 bg-white p-3 font-mono text-[11.5px] leading-relaxed text-slate-700 outline-none dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-300"
            />

            <div className="flex items-center justify-end gap-2">
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? "已复制" : "复制内容"}</span>
              </button>
              <button
                onClick={handleExportFile}
                className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-1.5 font-medium text-white shadow-xs transition hover:bg-sky-600"
              >
                <Download className="h-3.5 w-3.5" />
                <span>导出为 .{format} 文件</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Settings Card */}
        <div className="flex flex-col space-y-4">
          {/* Floating Window & Appearance */}
          <div className="rounded-2xl border border-slate-200/80 bg-[#FAFBFC] p-5 dark:border-slate-800/80 dark:bg-[#131923]">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-sky-500" />
                <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  悬浮窗与偏好设置
                </h2>
              </div>
              <button
                onClick={onToggleFloating}
                className="flex items-center gap-1 rounded-lg bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-600 hover:bg-sky-500/20 dark:text-sky-300"
              >
                <PictureInPicture2 className="h-3.5 w-3.5" />
                <span>切换悬浮窗</span>
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300">
                  悬浮窗透明度（{Math.round(settings.floatingOpacity * 100)}%）
                </span>
                <input
                  type="range"
                  min={45}
                  max={100}
                  value={Math.round(settings.floatingOpacity * 100)}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      floatingOpacity: Number(e.target.value) / 100,
                    })
                  }
                  className="w-36 accent-sky-500"
                />
              </div>

              <label className="flex cursor-pointer items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300">
                  悬浮窗始终置顶
                </span>
                <input
                  type="checkbox"
                  checked={settings.floatingAlwaysOnTop}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      floatingAlwaysOnTop: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-sky-500"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300">
                  关闭主窗口时最小化至系统托盘
                </span>
                <input
                  type="checkbox"
                  checked={settings.closeToTray}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      closeToTray: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-sky-500"
                />
              </label>

              <div className="border-t border-slate-200/70 pt-3 dark:border-slate-800">
                <div className="mb-1.5 text-slate-600 dark:text-slate-300">
                  悬浮窗全局呼出快捷键
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={shortcutDraft}
                    onChange={(e) => setShortcutDraft(e.target.value)}
                    placeholder="例如 Alt+K 或 Ctrl+Shift+K"
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  />
                  <button
                    onClick={saveShortcut}
                    className="rounded-lg bg-slate-800 px-3 py-1.5 font-medium text-white hover:bg-slate-700 dark:bg-sky-500 dark:hover:bg-sky-600"
                  >
                    应用
                  </button>
                </div>
                {shortcutError && (
                  <p className="mt-1 text-[11px] text-rose-500">{shortcutError}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 border-t border-slate-200/70 pt-3 dark:border-slate-800">
                <div>
                  <label className="mb-1 block text-slate-500 dark:text-slate-400">
                    番茄专注默认时长（分）
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={pomoMinsDraft}
                    onChange={(e) => setPomoMinsDraft(Number(e.target.value) || 25)}
                    onBlur={() =>
                      onUpdateSettings({
                        ...settings,
                        pomodoroMinutes: Math.max(1, Math.min(180, pomoMinsDraft)),
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 tabular-nums outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-500 dark:text-slate-400">
                    休息默认时长（分）
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={breakMinsDraft}
                    onChange={(e) => setBreakMinsDraft(Number(e.target.value) || 5)}
                    onBlur={() =>
                      onUpdateSettings({
                        ...settings,
                        breakMinutes: Math.max(1, Math.min(60, breakMinsDraft)),
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 tabular-nums outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Local Data Directory */}
          <div className="rounded-2xl border border-slate-200/80 bg-[#FAFBFC] p-5 text-xs dark:border-slate-800/80 dark:bg-[#131923]">
            <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
              本地数据与隐私
            </h3>
            <p className="mb-3 leading-relaxed text-slate-500 dark:text-slate-400">
              随心完全离线运行，你的所有计划、每日总结、归档文档及每日自动备份均保存在以下本地目录：
            </p>
            <div className="mb-3 rounded-lg border border-slate-200/80 bg-white px-3 py-2 font-mono text-[11px] break-all text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
              {dataDir}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => api.openDataDir()}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>打开数据目录</span>
              </button>
              <button
                onClick={handleChangeDataDir}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <FolderSync className="h-3.5 w-3.5" />
                <span>更改目录并迁移</span>
              </button>
              {settings.customDataDir && (
                <button
                  onClick={handleResetDataDir}
                  className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>恢复默认</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
