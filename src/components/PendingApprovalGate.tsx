import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  LogOut,
  Pencil,
  RefreshCw,
  Send,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { getSupabaseClient } from '../lib/supabase';
import { JoinableProgramSummary } from '../types/dashboard';
import { inputCls, labelCls, primaryBtnCls, secondaryBtnCls } from './ui/Modal';
import { BrandMark } from './ui/BrandMark';

export const PendingApprovalGate: React.FC = () => {
  const { user, signOut, submitJoinRequest, reloadCurrentUser, notify } = useWorkspace();

  const [joinablePrograms, setJoinablePrograms] = useState<JoinableProgramSummary[]>([]);
  const [programsLoading, setProgramsLoading] = useState(true);
  const [editing, setEditing] = useState(
    !user?.onboardingData?.submittedAt || user?.approvalStatus === 'rejected'
  );
  const [submitting, setSubmitting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const ob = user?.onboardingData || {};
  const [programId, setProgramId] = useState(user?.requestedProgramId || '');
  const [fullName, setFullName] = useState(user?.name || '');
  const [nickname, setNickname] = useState(ob.nickname || '');
  const [phone, setPhone] = useState(ob.phone || '');
  const [classUnit, setClassUnit] = useState(ob.classUnit || '');
  const [studentId, setStudentId] = useState(ob.studentId || '');
  const [socialLink, setSocialLink] = useState(ob.socialLink || '');
  const [backupChannel, setBackupChannel] = useState(ob.backupChannel || '');
  const [backupPhone, setBackupPhone] = useState(ob.backupPhone || '');
  const [backupEmail, setBackupEmail] = useState(ob.backupEmail || '');
  const [note, setNote] = useState(ob.note || '');

  useEffect(() => {
    let active = true;
    const loadPrograms = async () => {
      const client = getSupabaseClient();
      if (!client) {
        if (active) setProgramsLoading(false);
        return;
      }
      try {
        const { data } = await client.rpc('list_joinable_programs');
        if (!active) return;
        const list = (data as JoinableProgramSummary[]) || [];
        setJoinablePrograms(list);
        if (!programId && list.length > 0) {
          setProgramId(user?.requestedProgramId || list[0].id);
        }
      } catch {
        // ignore
      } finally {
        if (active) setProgramsLoading(false);
      }
    };
    void loadPrograms();
    return () => {
      active = false;
    };
  }, [programId, user?.requestedProgramId]);

  if (!user) return null;

  const isRejected = user.approvalStatus === 'rejected';
  const wasRemoved = Boolean(user.rejectionReason && /xóa khỏi|thu hồi/i.test(user.rejectionReason));
  const selectedProgram = joinablePrograms.find((p) => p.id === (programId || user.requestedProgramId));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!fullName.trim()) {
      setErrorMsg('Vui lòng nhập họ và tên.');
      return;
    }
    if (!programId && joinablePrograms.length > 0) {
      setErrorMsg('Vui lòng chọn chương trình muốn tham gia.');
      return;
    }
    setSubmitting(true);
    const label = selectedProgram ? `[${selectedProgram.code}] ${selectedProgram.name}` : programId;
    const res = await submitJoinRequest({
      programId,
      programLabel: label,
      fullName: fullName.trim(),
      onboarding: {
        nickname: nickname.trim(),
        phone: phone.trim(),
        classUnit: classUnit.trim(),
        studentId: studentId.trim(),
        socialLink: socialLink.trim(),
        backupChannel: backupChannel.trim(),
        backupPhone: backupPhone.trim(),
        backupEmail: backupEmail.trim(),
        note: note.trim(),
      },
    });
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.message);
      return;
    }
    setEditing(false);
  };

  const handleCheckStatus = async () => {
    setChecking(true);
    await reloadCurrentUser();
    setChecking(false);
    notify('Đã kiểm tra trạng thái duyệt mới nhất.', 'info');
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-2xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="brand-gradient flex items-center justify-between gap-4 px-6 py-5 text-white sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
              <BrandMark variant="glyph" className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-extrabold tracking-tight">
                {editing ? 'Hoàn thiện hồ sơ thành viên' : 'Đang chờ Leader duyệt'}
              </h1>
              <p className="truncate text-xs text-white/85">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/25 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Đăng xuất
          </button>
        </div>

        <div className="p-6 sm:p-8 space-y-5">
          {isRejected && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div>
                <p className="font-bold">
                  {wasRemoved ? 'Quyền truy cập của bạn đã bị thu hồi.' : 'Hồ sơ trước đó chưa được duyệt.'}
                </p>
                {user.rejectionReason && <p className="mt-0.5">Lý do: {user.rejectionReason}</p>}
                <p className="mt-1 text-rose-700">
                  {wasRemoved
                    ? 'Bạn không còn nằm trong danh sách thành viên. Nếu cần tham gia lại, hãy gửi yêu cầu mới để Leader duyệt.'
                    : 'Bạn có thể chỉnh sửa thông tin và gửi lại.'}
                </p>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          {!editing && !isRejected ? (
            <div className="space-y-5">
              <div className="flex flex-col items-center rounded-2xl border border-amber-200 bg-amber-50/70 px-5 py-6 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                  <Clock className="h-6 w-6" />
                </div>
                <h2 className="mt-3 text-base font-extrabold text-slate-900">
                  Hồ sơ đã gửi thành công
                </h2>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-600">
                  Leader / Vice-Leader sẽ kiểm tra thông tin và duyệt bạn vào chương trình. Trang sẽ tự mở ngay khi được duyệt.
                </p>
              </div>

              <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-2">
                <div>
                  <span className="font-semibold text-slate-400">Chương trình</span>
                  <p className="mt-0.5 font-bold text-slate-900">
                    {selectedProgram
                      ? `[${selectedProgram.code}] ${selectedProgram.name}`
                      : user.requestedProgramId || 'Chưa chọn'}
                  </p>
                </div>
                <div>
                  <span className="font-semibold text-slate-400">Họ và tên</span>
                  <p className="mt-0.5 font-bold text-slate-900">
                    {user.name} {ob.nickname ? `(${ob.nickname})` : ''}
                  </p>
                </div>
                <div>
                  <span className="font-semibold text-slate-400">SĐT / Lớp</span>
                  <p className="mt-0.5 font-bold text-slate-900">
                    {[ob.phone, ob.classUnit].filter(Boolean).join(' · ') || '—'}
                  </p>
                </div>
                {(ob.backupChannel || ob.backupPhone || ob.backupEmail) && (
                  <div>
                    <span className="font-semibold text-slate-400">Liên lạc dự phòng của bạn</span>
                    <p className="mt-0.5 font-bold text-slate-900">
                      {[ob.backupChannel, ob.backupPhone, ob.backupEmail].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={checking}
                  onClick={() => void handleCheckStatus()}
                  className={`${primaryBtnCls} flex-1 py-2.5`}
                >
                  <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
                  Kiểm tra trạng thái
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className={`${secondaryBtnCls} py-2.5`}
                >
                  <Pencil className="h-4 w-4" />
                  Sửa hồ sơ
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 brand-text" />
                <span>
                  Chọn chương trình và điền thông tin cá nhân để Leader duyệt & tự động thêm bạn vào danh sách nhân sự team.
                </span>
              </div>

              <div>
                <label className={labelCls}>Chương trình muốn tham gia *</label>
                {programsLoading ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                    Đang tải danh sách chương trình...
                  </div>
                ) : joinablePrograms.length === 0 ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    Chưa có chương trình nào được tạo. Bạn vẫn có thể gửi hồ sơ để Leader duyệt.
                  </div>
                ) : (
                  <select
                    className={inputCls}
                    required
                    value={programId}
                    onChange={(e) => setProgramId(e.target.value)}
                  >
                    {joinablePrograms.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.code}] {p.name}
                        {p.org_name ? ` — ${p.org_name}` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label className={labelCls}>Họ và tên *</label>
                  <input
                    className={inputCls}
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                  />
                </div>
                <div>
                  <label className={labelCls}>Biệt danh</label>
                  <input
                    className={inputCls}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="Tên thường gọi"
                  />
                </div>
                <div>
                  <label className={labelCls}>Số điện thoại *</label>
                  <input
                    className={inputCls}
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="09xx xxx xxx"
                  />
                </div>
                <div>
                  <label className={labelCls}>Lớp / Khóa / Đơn vị</label>
                  <input
                    className={inputCls}
                    value={classUnit}
                    onChange={(e) => setClassUnit(e.target.value)}
                    placeholder="K62 - ..."
                  />
                </div>
                <div>
                  <label className={labelCls}>MSSV</label>
                  <input
                    className={inputCls}
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder="241xxxxxxx"
                  />
                </div>
                <div>
                  <label className={labelCls}>Link Facebook / Zalo</label>
                  <input
                    className={inputCls}
                    value={socialLink}
                    onChange={(e) => setSocialLink(e.target.value)}
                    placeholder="https://facebook.com/..."
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <p className="text-xs font-bold text-slate-700">Liên lạc dự phòng của bạn (tùy chọn)</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <input
                    className={inputCls}
                    value={backupChannel}
                    onChange={(e) => setBackupChannel(e.target.value)}
                    placeholder="Kênh dự phòng (Zalo / IG / Telegram)"
                  />
                  <input
                    className={inputCls}
                    value={backupPhone}
                    onChange={(e) => setBackupPhone(e.target.value)}
                    placeholder="SĐT dự phòng"
                  />
                  <input
                    type="email"
                    className={inputCls}
                    value={backupEmail}
                    onChange={(e) => setBackupEmail(e.target.value)}
                    placeholder="Email dự phòng"
                  />
                </div>
              </div>

              <div>
                <label className={labelCls}>Lời nhắn gửi Leader</label>
                <textarea
                  rows={2}
                  className={inputCls}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Vị trí mong muốn, kinh nghiệm..."
                />
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className={`${primaryBtnCls} flex-1 py-2.5`}
                >
                  <Send className="h-4 w-4" />
                  {submitting ? 'Đang gửi...' : isRejected ? 'Gửi lại hồ sơ' : 'Gửi yêu cầu tham gia'}
                </button>
                {user.onboardingData?.submittedAt && !isRejected && (
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className={`${secondaryBtnCls} py-2.5`}
                  >
                    Hủy
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
