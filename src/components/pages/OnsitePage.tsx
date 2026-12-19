import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Clock,
  FolderKanban,
  MapPin,
  Pencil,
  Plus,
  Radio,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { getPermissions } from '../../lib/permissions';
import {
  LiveUpdatePost,
  LiveUpdateStatus,
  OnsiteAllocation,
  OnsiteFuncGroup,
  RunOfShowItem,
} from '../../types/dashboard';
import { uid } from '../../lib/utils';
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

const FUNC_GROUPS: OnsiteFuncGroup[] = [
  'Điều phối tổng',
  'Kỹ thuật',
  'Live Update',
  'Media Quay/Chụp',
  'Khác',
];

const LIVE_STATUSES: LiveUpdateStatus[] = ['Chờ ảnh', 'Đang viết', 'Chờ duyệt', 'Đã đăng'];

export const OnsitePage: React.FC = () => {
  const { user, activeProgram, updateActiveProgram, notify } = useWorkspace();
  const perms = getPermissions(user?.role || 'Viewer');
  const { onsiteAllocations, runOfShow, liveUpdates, members, config } = activeProgram;

  const [subTab, setSubTab] = useState<'alloc' | 'ros' | 'live'>('alloc');

  // Allocation Modal
  const [allocOpen, setAllocOpen] = useState(false);
  const [editingAlloc, setEditingAlloc] = useState<OnsiteAllocation>({
    id: '',
    funcGroup: 'Kỹ thuật',
    position: '',
    memberName: '',
    keyDuty: '',
    location: '',
    reportsTo: '',
    equipment: '',
    note: '',
  });

  // Run of Show Modal
  const [rosOpen, setRosOpen] = useState(false);
  const [editingRos, setEditingRos] = useState<RunOfShowItem>({
    id: '',
    eventPhase: '',
    stage: '',
    timeRange: '',
    team: 'TTKT',
    taskTitle: '',
    detail: '',
    location: '',
    pic: '',
    coordinator: '',
    docLink: '',
    done: false,
  });

  // Live Update Modal
  const [liveOpen, setLiveOpen] = useState(false);
  const [editingLive, setEditingLive] = useState<LiveUpdatePost>({
    id: '',
    timeSlot: '08:00',
    title: '',
    pic: '',
    platform: config.platforms[0] || 'Fanpage',
    captionLink: '',
    status: 'Chờ ảnh',
    note: '',
  });

  const rosDoneCount = runOfShow.filter((r) => r.done).length;
  const rosPct = runOfShow.length > 0 ? Math.round((rosDoneCount / runOfShow.length) * 100) : 0;

  const groupedAlloc = useMemo(() => {
    return FUNC_GROUPS.map((grp) => ({
      group: grp,
      items: onsiteAllocations.filter((a) => a.funcGroup === grp),
    })).filter((g) => g.items.length > 0);
  }, [onsiteAllocations]);

  const saveAlloc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAlloc.position.trim()) return;
    const saved = { ...editingAlloc, id: editingAlloc.id || uid('oa') };
    updateActiveProgram((prev) => ({
      ...prev,
      onsiteAllocations: prev.onsiteAllocations.some((a) => a.id === saved.id)
        ? prev.onsiteAllocations.map((a) => (a.id === saved.id ? saved : a))
        : [...prev.onsiteAllocations, saved],
    }));
    setAllocOpen(false);
    notify('Đã lưu vị trí Onsite.');
  };

  const saveRos = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRos.taskTitle.trim()) return;
    const saved = { ...editingRos, id: editingRos.id || uid('ros') };
    updateActiveProgram((prev) => ({
      ...prev,
      runOfShow: prev.runOfShow.some((r) => r.id === saved.id)
        ? prev.runOfShow.map((r) => (r.id === saved.id ? saved : r))
        : [...prev.runOfShow, saved],
    }));
    setRosOpen(false);
    notify('Đã lưu mốc Run-of-Show.');
  };

  const saveLive = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLive.title.trim()) return;
    const saved = { ...editingLive, id: editingLive.id || uid('lu') };
    updateActiveProgram((prev) => ({
      ...prev,
      liveUpdates: prev.liveUpdates.some((l) => l.id === saved.id)
        ? prev.liveUpdates.map((l) => (l.id === saved.id ? saved : l))
        : [...prev.liveUpdates, saved].sort((a, b) => a.timeSlot.localeCompare(b.timeSlot)),
    }));
    setLiveOpen(false);
    notify('Đã lưu lịch Live Update.');
  };

  const liveTone = (s: LiveUpdateStatus) =>
    s === 'Đã đăng' ? 'emerald' : s === 'Chờ duyệt' ? 'violet' : s === 'Đang viết' ? 'sky' : 'amber';

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Onsite Ops & Live Update"
        subtitle="Sơ đồ phân bổ vị trí/thiết bị, kịch bản Run-of-Show và lịch đăng bài trực tiếp ngày sự kiện."
        actions={
          subTab === 'alloc' ? (
            perms.isCore ? (
              <button
                type="button"
                onClick={() => {
                  setEditingAlloc({
                    id: '',
                    funcGroup: 'Kỹ thuật',
                    position: '',
                    memberName: '',
                    keyDuty: '',
                    location: '',
                    reportsTo: '',
                    equipment: '',
                    note: '',
                  });
                  setAllocOpen(true);
                }}
                className={primaryBtnCls}
              >
                <Plus className="h-4 w-4" /> Thêm vị trí
              </button>
            ) : null
          ) : subTab === 'ros' ? (
            perms.isCore ? (
              <button
                type="button"
                onClick={() => {
                  setEditingRos({
                    id: '',
                    eventPhase: 'CHẠY CHÍNH',
                    stage: '',
                    timeRange: '',
                    team: 'TTKT',
                    taskTitle: '',
                    detail: '',
                    location: '',
                    pic: '',
                    coordinator: '',
                    docLink: '',
                    done: false,
                  });
                  setRosOpen(true);
                }}
                className={primaryBtnCls}
              >
                <Plus className="h-4 w-4" /> Thêm đầu mục
              </button>
            ) : null
          ) : perms.canContribute ? (
            <button
              type="button"
              onClick={() => {
                setEditingLive({
                  id: '',
                  timeSlot: '08:00',
                  title: '',
                  pic: '',
                  platform: config.platforms[0] || 'Fanpage',
                  captionLink: '',
                  status: 'Chờ ảnh',
                  note: '',
                });
                setLiveOpen(true);
              }}
              className={primaryBtnCls}
            >
              <Plus className="h-4 w-4" /> Thêm mốc Live
            </button>
          ) : null
        }
      />

      <div className="inline-flex flex-wrap rounded-xl bg-slate-200/70 p-1">
        {[
          { key: 'alloc', label: `Phân bổ & Thiết bị (${onsiteAllocations.length})` },
          { key: 'ros', label: `Run-of-Show (${rosDoneCount}/${runOfShow.length})` },
          { key: 'live', label: `Live Update (${liveUpdates.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setSubTab(t.key as typeof subTab)}
            className={`rounded-lg px-4 py-1.5 text-sm font-bold cursor-pointer ${
              subTab === t.key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'alloc' && (
        groupedAlloc.length === 0 ? (
          <EmptyState
            icon={<Wrench className="h-6 w-6" />}
            title="Chưa có sơ đồ phân bổ Onsite"
            description="Phân công người trực bàn Kỹ thuật, LED, Âm thanh, Live Update và các góc máy quay/chụp."
          />
        ) : (
          <div className="space-y-5">
            {groupedAlloc.map((g) => (
              <div key={g.group}>
                <h2 className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  {g.group}
                </h2>
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                  {g.items.map((a) => (
                    <div
                      key={a.id}
                      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <Badge tone="brand">{a.position}</Badge>
                          <h3 className="mt-1.5 text-base font-bold text-slate-900">
                            {a.memberName || 'Chưa gắn nhân sự'}
                          </h3>
                        </div>
                        {perms.isCore && (
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingAlloc(a);
                                setAllocOpen(true);
                              }}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateActiveProgram((prev) => ({
                                  ...prev,
                                  onsiteAllocations: prev.onsiteAllocations.filter(
                                    (x) => x.id !== a.id
                                  ),
                                }))
                              }
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                      {a.keyDuty && <p className="text-xs text-slate-600">{a.keyDuty}</p>}
                      <div className="space-y-1 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-slate-400" />
                          <span>{a.location || 'Chưa rõ vị trí'}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Wrench className="h-3.5 w-3.5 text-slate-400" />
                          <span>{a.equipment || 'Chưa bàn giao thiết bị'}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {subTab === 'ros' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="mb-2 flex items-center justify-between text-xs font-bold">
              <span className="text-slate-700">Tiến độ checklist Run-of-Show</span>
              <span className="brand-text">{rosDoneCount}/{runOfShow.length} ({rosPct}%)</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div className="brand-bg h-full transition-all" style={{ width: `${rosPct}%` }} />
            </div>
          </div>

          {runOfShow.length === 0 ? (
            <EmptyState
              icon={<FolderKanban className="h-6 w-6" />}
              title="Chưa có kịch bản Run-of-Show"
              description="Thêm từng mốc thời gian từ Pre-Onsite đến thu dọn thiết bị."
            />
          ) : (
            <div className="space-y-2.5">
              {runOfShow.map((r) => (
                <div
                  key={r.id}
                  className={`flex flex-col gap-3 rounded-2xl border p-4 shadow-xs transition sm:flex-row sm:items-start sm:justify-between ${
                    r.done
                      ? 'border-emerald-200 bg-emerald-50/40'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      disabled={!perms.canContribute}
                      onClick={() =>
                        updateActiveProgram((prev) => ({
                          ...prev,
                          runOfShow: prev.runOfShow.map((x) =>
                            x.id === r.id ? { ...x, done: !x.done } : x
                          ),
                        }))
                      }
                      className="mt-0.5 shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {r.done ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                      ) : (
                        <Circle className="h-5 w-5 text-slate-300 hover:text-slate-500" />
                      )}
                    </button>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="brand">{r.timeRange || '—'}</Badge>
                        <Badge tone="slate">{r.eventPhase}</Badge>
                        {r.location && (
                          <span className="text-xs text-slate-500">📍 {r.location}</span>
                        )}
                      </div>
                      <h3
                        className={`mt-1.5 text-sm font-bold ${
                          r.done ? 'text-slate-500 line-through' : 'text-slate-900'
                        }`}
                      >
                        {r.taskTitle}
                      </h3>
                      {r.detail && <p className="mt-0.5 text-xs text-slate-600">{r.detail}</p>}
                      <p className="mt-1 text-[11px] font-medium text-slate-500">
                        PIC: <strong className="text-slate-700">{r.pic || '—'}</strong> • Điều phối:{' '}
                        {r.coordinator || '—'}
                      </p>
                    </div>
                  </div>
                  {perms.isCore && (
                    <div className="flex shrink-0 gap-1 pl-8 sm:pl-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRos(r);
                          setRosOpen(true);
                        }}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveProgram((prev) => ({
                            ...prev,
                            runOfShow: prev.runOfShow.filter((x) => x.id !== r.id),
                          }))
                        }
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'live' && (
        liveUpdates.length === 0 ? (
          <EmptyState
            icon={<Radio className="h-6 w-6" />}
            title="Chưa có lịch Live Update"
            description="Lên khung giờ các bài cập nhật nhanh trực tiếp trong ngày diễn ra sự kiện."
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Giờ Air</th>
                  <th className="px-4 py-3">Nội dung Live Update</th>
                  <th className="px-4 py-3">Kênh</th>
                  <th className="px-4 py-3">PIC</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {liveUpdates.map((lu) => (
                  <tr key={lu.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-extrabold brand-text whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" /> {lu.timeSlot}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{lu.title}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{lu.platform}</td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">{lu.pic || '—'}</td>
                    <td className="px-4 py-3">
                      <select
                        disabled={!perms.canContribute}
                        value={lu.status}
                        onChange={(e) =>
                          updateActiveProgram((prev) => ({
                            ...prev,
                            liveUpdates: prev.liveUpdates.map((x) =>
                              x.id === lu.id
                                ? { ...x, status: e.target.value as LiveUpdateStatus }
                                : x
                            ),
                          }))
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {LIVE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                      <Badge tone={liveTone(lu.status)} className="ml-2 text-[10px]">
                        {lu.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {perms.canContribute && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLive(lu);
                            setLiveOpen(true);
                          }}
                          className="mr-1 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      {perms.canDeleteRecords && (
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveProgram((prev) => ({
                              ...prev,
                              liveUpdates: prev.liveUpdates.filter((x) => x.id !== lu.id),
                            }))
                          }
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* Alloc Modal */}
      <Modal
        open={allocOpen}
        onClose={() => setAllocOpen(false)}
        title={editingAlloc.id ? 'Sửa vị trí Onsite' : 'Thêm vị trí Onsite'}
      >
        <form onSubmit={saveAlloc} className="space-y-3.5">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Mảng chức năng</label>
              <select
                className={inputCls}
                value={editingAlloc.funcGroup}
                onChange={(e) =>
                  setEditingAlloc({ ...editingAlloc, funcGroup: e.target.value as OnsiteFuncGroup })
                }
              >
                {FUNC_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Vị trí / Vai trò *</label>
              <input
                required
                className={inputCls}
                placeholder="VD: LED, Âm thanh 1, Máy cánh phải"
                value={editingAlloc.position}
                onChange={(e) => setEditingAlloc({ ...editingAlloc, position: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Người phụ trách</label>
              <input
                list="oa-members"
                className={inputCls}
                value={editingAlloc.memberName}
                onChange={(e) => setEditingAlloc({ ...editingAlloc, memberName: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Địa điểm đứng</label>
              <input
                className={inputCls}
                placeholder="VD: Bàn Kỹ thuật, A009..."
                value={editingAlloc.location}
                onChange={(e) => setEditingAlloc({ ...editingAlloc, location: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className={labelCls}>Nhiệm vụ trọng tâm</label>
            <textarea
              rows={2}
              className={inputCls}
              value={editingAlloc.keyDuty}
              onChange={(e) => setEditingAlloc({ ...editingAlloc, keyDuty: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Thiết bị bàn giao</label>
            <input
              className={inputCls}
              placeholder="VD: Body + Lens, Bộ đàm #1, Pin AA..."
              value={editingAlloc.equipment}
              onChange={(e) => setEditingAlloc({ ...editingAlloc, equipment: e.target.value })}
            />
          </div>
          <datalist id="oa-members">
            {members.map((m) => <option key={m.id} value={m.fullName} />)}
          </datalist>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={secondaryBtnCls} onClick={() => setAllocOpen(false)}>Hủy</button>
            <button type="submit" className={primaryBtnCls}>Lưu vị trí</button>
          </div>
        </form>
      </Modal>

      {/* Run of Show Modal */}
      <Modal
        open={rosOpen}
        onClose={() => setRosOpen(false)}
        title={editingRos.id ? 'Sửa mốc Run-of-Show' : 'Thêm mốc Run-of-Show'}
      >
        <form onSubmit={saveRos} className="space-y-3.5">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Khung giờ *</label>
              <input
                required
                className={inputCls}
                placeholder="VD: 06:00 – 06:45"
                value={editingRos.timeRange}
                onChange={(e) => setEditingRos({ ...editingRos, timeRange: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Sự kiện / Giai đoạn</label>
              <input
                className={inputCls}
                placeholder="VD: TRƯỚC GIỜ G, ĐÊM GALA"
                value={editingRos.eventPhase}
                onChange={(e) => setEditingRos({ ...editingRos, eventPhase: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className={labelCls}>Đầu việc *</label>
            <input
              required
              className={inputCls}
              value={editingRos.taskTitle}
              onChange={(e) => setEditingRos({ ...editingRos, taskTitle: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Chi tiết thực hiện</label>
            <textarea
              rows={2}
              className={inputCls}
              value={editingRos.detail}
              onChange={(e) => setEditingRos({ ...editingRos, detail: e.target.value })}
            />
          </div>
          <div className="grid gap-3.5 sm:grid-cols-3">
            <div>
              <label className={labelCls}>Vị trí</label>
              <input
                className={inputCls}
                value={editingRos.location}
                onChange={(e) => setEditingRos({ ...editingRos, location: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>PIC</label>
              <input
                className={inputCls}
                value={editingRos.pic}
                onChange={(e) => setEditingRos({ ...editingRos, pic: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Điều phối</label>
              <input
                className={inputCls}
                value={editingRos.coordinator}
                onChange={(e) => setEditingRos({ ...editingRos, coordinator: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={secondaryBtnCls} onClick={() => setRosOpen(false)}>Hủy</button>
            <button type="submit" className={primaryBtnCls}>Lưu đầu mục</button>
          </div>
        </form>
      </Modal>

      {/* Live Update Modal */}
      <Modal
        open={liveOpen}
        onClose={() => setLiveOpen(false)}
        title={editingLive.id ? 'Sửa bài Live Update' : 'Thêm mốc Live Update'}
        size="sm"
      >
        <form onSubmit={saveLive} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Giờ đăng *</label>
              <input
                required
                className={inputCls}
                placeholder="08:30"
                value={editingLive.timeSlot}
                onChange={(e) => setEditingLive({ ...editingLive, timeSlot: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Kênh</label>
              <select
                className={inputCls}
                value={editingLive.platform}
                onChange={(e) => setEditingLive({ ...editingLive, platform: e.target.value })}
              >
                {config.platforms.map((pl) => <option key={pl} value={pl}>{pl}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className={labelCls}>Nội dung *</label>
            <input
              required
              className={inputCls}
              value={editingLive.title}
              onChange={(e) => setEditingLive({ ...editingLive, title: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>PIC</label>
              <input
                list="oa-members"
                className={inputCls}
                value={editingLive.pic}
                onChange={(e) => setEditingLive({ ...editingLive, pic: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Trạng thái</label>
              <select
                className={inputCls}
                value={editingLive.status}
                onChange={(e) =>
                  setEditingLive({ ...editingLive, status: e.target.value as LiveUpdateStatus })
                }
              >
                {LIVE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={secondaryBtnCls} onClick={() => setLiveOpen(false)}>Hủy</button>
            <button type="submit" className={primaryBtnCls}>Lưu</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
