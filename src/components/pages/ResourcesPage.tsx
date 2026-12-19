import React, { useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Circle,
  ExternalLink,
  FileText,
  HardDrive,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { getPermissions } from '../../lib/permissions';
import { AssetCategory, AssetLink, MeetingMinute } from '../../types/dashboard';
import { formatShortDate, safeUrl, toLocalDateString, uid } from '../../lib/utils';
import {
  Badge,
  EmptyState,
  Modal,
  SectionHeader,
  inputCls,
  labelCls,
  primaryBtnCls,
  secondaryBtnCls,
} from '../ui/Modal';

const ASSET_CATEGORIES: AssetCategory[] = [
  'Bộ nhận diện',
  'Trình duyệt',
  'Workspace',
  'Media & Video',
  'Kỹ thuật & LED',
  'Tài liệu chung',
];

export const ResourcesPage: React.FC = () => {
  const { user, activeProgram, updateActiveProgram, notify } = useWorkspace();
  const perms = getPermissions(user?.role || 'Viewer');
  const { meetingMinutes, assets, config } = activeProgram;

  const [subTab, setSubTab] = useState<'minutes' | 'assets'>('minutes');

  // Meeting Minute modal
  const [mmOpen, setMmOpen] = useState(false);
  const [newMm, setNewMm] = useState({
    date: toLocalDateString(),
    title: '',
    attendees: '',
    summary: '',
    docLink: '',
    actionsText: '',
  });

  // Asset modal
  const [assetOpen, setAssetOpen] = useState(false);
  const [newAsset, setNewAsset] = useState<AssetLink>({
    id: '',
    category: 'Bộ nhận diện',
    title: '',
    description: '',
    url: '',
    accessNote: '',
  });

  const saveMinute = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMm.title.trim()) return;
    const actionItems = newMm.actionsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [textPart, assigneePart] = line.split('|').map((s) => s.trim());
        return {
          id: uid('ai'),
          text: textPart || line,
          assignee: assigneePart || '',
          done: false,
          convertedToTask: false,
        };
      });
    const created: MeetingMinute = {
      id: uid('mm'),
      date: newMm.date,
      title: newMm.title.trim(),
      attendees: newMm.attendees.trim(),
      summary: newMm.summary.trim(),
      docLink: newMm.docLink.trim(),
      actionItems,
    };
    updateActiveProgram((prev) => ({
      ...prev,
      meetingMinutes: [created, ...prev.meetingMinutes],
    }));
    setNewMm({ date: toLocalDateString(), title: '', attendees: '', summary: '', docLink: '', actionsText: '' });
    setMmOpen(false);
    notify('Đã lưu biên bản họp mới.');
  };

  const toggleAction = (mmId: string, aiId: string) => {
    updateActiveProgram((prev) => ({
      ...prev,
      meetingMinutes: prev.meetingMinutes.map((mm) =>
        mm.id === mmId
          ? {
              ...mm,
              actionItems: mm.actionItems.map((ai) =>
                ai.id === aiId ? { ...ai, done: !ai.done } : ai
              ),
            }
          : mm
      ),
    }));
  };

  const convertToTask = (mmId: string, aiId: string, text: string, assignee: string) => {
    updateActiveProgram((prev) => ({
      ...prev,
      tasks: [
        {
          id: uid('t'),
          section: prev.config.taskSections[0] || 'Core Team',
          priority: 'Medium',
          name: text,
          pic: assignee,
          description: 'Tạo tự động từ Action Item biên bản họp.',
          refLink: '',
          dateStart: toLocalDateString(),
          deadlineFinal: '',
          feedbackStatus: 'Chưa feedback',
          feedbackNote: '',
          status: 'Nhận task',
          outputLink: '',
          note: '',
        },
        ...prev.tasks,
      ],
      meetingMinutes: prev.meetingMinutes.map((mm) =>
        mm.id === mmId
          ? {
              ...mm,
              actionItems: mm.actionItems.map((ai) =>
                ai.id === aiId ? { ...ai, convertedToTask: true } : ai
              ),
            }
          : mm
      ),
    }));
    notify('Đã chuyển Action Item thành Task mới trong Task Tracking!');
  };

  const saveAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAsset.title.trim() || !newAsset.url.trim()) return;
    const saved: AssetLink = { ...newAsset, id: newAsset.id || uid('as') };
    updateActiveProgram((prev) => ({
      ...prev,
      assets: prev.assets.some((a) => a.id === saved.id)
        ? prev.assets.map((a) => (a.id === saved.id ? saved : a))
        : [...prev.assets, saved],
    }));
    setAssetOpen(false);
    notify('Đã lưu liên kết kho tài nguyên.');
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Biên bản họp & Asset Hub"
        subtitle="Lưu trữ Meeting Minutes (chuyển nhanh Action Item thành Task) và mục lục Drive chuẩn của team."
        actions={
          subTab === 'minutes' ? (
            perms.canContribute ? (
              <button type="button" onClick={() => setMmOpen(true)} className={primaryBtnCls}>
                <Plus className="h-4 w-4" /> Thêm biên bản họp
              </button>
            ) : null
          ) : perms.isCore ? (
            <button
              type="button"
              onClick={() => {
                setNewAsset({
                  id: '',
                  category: 'Bộ nhận diện',
                  title: '',
                  description: '',
                  url: '',
                  accessNote: '',
                });
                setAssetOpen(true);
              }}
              className={primaryBtnCls}
            >
              <Plus className="h-4 w-4" /> Thêm liên kết Drive
            </button>
          ) : null
        }
      />

      <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
        <button
          type="button"
          onClick={() => setSubTab('minutes')}
          className={`rounded-lg px-4 py-1.5 text-sm font-bold cursor-pointer ${
            subTab === 'minutes' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Biên bản họp ({meetingMinutes.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('assets')}
          className={`rounded-lg px-4 py-1.5 text-sm font-bold cursor-pointer ${
            subTab === 'assets' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Asset & Drive Hub ({assets.length})
        </button>
      </div>

      {subTab === 'minutes' ? (
        meetingMinutes.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title="Chưa có biên bản họp"
            description="Ghi lại nội dung họp định kỳ và danh sách Action Items để theo dõi không bị sót việc."
          />
        ) : (
          <div className="space-y-4">
            {meetingMinutes.map((mm) => (
              <div
                key={mm.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="brand">{formatShortDate(mm.date)}</Badge>
                      {mm.attendees && (
                        <span className="text-xs font-medium text-slate-500">
                          Tham dự: {mm.attendees}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-slate-900">{mm.title}</h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {mm.docLink && (
                      <a
                        href={safeUrl(mm.docLink)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        Docs <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {perms.canDeleteRecords && (
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveProgram((prev) => ({
                            ...prev,
                            meetingMinutes: prev.meetingMinutes.filter((x) => x.id !== mm.id),
                          }))
                        }
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
                {mm.summary && (
                  <p className="rounded-xl bg-slate-50 p-3 text-sm leading-relaxed text-slate-600">
                    {mm.summary}
                  </p>
                )}
                {mm.actionItems.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                      Action Items
                    </p>
                    {mm.actionItems.map((ai) => (
                      <div
                        key={ai.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 px-3 py-2"
                      >
                        <button
                          type="button"
                          disabled={!perms.canContribute}
                          onClick={() => toggleAction(mm.id, ai.id)}
                          className="flex items-center gap-2.5 text-left text-sm cursor-pointer disabled:cursor-not-allowed"
                        >
                          {ai.done ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                          ) : (
                            <Circle className="h-4 w-4 shrink-0 text-slate-300" />
                          )}
                          <span className={ai.done ? 'line-through text-slate-400' : 'font-medium text-slate-800'}>
                            {ai.text}
                          </span>
                          {ai.assignee && <Badge tone="slate">{ai.assignee}</Badge>}
                        </button>
                        {ai.convertedToTask ? (
                          <Badge tone="emerald">Đã tạo Task</Badge>
                        ) : perms.canContribute ? (
                          <button
                            type="button"
                            onClick={() => convertToTask(mm.id, ai.id, ai.text, ai.assignee)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
                          >
                            + Chuyển thành Task
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <strong>Lưu ý bảo mật Drive ({config.code}):</strong> Không lưu mật khẩu tài khoản dùng chung (Canva, email team...) trực tiếp lên Dashboard công khai. Chỉ đặt liên kết Drive đúng phân quyền và không tự ý mở quyền public.
            </div>
          </div>

          {assets.length === 0 ? (
            <EmptyState
              icon={<HardDrive className="h-6 w-6" />}
              title="Chưa có liên kết tài nguyên"
              description="Thêm link thư mục Bộ nhận diện, Trình duyệt, Workspace và Media RAW."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {assets.map((as) => (
                <div
                  key={as.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <Badge tone="brand">{as.category}</Badge>
                      {perms.canDeleteRecords && (
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveProgram((prev) => ({
                              ...prev,
                              assets: prev.assets.filter((x) => x.id !== as.id),
                            }))
                          }
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <h3 className="mt-2.5 text-base font-bold text-slate-900">{as.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">{as.description}</p>
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <span className="truncate text-[11px] font-medium text-slate-400">
                      {as.accessNote || 'Nội bộ TTKT'}
                    </span>
                    <a
                      href={safeUrl(as.url)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-slate-700"
                    >
                      Mở <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Meeting Modal */}
      <Modal
        open={mmOpen}
        onClose={() => setMmOpen(false)}
        title="Thêm biên bản họp mới"
      >
        <form onSubmit={saveMinute} className="space-y-3.5">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Ngày họp</label>
              <input
                type="date"
                className={inputCls}
                value={newMm.date}
                onChange={(e) => setNewMm({ ...newMm, date: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Thành phần tham dự</label>
              <input
                className={inputCls}
                placeholder="VD: 8/8 thành viên"
                value={newMm.attendees}
                onChange={(e) => setNewMm({ ...newMm, attendees: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className={labelCls}>Tiêu đề cuộc họp *</label>
            <input
              required
              className={inputCls}
              value={newMm.title}
              onChange={(e) => setNewMm({ ...newMm, title: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Tóm tắt nội dung chính</label>
            <textarea
              rows={3}
              className={inputCls}
              value={newMm.summary}
              onChange={(e) => setNewMm({ ...newMm, summary: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Action Items (mỗi dòng 1 việc, dạng: Nội dung | Người phụ trách)</label>
            <textarea
              rows={3}
              className={inputCls}
              placeholder={'Chốt kịch bản Viral Clip | Khánh Linh\nKiểm tra pin & thẻ nhớ | Hoàng Nam'}
              value={newMm.actionsText}
              onChange={(e) => setNewMm({ ...newMm, actionsText: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Link Google Docs biên bản (nếu có)</label>
            <input
              className={inputCls}
              placeholder="https://docs.google.com/..."
              value={newMm.docLink}
              onChange={(e) => setNewMm({ ...newMm, docLink: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={secondaryBtnCls} onClick={() => setMmOpen(false)}>Hủy</button>
            <button type="submit" className={primaryBtnCls}>Lưu biên bản</button>
          </div>
        </form>
      </Modal>

      {/* Asset Modal */}
      <Modal
        open={assetOpen}
        onClose={() => setAssetOpen(false)}
        title="Thêm liên kết Drive / Asset"
      >
        <form onSubmit={saveAsset} className="space-y-3.5">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Nhóm tài nguyên</label>
              <select
                className={inputCls}
                value={newAsset.category}
                onChange={(e) =>
                  setNewAsset({ ...newAsset, category: e.target.value as AssetCategory })
                }
              >
                {ASSET_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Lưu ý phân quyền</label>
              <input
                className={inputCls}
                placeholder="VD: Chỉ nội bộ TTKT"
                value={newAsset.accessNote}
                onChange={(e) => setNewAsset({ ...newAsset, accessNote: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className={labelCls}>Tên thư mục / tài nguyên *</label>
            <input
              required
              className={inputCls}
              value={newAsset.title}
              onChange={(e) => setNewAsset({ ...newAsset, title: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>URL (Drive / Figma / Canva / Notion) *</label>
            <input
              required
              className={inputCls}
              placeholder="https://drive.google.com/..."
              value={newAsset.url}
              onChange={(e) => setNewAsset({ ...newAsset, url: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Mô tả ngắn</label>
            <textarea
              rows={2}
              className={inputCls}
              value={newAsset.description}
              onChange={(e) => setNewAsset({ ...newAsset, description: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={secondaryBtnCls} onClick={() => setAssetOpen(false)}>Hủy</button>
            <button type="submit" className={primaryBtnCls}>Lưu liên kết</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
