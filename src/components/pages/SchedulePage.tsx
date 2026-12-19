import React, { useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, Sparkles, Users } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { getPermissions } from '../../lib/permissions';
import {
  SCHEDULE_DAYS,
  SCHEDULE_DAY_LABELS,
  SCHEDULE_HOURS,
  SlotHeatmapInfo,
  computeMeetingHeatmap,
} from '../../lib/utils';
import { Badge, EmptyState, SectionHeader, inputCls } from '../ui/Modal';

export const SchedulePage: React.FC = () => {
  const { user, activeProgram, updateActiveProgram, notify } = useWorkspace();
  const perms = getPermissions(user?.role || 'Viewer');
  const { members, busySchedule } = activeProgram;

  const [mode, setMode] = useState<'heatmap' | 'edit'>('heatmap');
  const [groupFilter, setGroupFilter] = useState<'ALL' | 'CORE' | 'TT' | 'KT'>('ALL');
  const [selectedMemberId, setSelectedMemberId] = useState<string>(members[0]?.id || '');
  const [selectedSlot, setSelectedSlot] = useState<SlotHeatmapInfo | null>(null);

  const filteredMemberIds = useMemo(() => {
    return members
      .filter((m) => {
        if (groupFilter === 'CORE') return m.role === 'Leader' || m.role === 'Vice-Leader';
        if (groupFilter === 'TT') return m.track === 'Truyền thông' || m.track === 'Cả hai';
        if (groupFilter === 'KT') return m.track === 'Kỹ thuật' || m.track === 'Cả hai';
        return true;
      })
      .map((m) => m.id);
  }, [members, groupFilter]);

  const heatmap = useMemo(
    () => computeMeetingHeatmap(members, busySchedule, filteredMemberIds),
    [members, busySchedule, filteredMemberIds]
  );

  const currentMember = useMemo(
    () => members.find((m) => m.id === selectedMemberId) || members[0] || null,
    [members, selectedMemberId]
  );

  const toggleBusySlot = (slotKey: string) => {
    if (!currentMember) return;
    updateActiveProgram((prev) => {
      const existing = prev.busySchedule[currentMember.id] || [];
      const next = existing.includes(slotKey)
        ? existing.filter((k) => k !== slotKey)
        : [...existing, slotKey];
      return {
        ...prev,
        busySchedule: {
          ...prev.busySchedule,
          [currentMember.id]: next,
        },
      };
    });
  };

  const clearMemberBusy = () => {
    if (!currentMember) return;
    updateActiveProgram((prev) => ({
      ...prev,
      busySchedule: { ...prev.busySchedule, [currentMember.id]: [] },
    }));
    notify(`Đã xóa toàn bộ lịch bận của ${currentMember.fullName}.`);
  };

  const getHeatColor = (rate: number) => {
    if (rate >= 1) return 'bg-emerald-600 text-white border-emerald-700';
    if (rate >= 0.85) return 'bg-emerald-400 text-emerald-950 border-emerald-500';
    if (rate >= 0.65) return 'bg-emerald-200 text-emerald-900 border-emerald-300';
    if (rate >= 0.45) return 'bg-amber-100 text-amber-900 border-amber-200';
    return 'bg-rose-100 text-rose-800 border-rose-200';
  };

  if (members.length === 0) {
    return (
      <div>
        <SectionHeader
          title="Lịch bận & Tìm giờ họp"
          subtitle="Heatmap tự động đề xuất khung giờ họp tối ưu cho cả team."
        />
        <EmptyState
          icon={<CalendarClock className="h-6 w-6" />}
          title="Chưa có thành viên nào"
          description="Hãy thêm thành viên ở mục Nhân sự trước khi tick lịch bận và xem Heatmap."
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Lịch bận & Heatmap giờ họp"
        subtitle="Click ô lịch trong chế độ Tick cá nhân để đánh dấu giờ bận — Heatmap tự tìm khung giờ rảnh nhất."
        actions={
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setMode('heatmap')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                mode === 'heatmap' ? 'brand-soft-bg brand-text' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Heatmap Tìm giờ họp
            </button>
            {perms.canContribute && (
              <button
                type="button"
                onClick={() => setMode('edit')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                  mode === 'edit' ? 'brand-soft-bg brand-text' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Tick lịch bận cá nhân
              </button>
            )}
          </div>
        }
      />

      {mode === 'heatmap' ? (
        <>
          {/* Filter + Best slots recommendation */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-2">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 brand-text" />
                  <h2 className="text-sm font-bold text-slate-900">Top khung giờ họp lý tưởng</h2>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { key: 'ALL', label: `Toàn team (${members.length})` },
                    { key: 'CORE', label: 'Core Team' },
                    { key: 'TT', label: 'Truyền thông' },
                    { key: 'KT', label: 'Kỹ thuật' },
                  ].map((g) => (
                    <button
                      key={g.key}
                      type="button"
                      onClick={() => setGroupFilter(g.key as typeof groupFilter)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                        groupFilter === g.key
                          ? 'brand-bg border-transparent text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {heatmap.topSlots.map((slot) => (
                  <button
                    key={slot.key}
                    type="button"
                    onClick={() => setSelectedSlot(slot)}
                    className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    <span>
                      {SCHEDULE_DAY_LABELS[slot.day]} · {slot.hour}:00
                    </span>
                    <Badge tone="emerald" className="text-[10px] px-1.5 py-0">
                      {slot.freeCount}/{slot.total} rảnh
                    </Badge>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Users className="h-4 w-4 brand-text" />
                <span>Chi tiết khung giờ</span>
              </div>
              {selectedSlot ? (
                <div className="mt-2.5 space-y-2 text-xs">
                  <p className="font-bold text-slate-800">
                    {SCHEDULE_DAY_LABELS[selectedSlot.day]} ({selectedSlot.hour}:00 – {selectedSlot.hour + 1}:00)
                  </p>
                  <div>
                    <span className="font-semibold text-emerald-700">
                      Rảnh ({selectedSlot.freeCount}):{' '}
                    </span>
                    <span className="text-slate-600">
                      {selectedSlot.freeMembers.join(', ') || 'Không có'}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-rose-600">
                      Bận ({selectedSlot.busyCount}):{' '}
                    </span>
                    <span className="text-slate-600">
                      {selectedSlot.busyMembers.join(', ') || 'Không ai bận 🎉'}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500">
                  Bấm vào bất kỳ ô nào trên bảng Heatmap bên dưới để xem danh sách ai rảnh / ai bận.
                </p>
              )}
            </div>
          </div>

          {/* Heatmap Grid */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="min-w-[760px]">
              <div className="grid grid-cols-8 gap-1.5 pb-2 text-center text-xs font-bold text-slate-500">
                <div className="text-left pl-1">Khung giờ</div>
                {SCHEDULE_DAYS.map((d) => (
                  <div key={d}>{SCHEDULE_DAY_LABELS[d]}</div>
                ))}
              </div>
              <div className="space-y-1.5">
                {SCHEDULE_HOURS.map((h) => (
                  <div key={h} className="grid grid-cols-8 gap-1.5">
                    <div className="flex items-center pl-1 text-xs font-bold text-slate-500">
                      {String(h).padStart(2, '0')}:00 – {String(h + 1).padStart(2, '0')}:00
                    </div>
                    {SCHEDULE_DAYS.map((d) => {
                      const key = `${d}-${String(h).padStart(2, '0')}`;
                      const info = heatmap.grid[key];
                      const isSel = selectedSlot?.key === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setSelectedSlot(info)}
                          className={`rounded-lg border py-2 text-xs font-extrabold transition cursor-pointer ${getHeatColor(
                            info.freeRate
                          )} ${isSel ? 'ring-2 ring-slate-900 ring-offset-1' : 'hover:opacity-85'}`}
                        >
                          {info.freeCount}/{info.total}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-500">
              <span>Chú thích:</span>
              <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-emerald-600" /> 100% rảnh</span>
              <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-emerald-400" /> ≥85% rảnh</span>
              <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-emerald-200" /> ≥65% rảnh</span>
              <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-amber-100 border border-amber-200" /> ≥45% rảnh</span>
              <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-rose-100 border border-rose-200" /> Nhiều người bận</span>
            </div>
          </div>
        </>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-slate-600">Chọn thành viên:</span>
              <select
                className={`${inputCls} w-auto min-w-[220px] font-semibold`}
                value={currentMember?.id || ''}
                onChange={(e) => setSelectedMemberId(e.target.value)}
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} ({(busySchedule[m.id] || []).length} khung bận)
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={clearMemberBusy}
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              Xóa hết lịch bận người này
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="min-w-[760px]">
              <div className="grid grid-cols-8 gap-1.5 pb-2 text-center text-xs font-bold text-slate-500">
                <div className="text-left pl-1">Khung giờ</div>
                {SCHEDULE_DAYS.map((d) => (
                  <div key={d}>{SCHEDULE_DAY_LABELS[d]}</div>
                ))}
              </div>
              <div className="space-y-1.5">
                {SCHEDULE_HOURS.map((h) => (
                  <div key={h} className="grid grid-cols-8 gap-1.5">
                    <div className="flex items-center pl-1 text-xs font-bold text-slate-500">
                      {String(h).padStart(2, '0')}:00 – {String(h + 1).padStart(2, '0')}:00
                    </div>
                    {SCHEDULE_DAYS.map((d) => {
                      const key = `${d}-${String(h).padStart(2, '0')}`;
                      const isBusy = currentMember
                        ? (busySchedule[currentMember.id] || []).includes(key)
                        : false;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => toggleBusySlot(key)}
                          className={`rounded-lg border py-2 text-xs font-bold transition cursor-pointer ${
                            isBusy
                              ? 'brand-bg border-transparent text-white shadow-xs'
                              : 'border-slate-200 bg-slate-50 text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                          }`}
                        >
                          {isBusy ? 'BẬN' : 'Rảnh'}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
