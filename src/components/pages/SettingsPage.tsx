import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Cloud,
  Copy,
  Database,
  Download,
  Lock,
  Mail,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { AuthUser, ModuleKey, NotificationSettings } from '../../types/dashboard';
import { NAV_ITEMS } from '../Sidebar';
import { COLOR_PRESETS } from '../CreateProgramModal';
import { getSupabaseClient, getSupabaseConfig } from '../../lib/supabase';
import { getNotificationSettings } from '../../lib/notifications';
import { PERMISSION_MATRIX, ROLE_META, getPermissions } from '../../lib/permissions';
import {
  Badge,
  SectionHeader,
  inputCls,
  labelCls,
  primaryBtnCls,
  secondaryBtnCls,
} from '../ui/Modal';

export const SettingsPage: React.FC = () => {
  const {
    user,
    activeProgram,
    programs,
    updateActiveProgram,
    pushNotification,
    duplicateProgramStructure,
    deleteProgram,
    resetSampleProgram,
    exportProgramJson,
    importProgramJson,
    configureSupabase,
    refreshFromCloud,
    cloudSource,
    syncStatus,
    notify,
  } = useWorkspace();
  const perms = getPermissions(user?.role || 'Viewer');

  const [cloudProfiles, setCloudProfiles] = useState<
    { id: string; full_name: string | null; role: AuthUser['role'] }[]
  >([]);
  const [profilesLoading, setProfilesLoading] = useState(false);

  const loadCloudProfiles = async () => {
    const client = getSupabaseClient();
    if (!client || user?.mode !== 'supabase' || !perms.canManageCloudAndRoles) return;
    setProfilesLoading(true);
    try {
      const { data } = await client
        .from('ttkt_profiles')
        .select('id, full_name, role')
        .order('updated_at', { ascending: false });
      if (data) {
        setCloudProfiles(
          data as { id: string; full_name: string | null; role: AuthUser['role'] }[]
        );
      }
    } catch {
      // ignore if profiles table missing
    } finally {
      setProfilesLoading(false);
    }
  };

  useEffect(() => {
    void loadCloudProfiles();
  }, [user?.mode, perms.canManageCloudAndRoles]);

  const updateProfileRole = async (profileId: string, role: AuthUser['role']) => {
    const client = getSupabaseClient();
    if (!client) return;
    const { error } = await client
      .from('ttkt_profiles')
      .update({ role, updated_at: new Date().toISOString() })
      .eq('id', profileId);
    if (error) {
      notify(`Không cập nhật được quyền: ${error.message}`, 'error');
      return;
    }
    setCloudProfiles((prev) =>
      prev.map((p) => (p.id === profileId ? { ...p, role } : p))
    );
    notify(`Đã cập nhật vai trò thành ${role}.`);
  };

  const { config } = activeProgram;
  const [name, setName] = useState(config.name);
  const [code, setCode] = useState(config.code);
  const [orgName, setOrgName] = useState(config.orgName);
  const [tagline, setTagline] = useState(config.tagline);
  const [period, setPeriod] = useState(config.period);
  const [eventDate, setEventDate] = useState(config.eventDate || '');
  const [hashtag, setHashtag] = useState(config.hashtag || '');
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
    setBudget(String(config.budget));
    setPrimaryColor(config.primaryColor);
    setAccentColor(config.accentColor);
    setExternalTeamsText(config.externalTeams.join('\n'));
    setTaskSectionsText(config.taskSections.join('\n'));
    setPlatformsText(config.platforms.join('\n'));
  }

  // Supabase config state
  const existingSb = getSupabaseConfig();
  const [sbUrl, setSbUrl] = useState(existingSb.url);
  const [sbKey, setSbKey] = useState(existingSb.anonKey);
  const [sbTesting, setSbTesting] = useState(false);
  const [sbMsg, setSbMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const notifCfg = getNotificationSettings(config);
  const updateNotifCfg = (patch: Partial<NotificationSettings>) => {
    updateActiveProgram((prev) => ({
      ...prev,
      config: {
        ...prev.config,
        notificationSettings: {
          ...getNotificationSettings(prev.config),
          ...patch,
        },
      },
    }));
  };

  const handleTestEmail = async () => {
    const recipient = user?.email || activeProgram.members[0]?.email || '';
    const res = await pushNotification({
      type: 'task_assigned',
      title: `[${config.code}] Email thử nghiệm từ TTKT Hub`,
      message: 'Đây là thông báo kiểm tra hệ thống gửi email tự động & nhắc hạn.',
      recipientName: user?.name || 'Thành viên test',
      recipientEmail: recipient,
      ccEmails: [],
      actorName: user?.name || 'TTKT Hub Bot',
      targetTab: 'settings',
      emailSubject: `[${config.code}] Test thông báo email tự động`,
      emailBody: 'Xin chào!\nHệ thống thông báo task của TTKT Hub đã sẵn sàng hoạt động.',
    });
    notify(
      res.emailStatus === 'sent'
        ? `Đã gửi email test thành công tới ${recipient}!`
        : `Đã tạo thông báo test! (${res.emailNote})`,
      res.emailStatus === 'sent' ? 'success' : 'info'
    );
  };

  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importProgramJson(String(reader.result || ''));
      if (!res.ok) notify(res.message, 'error');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSaveSupabase = async () => {
    setSbTesting(true);
    setSbMsg(null);
    const res = await configureSupabase(sbUrl, sbKey);
    setSbMsg({ text: res.message, ok: res.ok });
    setSbTesting(false);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Cài đặt, Phân quyền & Free Hosting"
        subtitle="Cá nhân hóa Dashboard cho mọi chương trình, kiểm tra phân quyền RBAC và kết nối Supabase Cloud miễn phí."
      />

      {!perms.canManagePrograms && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          <Lock className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Bạn đang xem với vai trò <strong>{user?.role}</strong>. Các tùy chỉnh chương trình, bật/tắt module và cấu hình Cloud chỉ dành cho <strong>Leader / Vice-Leader</strong>.
          </span>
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
            <div>
              <h2 className="text-base font-bold text-slate-900">Tùy biến chương trình hiện tại</h2>
              <p className="text-xs text-slate-500">
                Đổi tên, mã viết tắt, màu thương hiệu, phân ban và kênh đăng — áp dụng ngay lập tức.
              </p>
            </div>
          </div>
          {perms.canManagePrograms && (
            <button type="submit" className={primaryBtnCls}>
              <Save className="h-4 w-4" /> Lưu cấu hình
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className={labelCls}>Tên chương trình</label>
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Mã viết tắt (Code)</label>
            <input
              className={`${inputCls} uppercase font-mono`}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          </div>
          <div>
            <label className={labelCls}>Tên team / Đơn vị tổ chức</label>
            <input className={inputCls} value={orgName} onChange={(e) => setOrgName(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Thời gian chạy</label>
            <input className={inputCls} value={period} onChange={(e) => setPeriod(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Ngày sự kiện chính (Đếm ngược D-day)</label>
            <input
              type="date"
              className={inputCls}
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>Tagline / Slogan</label>
            <input className={inputCls} value={tagline} onChange={(e) => setTagline(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Hashtag mặc định</label>
            <input className={inputCls} value={hashtag} onChange={(e) => setHashtag(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Ngân sách dự kiến (VNĐ)</label>
            <input
              type="number"
              min={0}
              className={inputCls}
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
            />
          </div>
        </div>

        {/* Theme Colors */}
        <div className="space-y-3">
          <label className={labelCls}>Bảng màu thương hiệu (Presets & Color Picker)</label>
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
            <label className={labelCls}>Phân ban Task (mỗi dòng 1 mục)</label>
            <textarea
              rows={4}
              className={inputCls}
              value={taskSectionsText}
              onChange={(e) => setTaskSectionsText(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>Ban phối hợp / Đặt bài (mỗi dòng 1 ban)</label>
            <textarea
              rows={4}
              className={inputCls}
              value={externalTeamsText}
              onChange={(e) => setExternalTeamsText(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>Kênh đăng Content (mỗi dòng 1 kênh)</label>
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
        <h2 className="text-base font-bold text-slate-900">Bật / tắt module trên thanh menu</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Ẩn bớt các tab không cần thiết nếu chương trình quy mô nhỏ. Dữ liệu vẫn được giữ nguyên.
        </p>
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

      {/* 3. Supabase Cloud & Free Hosting */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="h-5 w-5 brand-text" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Đồng bộ Cloud & Đăng nhập Online (Supabase Free Tier)
              </h2>
              <p className="text-xs text-slate-500">
                Kết hợp Vercel Free + Supabase Free (0đ/tháng) để cả team đăng nhập và cập nhật trực tiếp realtime.
              </p>
            </div>
          </div>
          <Badge tone={syncStatus === 'synced' ? 'emerald' : syncStatus === 'error' ? 'rose' : 'slate'}>
            <Database className="h-3 w-3" />
            {syncStatus === 'synced'
              ? 'Đã đồng bộ Cloud'
              : syncStatus === 'syncing'
              ? 'Đang đồng bộ'
              : syncStatus === 'error'
              ? 'Lỗi kết nối'
              : 'Local Mode'}
          </Badge>
        </div>

        {cloudSource === 'env' && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
            Đang sử dụng biến môi trường Vercel / `.env.local`. Mọi thành viên truy cập website sẽ tự động kết nối cùng database này.
          </div>
        )}

        {sbMsg && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              sbMsg.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            {sbMsg.text}
          </div>
        )}

        <div className="grid gap-3.5 md:grid-cols-2">
          <div>
            <label className={labelCls}>Supabase Project URL</label>
            <input
              type="url"
              className={inputCls}
              placeholder="https://xxxxx.supabase.co"
              value={sbUrl}
              onChange={(e) => setSbUrl(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>Supabase Anon Public Key</label>
            <input
              type="text"
              className={inputCls}
              placeholder="eyJhbGciOi..."
              value={sbKey}
              onChange={(e) => setSbKey(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={sbTesting || !perms.canManageCloudAndRoles}
            onClick={handleSaveSupabase}
            className={primaryBtnCls}
          >
            <CheckCircle2 className="h-4 w-4" />
            {sbTesting ? 'Đang kiểm tra...' : 'Lưu & Kiểm tra kết nối'}
          </button>
          <button
            type="button"
            onClick={() => void refreshFromCloud()}
            className={secondaryBtnCls}
          >
            <RefreshCw className="h-4 w-4" /> Đồng bộ lại ngay
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600 space-y-1">
          <p className="font-bold text-slate-800">Tóm tắt 3 bước deploy miễn phí (chi tiết trong DEPLOY_GUIDE.md):</p>
          <p>1. Tạo project miễn phí tại <strong>supabase.com</strong> → mở SQL Editor → dán & chạy file <code>supabase/schema.sql</code>.</p>
          <p>2. Đưa thư mục source code này lên <strong>GitHub</strong> → Import vào <strong>vercel.com</strong> (Hobby plan miễn phí).</p>
          <p>3. Thêm 2 Environment Variables: <code>VITE_SUPABASE_URL</code> và <code>VITE_SUPABASE_ANON_KEY</code> rồi nhấn Deploy!</p>
        </div>
      </div>

      {/* 4. Automated Task Notifications & Email */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 brand-text" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Thông báo Task & Gửi Email tự động
              </h2>
              <p className="text-xs text-slate-500">
                Tự nhắc giao task, sắp hết hạn, trễ hạn (CC email dự phòng), khi member nộp bài hoặc khi Lead/Vice feedback.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleTestEmail()}
            className={secondaryBtnCls}
          >
            <Mail className="h-4 w-4" /> Gửi thông báo test
          </button>
        </div>

        <fieldset disabled={!perms.canManagePrograms} className="space-y-4 disabled:opacity-75">
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label className={labelCls}>Chế độ gửi Email</label>
              <select
                className={inputCls}
                value={notifCfg.emailProvider}
                onChange={(e) =>
                  updateNotifCfg({
                    emailProvider: e.target.value as NotificationSettings['emailProvider'],
                  })
                }
              >
                <option value="vercel_resend">Vercel API + Resend (3.000 mail/tháng free)</option>
                <option value="webhook">Webhook (Google Apps Script Gmail / n8n)</option>
                <option value="mailto_only">Chỉ tạo nút Mở Mail nhanh</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Tên người gửi</label>
              <input
                className={inputCls}
                value={notifCfg.senderName}
                onChange={(e) => updateNotifCfg({ senderName: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Nhắc trước hạn (số ngày)</label>
              <input
                type="number"
                min={0}
                max={14}
                className={inputCls}
                value={notifCfg.remindDaysBefore}
                onChange={(e) =>
                  updateNotifCfg({ remindDaysBefore: Math.max(0, Number(e.target.value) || 0) })
                }
              />
            </div>
          </div>

          {notifCfg.emailProvider === 'webhook' && (
            <div>
              <label className={labelCls}>Webhook URL (Google Apps Script Web App URL)</label>
              <input
                type="url"
                className={inputCls}
                placeholder="https://script.google.com/macros/s/.../exec"
                value={notifCfg.webhookUrl}
                onChange={(e) => updateNotifCfg({ webhookUrl: e.target.value })}
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs font-semibold text-slate-700">
            {[
              { key: 'autoEmailEnabled', label: 'Bật tự động gửi Email khi có sự kiện' },
              { key: 'ccBackupOnOverdue', label: 'Tự CC email dự phòng khi task trễ hạn' },
              { key: 'notifyOnAssign', label: 'Báo P.I.C khi được giao task mới' },
              { key: 'notifyOnSubmit', label: 'Báo Lead/Vice khi Member nộp bài / chờ duyệt' },
              { key: 'notifyOnFeedback', label: 'Báo P.I.C khi có Feedback mới' },
              { key: 'notifyOnDeadline', label: 'Quét & nhắc task sắp hết hạn / trễ hạn' },
            ].map((opt) => (
              <label
                key={opt.key}
                className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5"
              >
                <input
                  type="checkbox"
                  checked={Boolean(notifCfg[opt.key as keyof NotificationSettings])}
                  onChange={(e) =>
                    updateNotifCfg({ [opt.key]: e.target.checked } as Partial<NotificationSettings>)
                  }
                  className="h-4 w-4 accent-[var(--brand-primary)]"
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      {/* 5. RBAC Permission Matrix & Cloud Role Manager */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 brand-text" />
            <div>
              <h2 className="text-base font-bold text-slate-900">Phân quyền thành viên (RBAC)</h2>
              <p className="text-xs text-slate-500">
                Vai trò hiện tại của bạn: <strong className="brand-text">{user?.role}</strong> — {user ? ROLE_META[user.role]?.shortDesc : ''}
              </p>
            </div>
          </div>
          {user?.mode === 'local' && (
            <Badge tone="sky">Đổi nhanh vai trò ở góc dưới thanh menu trái để test</Badge>
          )}
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[620px] text-left text-xs">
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
                      {ok ? (
                        <span className="text-emerald-600">✓</span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {user?.mode === 'supabase' && perms.canManageCloudAndRoles && (
          <div className="space-y-2 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800">
                Quản lý tài khoản Cloud ({cloudProfiles.length})
              </h3>
              <button
                type="button"
                onClick={() => void loadCloudProfiles()}
                className={secondaryBtnCls}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${profilesLoading ? 'animate-spin' : ''}`} />
                Tải lại
              </button>
            </div>
            {cloudProfiles.length === 0 ? (
              <p className="text-xs text-slate-500">
                Chưa có hồ sơ nào trong bảng <code>ttkt_profiles</code>. Hãy chạy bản cập nhật <code>supabase/schema.sql</code> để kích hoạt tự động tạo hồ sơ khi đăng ký.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {cloudProfiles.map((pf) => (
                  <div key={pf.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                    <div>
                      <p className="font-bold text-slate-800">{pf.full_name || 'Thành viên'}</p>
                      <p className="font-mono text-[10px] text-slate-400">{pf.id.slice(0, 8)}…</p>
                    </div>
                    <select
                      value={pf.role}
                      disabled={pf.id === user.id}
                      onChange={(e) => void updateProfileRole(pf.id, e.target.value as AuthUser['role'])}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-bold text-slate-700 disabled:opacity-60"
                    >
                      <option value="Leader">Leader</option>
                      <option value="Vice-Leader">Vice-Leader</option>
                      <option value="Member">Member</option>
                      <option value="Viewer">Viewer</option>
                    </select>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 5. Program Lifecycle & Backup */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-base font-bold text-slate-900">Sao lưu & Quản lý chương trình</h2>
        <div className="flex flex-wrap gap-2.5">
          {perms.canManagePrograms && (
            <button type="button" onClick={handleDuplicate} className={secondaryBtnCls}>
              <Copy className="h-4 w-4" /> Nhân bản cấu trúc sang mùa mới
            </button>
          )}
          <button type="button" onClick={exportProgramJson} className={secondaryBtnCls}>
            <Download className="h-4 w-4" /> Xuất sao lưu JSON
          </button>
          {perms.canManagePrograms && (
            <>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={secondaryBtnCls}
              >
                <Upload className="h-4 w-4" /> Nhập từ file JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                onChange={handleImportFile}
                className="hidden"
              />
              <button type="button" onClick={resetSampleProgram} className={secondaryBtnCls}>
                <RotateCcw className="h-4 w-4" /> Khôi phục dữ liệu mẫu
              </button>
            </>
          )}
          {perms.canDeleteProgram && programs.length > 1 && (
            <button
              type="button"
              onClick={() => void deleteProgram(config.id)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" /> Xóa chương trình này
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
