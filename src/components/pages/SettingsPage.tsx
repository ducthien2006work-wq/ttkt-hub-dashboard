import React, { useRef, useState } from 'react';
import {
  Copy,
  Download,
  ExternalLink,
  Lock,
  Palette,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModuleKey } from '../../types/dashboard';
import { NAV_ITEMS } from '../Sidebar';
import { COLOR_PRESETS } from '../CreateProgramModal';
import { PERMISSION_MATRIX, ROLE_META, getPermissions } from '../../lib/permissions';
import {
  Badge,
  SectionHeader,
  inputCls,
  labelCls,
  primaryBtnCls,
  secondaryBtnCls,
} from '../ui/Modal';

export const SettingsPage: React.FC<{ onOpenAdmin?: () => void }> = ({ onOpenAdmin }) => {
  const {
    user,
    isAdmin,
    activeProgram,
    updateActiveProgram,
    duplicateProgramStructure,
    exportProgramJson,
    notify,
  } = useWorkspace();
  const perms = getPermissions(user?.role || 'Viewer');

  const { config } = activeProgram;
  const [name, setName] = useState(config.name);
  const [code, setCode] = useState(config.code);
  const [orgName, setOrgName] = useState(config.orgName);
  const [tagline, setTagline] = useState(config.tagline);
  const [period, setPeriod] = useState(config.period);
  const [eventDate, setEventDate] = useState(config.eventDate || '');
  const [hashtag, setHashtag] = useState(config.hashtag || '');
  const [driveFolderUrl, setDriveFolderUrl] = useState(config.driveFolderUrl || '');
  const [budget, setBudget] = useState(String(config.budget));
  const [primaryColor, setPrimaryColor] = useState(config.primaryColor);
  const [accentColor, setAccentColor] = useState(config.accentColor);
  const [externalTeamsText, setExternalTeamsText] = useState(config.externalTeams.join('\n'));
  const [taskSectionsText, setTaskSectionsText] = useState(config.taskSections.join('\n'));
  const [platformsText, setPlatformsText] = useState(config.platforms.join('\n'));

  // Sync form when switching programs
  const lastIdRef = useRef(config.id);
  if (lastIdRef.current !== config.id) {
    lastIdRef.current = config.id;
    setName(config.name);
    setCode(config.code);
    setOrgName(config.orgName);
    setTagline(config.tagline);
    setPeriod(config.period);
    setEventDate(config.eventDate || '');
    setHashtag(config.hashtag || '');
    setDriveFolderUrl(config.driveFolderUrl || '');
    setBudget(String(config.budget));
    setPrimaryColor(config.primaryColor);
    setAccentColor(config.accentColor);
    setExternalTeamsText(config.externalTeams.join('\n'));
    setTaskSectionsText(config.taskSections.join('\n'));
    setPlatformsText(config.platforms.join('\n'));
  }

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    updateActiveProgram((prev) => ({
      ...prev,
      config: {
        ...prev.config,
        name: name.trim() || prev.config.name,
        code: code.trim().toUpperCase() || prev.config.code,
        orgName: orgName.trim(),
        tagline: tagline.trim(),
        period: period.trim(),
        eventDate,
        hashtag: hashtag.trim(),
        driveFolderUrl: driveFolderUrl.trim(),
        budget: Math.max(0, Number(budget) || 0),
        primaryColor,
        accentColor,
        externalTeams: externalTeamsText.split('\n').map((s) => s.trim()).filter(Boolean),
        taskSections: taskSectionsText.split('\n').map((s) => s.trim()).filter(Boolean),
        platforms: platformsText.split('\n').map((s) => s.trim()).filter(Boolean),
      },
    }));
    notify('Đã lưu cấu hình & áp dụng theme mới!');
  };

  const toggleModule = (key: ModuleKey) => {
    if (key === 'overview' || key === 'settings') return;
    updateActiveProgram((prev) => ({
      ...prev,
      config: {
        ...prev.config,
        enabledModules: {
          ...prev.config.enabledModules,
          [key]: prev.config.enabledModules[key] === false ? true : false,
        },
      },
    }));
  };

  const handleDuplicate = () => {
    duplicateProgramStructure(
      config.id,
      `${config.name} (Mùa mới)`,
      `${config.code}2`
    );
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Cài đặt chương trình"
      />

      {/* Owner-only Admin Console shortcut (completely hidden for non-owners) */}
      {isAdmin && onOpenAdmin && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4 text-white shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h2 className="text-sm font-bold">Quản trị hệ thống (/admin)</h2>
          </div>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-slate-900 transition hover:bg-slate-200 cursor-pointer"
          >
            Admin Console <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {!perms.canManagePrograms && (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
          <Lock className="h-4 w-4 shrink-0 text-amber-600" />
          <span>Vai trò <strong>{user?.role}</strong> — chỉ xem cài đặt.</span>
        </div>
      )}

      {/* 1. Program Config & Branding */}
      <form
        onSubmit={handleSaveConfig}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5"
      >
        <fieldset disabled={!perms.canManagePrograms} className="space-y-5 disabled:opacity-75">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <Palette className="h-5 w-5 brand-text" />
              <h2 className="text-base font-bold text-slate-900">Thông tin &amp; Giao diện</h2>
            </div>
            {perms.canManagePrograms && (
              <button type="submit" className={primaryBtnCls}>
                <Save className="h-4 w-4" /> Lưu
              </button>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className={labelCls}>Tên chương trình</label>
              <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Mã</label>
              <input
                className={`${inputCls} uppercase font-mono`}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
              />
            </div>
            <div>
              <label className={labelCls}>Đơn vị / Team</label>
              <input className={inputCls} value={orgName} onChange={(e) => setOrgName(e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Thời gian chạy</label>
              <input className={inputCls} value={period} onChange={(e) => setPeriod(e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Ngày sự kiện</label>
              <input
                type="date"
                className={inputCls}
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>Tagline</label>
              <input className={inputCls} value={tagline} onChange={(e) => setTagline(e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Hashtag</label>
              <input className={inputCls} value={hashtag} onChange={(e) => setHashtag(e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Ngân sách (VNĐ)</label>
              <input
                type="number"
                min={0}
                className={inputCls}
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className={labelCls}>Link thư mục Google Drive chung</label>
              <input
                type="url"
                className={inputCls}
                placeholder="https://drive.google.com/drive/folders/..."
                value={driveFolderUrl}
                onChange={(e) => setDriveFolderUrl(e.target.value)}
              />
            </div>
          </div>

          {/* Theme Colors */}
          <div className="space-y-3">
            <label className={labelCls}>Màu thương hiệu</label>
            <div className="flex flex-wrap gap-2">
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => {
                    setPrimaryColor(preset.primary);
                    setAccentColor(preset.accent);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <span className="flex -space-x-1">
                    <span className="h-3.5 w-3.5 rounded-full border border-white" style={{ backgroundColor: preset.primary }} />
                    <span className="h-3.5 w-3.5 rounded-full border border-white" style={{ backgroundColor: preset.accent }} />
                  </span>
                  {preset.name}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <span>Màu chính:</span>
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="h-8 w-12 cursor-pointer rounded border border-slate-200"
                />
                <code className="font-mono text-xs text-slate-500">{primaryColor}</code>
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <span>Màu phụ:</span>
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="h-8 w-12 cursor-pointer rounded border border-slate-200"
                />
                <code className="font-mono text-xs text-slate-500">{accentColor}</code>
              </label>
            </div>
          </div>

          {/* Custom Lists */}
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label className={labelCls}>Phân ban Task</label>
              <textarea
                rows={4}
                className={inputCls}
                value={taskSectionsText}
                onChange={(e) => setTaskSectionsText(e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>Ban phối hợp</label>
              <textarea
                rows={4}
                className={inputCls}
                value={externalTeamsText}
                onChange={(e) => setExternalTeamsText(e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>Kênh đăng</label>
              <textarea
                rows={4}
                className={inputCls}
                value={platformsText}
                onChange={(e) => setPlatformsText(e.target.value)}
              />
            </div>
          </div>
        </fieldset>
      </form>

      {/* 2. Module Visibility */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-bold text-slate-900">Module hiển thị</h2>
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {NAV_ITEMS.filter((i) => i.key !== 'overview' && i.key !== 'settings').map((item) => {
            const enabled = config.enabledModules[item.key] !== false;
            return (
              <label
                key={item.key}
                className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition ${
                  enabled
                    ? 'border-slate-200 bg-white text-slate-900'
                    : 'border-slate-100 bg-slate-50 text-slate-400'
                }`}
              >
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  disabled={!perms.canManagePrograms}
                  checked={enabled}
                  onChange={() => toggleModule(item.key)}
                  className="h-4 w-4 accent-[var(--brand-primary)] disabled:cursor-not-allowed disabled:opacity-50"
                />
              </label>
            );
          })}
        </div>
      </div>

      {/* 3. Read-only RBAC reference */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 brand-text" />
            <div>
              <h2 className="text-base font-bold text-slate-900">Phân quyền (RBAC)</h2>
            </div>
          </div>
          {user?.mode === 'local' && (
            <Badge tone="sky">{user.role}</Badge>
          )}
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Quyền hạn / Chức năng</th>
                <th className="px-3 py-2.5 text-center">Leader</th>
                <th className="px-3 py-2.5 text-center">Vice-Leader</th>
                <th className="px-3 py-2.5 text-center">Member</th>
                <th className="px-3 py-2.5 text-center">Viewer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {PERMISSION_MATRIX.map((row) => (
                <tr key={row.capability} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 font-medium text-slate-800">{row.capability}</td>
                  {[row.leader, row.viceLeader, row.member, row.viewer].map((ok, i) => (
                    <td key={i} className="px-3 py-2.5 text-center font-bold">
                      {ok ? <span className="text-emerald-600">✓</span> : <span className="text-slate-300">—</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Program Export & Duplicate */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-base font-bold text-slate-900">Sao lưu</h2>
        <div className="flex flex-wrap gap-2.5">
          {perms.canManagePrograms && (
            <button type="button" onClick={handleDuplicate} className={secondaryBtnCls}>
              <Copy className="h-4 w-4" /> Nhân bản
            </button>
          )}
          <button type="button" onClick={exportProgramJson} className={secondaryBtnCls}>
            <Download className="h-4 w-4" /> Xuất JSON
          </button>
        </div>
      </div>
    </div>
  );
};
