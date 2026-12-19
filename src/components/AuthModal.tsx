import React, { useState } from 'react';
import {
  Cloud,
  Database,
  Layers,
  Lock,
  LogIn,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { AuthUser } from '../types/dashboard';
import { getSupabaseConfig } from '../lib/supabase';
import { inputCls, labelCls, primaryBtnCls, secondaryBtnCls } from './ui/Modal';

export const AuthModal: React.FC = () => {
  const {
    cloudConfigured,
    signInDemo,
    signInSupabase,
    signUpSupabase,
    configureSupabase,
  } = useWorkspace();

  const existingCfg = getSupabaseConfig();
  const [mode, setMode] = useState<'demo' | 'signin' | 'signup'>(
    cloudConfigured ? 'signin' : 'demo'
  );
  const [name, setName] = useState('');
  const [role, setRole] = useState<AuthUser['role']>('Leader');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [showCloudSetup, setShowCloudSetup] = useState(false);
  const [sbUrl, setSbUrl] = useState(existingCfg.url);
  const [sbKey, setSbKey] = useState(existingCfg.anonKey);

  const handleDemo = (e: React.FormEvent) => {
    e.preventDefault();
    signInDemo(name.trim() || 'Thành viên TTKT', role);
  };

  const handleCloudAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    const res =
      mode === 'signin'
        ? await signInSupabase(email, password)
        : await signUpSupabase(email, password, name);
    setFeedback({ text: res.message, isError: !res.ok });
    setSubmitting(false);
  };

  const handleSaveCloud = async () => {
    setSubmitting(true);
    setFeedback(null);
    const res = await configureSupabase(sbUrl, sbKey);
    setFeedback({ text: res.message, isError: !res.ok });
    if (res.ok && sbUrl.trim() && sbKey.trim()) {
      setMode('signin');
    }
    setSubmitting(false);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl md:grid-cols-5">
        {/* Left brand panel */}
        <div className="brand-gradient relative flex flex-col justify-between p-8 text-white md:col-span-2">
          <div>
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20 backdrop-blur">
              <Layers className="h-6 w-6 text-white" />
            </div>
            <h1 className="mt-5 text-2xl font-extrabold leading-tight tracking-tight">
              TTKT Hub
            </h1>
            <p className="mt-1.5 text-sm font-medium text-white/90">
              Hệ thống điều hành dùng chung cho Team Truyền thông & Kỹ thuật
            </p>
          </div>

          <ul className="mt-8 space-y-3 text-sm text-white/90">
            <li className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Đa chương trình, tùy biến tên, mã, màu sắc và bật/tắt module</span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Quy chế chuẩn TTKT, Task Kanban, Content −7/−5 ngày & Duyệt bài</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Cloud className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Sẵn sàng hosting miễn phí (Vercel + Supabase Realtime)</span>
            </li>
          </ul>

          <p className="mt-8 text-xs text-white/75">
            Chỉn chu • Đúng giờ • Rõ ràng
          </p>
        </div>

        {/* Right auth form */}
        <div className="flex flex-col justify-center p-7 sm:p-9 md:col-span-3">
          <div className="mb-6">
            <h2 className="text-xl font-extrabold text-slate-900">Đăng nhập Workspace</h2>
            <p className="mt-1 text-sm text-slate-500">
              {cloudConfigured
                ? 'Đã kết nối Supabase Cloud — đăng nhập để đồng bộ realtime cùng team.'
                : 'Dùng ngay chế độ Local Workspace hoặc kết nối Supabase miễn phí.'}
            </p>
          </div>

          <div className="mb-5 flex gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('demo');
                setFeedback(null);
              }}
              className={`flex-1 rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                mode === 'demo' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Vào nhanh (Local)
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setFeedback(null);
              }}
              className={`flex-1 rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                mode === 'signin' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Đăng nhập Cloud
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setFeedback(null);
              }}
              className={`flex-1 rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                mode === 'signup' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Đăng ký
            </button>
          </div>

          {feedback && (
            <div
              className={`mb-4 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                feedback.isError
                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {mode === 'demo' ? (
            <form onSubmit={handleDemo} className="space-y-4">
              <div>
                <label className={labelCls}>Tên hiển thị của bạn</label>
                <input
                  type="text"
                  className={inputCls}
                  placeholder="VD: Minh Quân (TTKT)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div>
                <label className={labelCls}>Vai trò trải nghiệm</label>
                <select
                  className={inputCls}
                  value={role}
                  onChange={(e) => setRole(e.target.value as AuthUser['role'])}
                >
                  <option value="Leader">Leader (Quản trị & Duyệt tất cả)</option>
                  <option value="Vice-Leader">Vice-Leader (Feedback & Điều phối)</option>
                  <option value="Member">Member (Cập nhật task & lịch bận)</option>
                  <option value="Viewer">Viewer (Chỉ xem, không chỉnh sửa)</option>
                </select>
              </div>
              <button type="submit" className={`${primaryBtnCls} w-full py-2.5`}>
                <LogIn className="h-4 w-4" />
                Vào Dashboard ngay
              </button>
              <p className="text-center text-xs text-slate-400">
                Dữ liệu lưu tự động trên trình duyệt này. Có thể bật Supabase Cloud bất cứ lúc nào trong mục Cài đặt.
              </p>
            </form>
          ) : (
            <form onSubmit={handleCloudAuth} className="space-y-3.5">
              {!cloudConfigured && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                  Chưa kết nối Supabase. Hãy bấm <strong>"Cấu hình Supabase"</strong> bên dưới để dán URL & Anon Key miễn phí.
                </div>
              )}
              {mode === 'signup' && (
                <div>
                  <label className={labelCls}>Họ và tên</label>
                  <input
                    type="text"
                    required
                    className={inputCls}
                    placeholder="Nguyễn Văn A"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
              )}
              <div>
                <label className={labelCls}>Email</label>
                <input
                  type="email"
                  required
                  className={inputCls}
                  placeholder="ten@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div>
                <label className={labelCls}>Mật khẩu</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  className={inputCls}
                  placeholder="Ít nhất 6 ký tự"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <button
                type="submit"
                disabled={submitting || !cloudConfigured}
                className={`${primaryBtnCls} w-full py-2.5`}
              >
                {mode === 'signin' ? <Lock className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                {submitting
                  ? 'Đang xử lý...'
                  : mode === 'signin'
                  ? 'Đăng nhập Supabase'
                  : 'Tạo tài khoản mới'}
              </button>
            </form>
          )}

          {/* Expandable quick Supabase config */}
          <div className="mt-6 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setShowCloudSetup((s) => !s)}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-slate-800 cursor-pointer"
            >
              <Database className="h-3.5 w-3.5" />
              {showCloudSetup ? 'Ẩn cấu hình Supabase' : 'Cấu hình Supabase (Đồng bộ online miễn phí)'}
            </button>
            {showCloudSetup && (
              <div className="mt-3 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <input
                  type="url"
                  className={inputCls}
                  placeholder="https://xxxxx.supabase.co"
                  value={sbUrl}
                  onChange={(e) => setSbUrl(e.target.value)}
                />
                <input
                  type="text"
                  className={inputCls}
                  placeholder="Supabase Anon Public Key"
                  value={sbKey}
                  onChange={(e) => setSbKey(e.target.value)}
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    className={secondaryBtnCls}
                    onClick={() => {
                      setSbUrl('');
                      setSbKey('');
                    }}
                  >
                    Xóa
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    className={primaryBtnCls}
                    onClick={handleSaveCloud}
                  >
                    Lưu & Kiểm tra
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
