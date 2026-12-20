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

export const AuthModal: React.FC<{ adminOnlyNotice?: boolean }> = ({
  adminOnlyNotice = false,
}) => {
  const {
    cloudConfigured,
    signInDemo,
    signInSupabase,
    signUpSupabase,
    signInWithGoogle,
    configureSupabase,
  } = useWorkspace();

  const existingCfg = getSupabaseConfig();
  const [mode, setMode] = useState<'demo' | 'signin' | 'signup'>(
    cloudConfigured ? 'signin' : 'demo'
  );
  const [name, setName] = useState('');
  const [demoEmail, setDemoEmail] = useState('');
  const [role, setRole] = useState<AuthUser['role']>('Member');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [showCloudSetup, setShowCloudSetup] = useState(false);
  const [sbUrl, setSbUrl] = useState(existingCfg.url);
  const [sbKey, setSbKey] = useState(existingCfg.anonKey);

  const handleDemo = (e: React.FormEvent) => {
    e.preventDefault();
    signInDemo(name.trim() || 'Thành viên TTKT', role, demoEmail.trim());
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

  const handleGoogleLogin = async () => {
    setSubmitting(true);
    setFeedback(null);
    const res = await signInWithGoogle();
    if (!res.ok) setFeedback({ text: res.message, isError: true });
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
              Điều hành Team Truyền thông & Kỹ thuật
            </p>
          </div>

          <ul className="mt-8 space-y-3 text-sm text-white/90">
            <li className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Đa chương trình, tùy biến giao diện</span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Task, Content & Duyệt bài</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Cloud className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Vercel + Supabase Realtime</span>
            </li>
          </ul>

          <p className="mt-8 text-xs text-white/75">
            Chỉn chu • Đúng giờ • Rõ ràng
          </p>
        </div>

        {/* Right auth form */}
        <div className="flex flex-col justify-center p-7 sm:p-9 md:col-span-3">
          <div className="mb-6">
            <h2 className="text-xl font-extrabold text-slate-900">
              {adminOnlyNotice ? 'Admin Console' : 'Đăng nhập'}
            </h2>
            {adminOnlyNotice && (
              <p className="mt-1 text-sm text-slate-500">
                Chỉ dành cho tài khoản Owner.
              </p>
            )}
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
              Đăng nhập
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
                <label htmlFor="auth-demo-name" className={labelCls}>Tên hiển thị</label>
                <input
                  id="auth-demo-name"
                  type="text"
                  className={inputCls}
                  placeholder="Minh Quân"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="auth-demo-email" className={labelCls}>Email (tùy chọn)</label>
                <input
                  id="auth-demo-email"
                  type="email"
                  className={inputCls}
                  placeholder="email@example.com"
                  value={demoEmail}
                  onChange={(e) => setDemoEmail(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="auth-demo-role" className={labelCls}>Vai trò</label>
                <select
                  id="auth-demo-role"
                  className={inputCls}
                  value={role}
                  onChange={(e) => setRole(e.target.value as AuthUser['role'])}
                >
                  <option value="Leader">Leader</option>
                  <option value="Vice-Leader">Vice-Leader</option>
                  <option value="Member">Member</option>
                  <option value="Viewer">Viewer</option>
                </select>
              </div>
              <button type="submit" className={`${primaryBtnCls} w-full py-2.5`}>
                <LogIn className="h-4 w-4" />
                Vào Dashboard
              </button>
            </form>
          ) : (
            <form onSubmit={handleCloudAuth} className="space-y-3.5">
              {!cloudConfigured && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                  Chưa cấu hình Supabase.
                </div>
              )}
              {cloudConfigured && (
                <>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleGoogleLogin()}
                    className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                  >
                    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.95H1.26v3.1A12 12 0 0 0 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.27 14.3a7.22 7.22 0 0 1 0-4.6V6.6H1.26a12 12 0 0 0 0 10.8l4.01-3.1z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.76 0 3.34.6 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.26 6.6l4.01 3.1C6.22 6.86 8.87 4.75 12 4.75z"
                      />
                    </svg>
                    Tiếp tục với Google
                  </button>
                  <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <span className="h-px flex-1 bg-slate-200" />
                    <span>hoặc dùng Email</span>
                    <span className="h-px flex-1 bg-slate-200" />
                  </div>
                </>
              )}
              {mode === 'signup' && (
                <div>
                  <label htmlFor="auth-cloud-name" className={labelCls}>Họ và tên</label>
                  <input
                    id="auth-cloud-name"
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
                <label htmlFor="auth-cloud-email" className={labelCls}>Email</label>
                <input
                  id="auth-cloud-email"
                  type="email"
                  required
                  className={inputCls}
                  placeholder="ten@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="auth-cloud-password" className={labelCls}>Mật khẩu</label>
                <input
                  id="auth-cloud-password"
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
                  ? 'Đăng nhập'
                  : 'Tạo tài khoản'}
              </button>
            </form>
          )}

          {/* Expandable quick Supabase config (only shown before cloud is configured) */}
          {!cloudConfigured && (
          <div className="mt-6 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setShowCloudSetup((s) => !s)}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-slate-800 cursor-pointer"
            >
              <Database className="h-3.5 w-3.5" />
              {showCloudSetup ? 'Ẩn cấu hình Supabase' : 'Cấu hình Supabase'}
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
          )}
        </div>
      </div>
    </div>
  );
};
