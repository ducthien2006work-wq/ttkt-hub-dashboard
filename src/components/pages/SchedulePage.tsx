import React, { useMemo, useState } from 'react';
import {
  Bell,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  Download,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { getPermissions } from '../../lib/permissions';
import { Member, WeeklyMeeting, WeeklyMeetingDay } from '../../types/dashboard';
import {
  SCHEDULE_DAYS,
  SCHEDULE_DAY_LABELS,
  SCHEDULE_HOURS,
  SlotHeatmapInfo,
  computeMeetingHeatmap,
  formatShortDate,
  safeUrl,
  uid,
} from '../../lib/utils';
import {
  buildMeetingEmailContent,
  getMeetingRecipients,
  getNextMeetingOccurrence,
} from '../../lib/meetings';
import { buildGoogleCalendarUrl, downloadMeetingIcs } from '../../lib/googleCalendar';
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

const emptyMeeting = (preset?: {
  day?: WeeklyMeetingDay;
  startTime?: string;
  endTime?: string;
}): WeeklyMeeting => ({
  id: '',
  title: 'Họp định kỳ team TTKT',
  day: preset?.day || 'T5',
  startTime: preset?.startTime || '20:00',
  endTime: preset?.endTime || '21:00',
  location: 'Google Meet',
  meetingLink: '',
  agenda: '',
  participants: 'ALL',
  customMemberIds: [],
  remindBeforeHours: 2,
  active: true,
  updatedAt: new Date().toISOString(),
});

export const SchedulePage: React.FC = () => {
  const { user, activeProgram, updateActiveProgram, pushNotification, notify } = useWorkspace();
  const perms = getPermissions(user?.role || 'Viewer');
  const { members, busySchedule, config } = activeProgram;
  const weeklyMeetings = activeProgram.weeklyMeetings || [];

  const myMember = useMemo(() => {
    if (!user) return null;
    const uEmail = user.email.trim().toLowerCase();
    if (uEmail) {
      const byEmail = members.find((m) => m.email.trim().toLowerCase() === uEmail);
      if (byEmail) return byEmail;
    }
    const uName = user.name.trim().toLowerCase();
    if (uName) {
      return members.find((m) => m.fullName.trim().toLowerCase() === uName) || null;
    }
    return null;
  }, [members, user]);

  const [mode, setMode] = useState<'heatmap' | 'edit'>('heatmap');
  const [groupFilter, setGroupFilter] = useState<'ALL' | 'CORE'>('ALL');
  const [selectedSlot, setSelectedSlot] = useState<SlotHeatmapInfo | null>(null);

  const [meetingModalOpen, setMeetingModalOpen] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState<WeeklyMeeting>(emptyMeeting());
  const [sendEmailOnSave, setSendEmailOnSave] = useState(true);

  const filteredMemberIds = useMemo(() => {
    return members
      .filter((m) => {
        if (groupFilter === 'CORE') return m.role === 'Leader' || m.role === 'Vice-Leader';
        return true;
      })
      .map((m) => m.id);
  }, [members, groupFilter]);

  const heatmap = useMemo(
    () => computeMeetingHeatmap(members, busySchedule, filteredMemberIds),
    [members, busySchedule, filteredMemberIds]
  );

  // Strictly self-only busy schedule editing for ALL roles (Leader, Vice-Leader, Member)
  const currentMember = myMember;

  const addSelfToMembers = () => {
    if (!user) return;
    const newMember: Member = {
      id: uid('m'),
      fullName: user.name || user.email.split('@')[0] || 'Thành viên',
      nickname: '',
      classUnit: '',
      dob: '',
      studentId: '',
      phone: '',
      email: user.email || '',
      socialLink: '',
      role: user.role === 'Leader' ? 'Leader' : user.role === 'Vice-Leader' ? 'Vice-Leader' : 'Member',
      track: 'Truyền thông',
      skills: [],
    };
    updateActiveProgram((prev) => ({
      ...prev,
      members: [...prev.members, newMember],
    }));
    notify('Đã thêm bạn vào danh sách nhân sự để tick lịch bận!');
  };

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

  const openAddMeeting = (preset?: { day?: WeeklyMeetingDay; startTime?: string; endTime?: string }) => {
    setEditingMeeting(emptyMeeting(preset));
    setSendEmailOnSave(true);
    setMeetingModalOpen(true);
  };

  const openEditMeeting = (m: WeeklyMeeting) => {
    setEditingMeeting({ ...m, customMemberIds: [...(m.customMemberIds || [])] });
    setSendEmailOnSave(true);
    setMeetingModalOpen(true);
  };

  const toggleCustomMember = (id: string) => {
    setEditingMeeting((prev) => {
      const list = prev.customMemberIds || [];
      return {
        ...prev,
        customMemberIds: list.includes(id) ? list.filter((x) => x !== id) : [...list, id],
      };
    });
  };

  const dispatchMeetingEmail = async (meeting: WeeklyMeeting, kind: 'updated' | 'reminder') => {
    const rec = getMeetingRecipients(meeting, members);
    const { subject, body } = buildMeetingEmailContent(meeting, config.code, kind);
    const occ = getNextMeetingOccurrence(meeting);
    const recipLabel =
      rec.names.length === 0
        ? 'Thành viên team'
        : rec.names.length > 2
        ? `${rec.names.slice(0, 2).join(', ')} (+${rec.names.length - 2})`
        : rec.names.join(', ');

    const res = await pushNotification({
      type: kind === 'reminder' ? 'meeting_reminder' : 'meeting_updated',
      title: subject,
      message: `${meeting.title} • ${occ.countdownLabel}${meeting.location ? ` · ${meeting.location}` : ''}`,
      recipientName: recipLabel,
      recipientEmail: rec.primaryEmail,
      ccEmails: rec.ccEmails,
      actorName: user?.name || 'Core Team',
      relatedId: meeting.id,
      targetTab: 'schedule',
      emailSubject: subject,
      emailBody: body,
    });

    if (res.emailStatus === 'sent') {
      notify(
        kind === 'reminder'
          ? `Đã gửi email nhắc họp tới ${rec.emails.length} thành viên!`
          : `Đã chốt lịch & gửi email tới ${rec.emails.length} thành viên!`
      );
    } else {
      notify(
        `${kind === 'reminder' ? 'Đã tạo thông báo nhắc họp' : 'Đã lưu lịch họp'} (${res.emailNote || 'Kiểm tra Hộp thông báo'}).`,
        'info'
      );
    }
  };

  const saveMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMeeting.title.trim()) return;
    const saved: WeeklyMeeting = {
      ...editingMeeting,
      id: editingMeeting.id || uid('mtg'),
      title: editingMeeting.title.trim(),
      updatedAt: new Date().toISOString(),
      updatedBy: user?.name || 'Core Team',
    };
    updateActiveProgram((prev) => {
      const current = prev.weeklyMeetings || [];
      const exists = current.some((m) => m.id === saved.id);
      return {
        ...prev,
        weeklyMeetings: exists
          ? current.map((m) => (m.id === saved.id ? saved : m))
          : [saved, ...current],
      };
    });
    setMeetingModalOpen(false);
    if (sendEmailOnSave) {
      await dispatchMeetingEmail(saved, 'updated');
    } else {
      notify('Đã lưu lịch họp hàng tuần.');
    }
  };

  const deleteMeeting = (id: string) => {
    updateActiveProgram((prev) => ({
      ...prev,
      weeklyMeetings: (prev.weeklyMeetings || []).filter((m) => m.id !== id),
    }));
    notify('Đã xóa lịch họp.');
  };

  const getHeatColor = (rate: number) => {
    if (rate >= 1) return 'bg-emerald-600 text-white border-emerald-700';
    if (rate >= 0.85) return 'bg-emerald-400 text-emerald-950 border-emerald-500';
    if (rate >= 0.65) return 'bg-emerald-200 text-emerald-900 border-emerald-300';
    if (rate >= 0.45) return 'bg-amber-100 text-amber-900 border-amber-200';
    return 'bg-rose-100 text-rose-800 border-rose-200';
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Lịch bận & Họp"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {perms.isCore && (
              <button type="button" onClick={() => openAddMeeting()} className={primaryBtnCls}>
                <Plus className="h-4 w-4" /> Chốt lịch họp
              </button>
            )}
            {!perms.canContribute && <Badge tone="slate">Viewer · Chỉ xem</Badge>}
            {members.length > 0 && (
              <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
                <button
                  type="button"
                  onClick={() => setMode('heatmap')}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                    mode === 'heatmap' ? 'brand-soft-bg brand-text' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Heatmap
                </button>
                {perms.canContribute && (
                  <button
                    type="button"
                    onClick={() => setMode('edit')}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                      mode === 'edit' ? 'brand-soft-bg brand-text' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Tick lịch bận
                  </button>
                )}
              </div>
            )}
          </div>
        }
      />

      {/* Weekly Meetings Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4.5 w-4.5 brand-text" />
            <h2 className="text-sm font-bold text-slate-900">Lịch họp định kỳ hàng tuần</h2>
            <Badge tone={weeklyMeetings.length > 0 ? 'brand' : 'slate'}>
              {weeklyMeetings.length} buổi
            </Badge>
          </div>
        </div>

        {weeklyMeetings.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
            Chưa chốt lịch họp cố định.{' '}
            {perms.isCore
              ? 'Chọn khung giờ trên Heatmap hoặc bấm "Chốt lịch họp" để thiết lập và gửi email cho team.'
              : 'Chờ Leader/Vice chốt lịch họp tuần.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {weeklyMeetings.map((mtg) => {
              const occ = getNextMeetingOccurrence(mtg);
              const rec = getMeetingRecipients(mtg, members);
              const partLabel =
                mtg.participants === 'ALL'
                  ? `Toàn team (${members.length})`
                  : mtg.participants === 'CORE'
                  ? 'Core Team'
                  : `${(mtg.customMemberIds || []).length} thành viên`;
              return (
                <div
                  key={mtg.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={occ.hoursUntil <= 24 ? 'amber' : 'emerald'}>
                          {occ.countdownLabel}
                        </Badge>
                        <Badge tone="slate">{partLabel}</Badge>
                      </div>
                      <h3 className="mt-1.5 text-sm font-extrabold text-slate-900 truncate">
                        {mtg.title}
                      </h3>
                      <p className="text-xs font-semibold text-slate-600">
                        {SCHEDULE_DAY_LABELS[mtg.day]} hàng tuần · {mtg.startTime} – {mtg.endTime}{' '}
                        <span className="font-normal text-slate-400">
                          (tiếp theo: {formatShortDate(occ.dateStr)})
                        </span>
                      </p>
                    </div>
                    {perms.isCore && (
                      <div className="flex shrink-0 gap-1">
                        <button
                          type="button"
                          onClick={() => openEditMeeting(mtg)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-700 cursor-pointer"
                          title="Sửa lịch họp"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMeeting(mtg.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          title="Xóa lịch họp"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    {mtg.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {mtg.location}
                      </span>
                    )}
                    {mtg.meetingLink && (
                      <a
                        href={safeUrl(mtg.meetingLink)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-bold brand-text hover:underline"
                      >
                        Mở link họp <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    <span className="text-[11px] text-slate-400">
                      Nhắc trước {mtg.remindBeforeHours}g · {rec.emails.length} email
                    </span>
                  </div>

                  {mtg.agenda && (
                    <p className="rounded-xl bg-white px-3 py-2 text-xs text-slate-600 whitespace-pre-line border border-slate-100">
                      {mtg.agenda}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <a
                        href={buildGoogleCalendarUrl({
                          title: `[${config.code}] ${mtg.title}`,
                          details: [mtg.agenda, mtg.meetingLink ? `Link họp: ${mtg.meetingLink}` : '']
                            .filter(Boolean)
                            .join('\n'),
                          location: mtg.meetingLink || mtg.location,
                          meeting: mtg,
                        })}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition hover:bg-slate-100"
                      >
                        <CalendarPlus className="h-3.5 w-3.5 brand-text" /> Google Calendar
                      </a>
                      <button
                        type="button"
                        onClick={() => downloadMeetingIcs(mtg, config.code)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition hover:bg-slate-100 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5 text-slate-500" /> .ics
                      </button>
                    </div>
                    {perms.isCore && (
                      <button
                        type="button"
                        onClick={() => void dispatchMeetingEmail(mtg, 'reminder')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 transition hover:bg-amber-100 cursor-pointer"
                      >
                        <Bell className="h-3.5 w-3.5" /> Nhắc họp ngay
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {members.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="h-6 w-6" />}
          title="Chưa có thành viên nào"
          description="Hãy thêm thành viên ở mục Nhân sự trước khi tick lịch bận và xem Heatmap."
        />
      ) : mode === 'heatmap' ? (
        <>
          {/* Filter + Best slots recommendation */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-2">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 brand-text" />
                  <h2 className="text-sm font-bold text-slate-900">Top khung giờ rảnh</h2>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { key: 'ALL', label: `Toàn team (${members.length})` },
                    { key: 'CORE', label: 'Core Team' },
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
                  {perms.isCore && (
                    <button
                      type="button"
                      onClick={() =>
                        openAddMeeting({
                          day: selectedSlot.day as WeeklyMeetingDay,
                          startTime: `${String(selectedSlot.hour).padStart(2, '0')}:00`,
                          endTime: `${String(selectedSlot.hour + 1).padStart(2, '0')}:00`,
                        })
                      }
                      className={`${primaryBtnCls} mt-2 w-full py-2 text-xs`}
                    >
                      <CalendarClock className="h-3.5 w-3.5" /> Chốt giờ này làm lịch họp tuần
                    </button>
                  )}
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
      ) : !currentMember ? (
        <EmptyState
          icon={<CalendarClock className="h-6 w-6" />}
          title="Chưa tìm thấy hồ sơ thành viên của bạn"
          description="Thêm hồ sơ của bạn vào danh sách nhân sự chương trình để tự tick lịch bận."
          action={
            perms.canContribute && user ? (
              <button type="button" onClick={addSelfToMembers} className={primaryBtnCls}>
                <Plus className="h-4 w-4" /> Thêm tôi vào danh sách để tick lịch
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-slate-500">Lịch bận của bạn:</span>
              <span className="font-extrabold text-slate-900">{currentMember.fullName}</span>
              <Badge tone="brand">{(busySchedule[currentMember.id] || []).length} khung bận</Badge>
            </div>
            <button
              type="button"
              onClick={clearMemberBusy}
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              Xóa lịch bận của tôi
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

      {/* Weekly Meeting Modal */}
      <Modal
        open={meetingModalOpen}
        onClose={() => setMeetingModalOpen(false)}
        title={editingMeeting.id ? 'Sửa lịch họp hàng tuần' : 'Chốt lịch họp hàng tuần'}
        size="lg"
      >
        <form onSubmit={(e) => void saveMeeting(e)} className="space-y-4">
          <div>
            <label className={labelCls}>Tên buổi họp *</label>
            <input
              required
              className={inputCls}
              value={editingMeeting.title}
              onChange={(e) => setEditingMeeting({ ...editingMeeting, title: e.target.value })}
              placeholder="VD: Họp định kỳ team TTKT"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className={labelCls}>Thứ hàng tuần</label>
              <select
                className={inputCls}
                value={editingMeeting.day}
                onChange={(e) =>
                  setEditingMeeting({ ...editingMeeting, day: e.target.value as WeeklyMeetingDay })
                }
              >
                {SCHEDULE_DAYS.map((d) => (
                  <option key={d} value={d}>
                    {SCHEDULE_DAY_LABELS[d]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Bắt đầu</label>
              <input
                type="time"
                className={inputCls}
                value={editingMeeting.startTime}
                onChange={(e) => setEditingMeeting({ ...editingMeeting, startTime: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Kết thúc</label>
              <input
                type="time"
                className={inputCls}
                value={editingMeeting.endTime}
                onChange={(e) => setEditingMeeting({ ...editingMeeting, endTime: e.target.value })}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Hình thức / Địa điểm</label>
              <input
                className={inputCls}
                value={editingMeeting.location}
                onChange={(e) => setEditingMeeting({ ...editingMeeting, location: e.target.value })}
                placeholder="Google Meet / Phòng B102..."
              />
            </div>
            <div>
              <label className={labelCls}>Link họp (nếu Online)</label>
              <input
                className={inputCls}
                value={editingMeeting.meetingLink}
                onChange={(e) => setEditingMeeting({ ...editingMeeting, meetingLink: e.target.value })}
                placeholder="https://meet.google.com/..."
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Thành phần tham dự</label>
              <select
                className={inputCls}
                value={editingMeeting.participants}
                onChange={(e) =>
                  setEditingMeeting({
                    ...editingMeeting,
                    participants: e.target.value as WeeklyMeeting['participants'],
                  })
                }
              >
                <option value="ALL">Toàn team ({members.length})</option>
                <option value="CORE">Chỉ Core Team (Leader / Vice)</option>
                <option value="CUSTOM">Chọn thành viên cụ thể</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Tự nhắc trước giờ họp</label>
              <select
                className={inputCls}
                value={editingMeeting.remindBeforeHours}
                onChange={(e) =>
                  setEditingMeeting({
                    ...editingMeeting,
                    remindBeforeHours: Number(e.target.value) || 2,
                  })
                }
              >
                <option value={1}>Trước 1 giờ</option>
                <option value={2}>Trước 2 giờ</option>
                <option value={6}>Trước 6 giờ</option>
                <option value={24}>Trước 1 ngày (24 giờ)</option>
              </select>
            </div>
          </div>

          {editingMeeting.participants === 'CUSTOM' && (
            <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              {members.map((m) => {
                const selected = (editingMeeting.customMemberIds || []).includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleCustomMember(m.id)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                      selected
                        ? 'brand-bg border-transparent text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                    }`}
                  >
                    {m.fullName}
                  </button>
                );
              })}
            </div>
          )}

          <div>
            <label className={labelCls}>Nội dung / Agenda</label>
            <textarea
              rows={2}
              className={inputCls}
              value={editingMeeting.agenda}
              onChange={(e) => setEditingMeeting({ ...editingMeeting, agenda: e.target.value })}
              placeholder="Cập nhật tiến độ, phân công task tuần mới..."
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-2.5 text-xs font-semibold text-sky-900">
            <input
              type="checkbox"
              checked={sendEmailOnSave}
              onChange={(e) => setSendEmailOnSave(e.target.checked)}
              className="h-4 w-4 accent-[var(--brand-primary)]"
            />
            <span>Gửi email thông báo cho thành viên ngay khi lưu</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              className={secondaryBtnCls}
              onClick={() => setMeetingModalOpen(false)}
            >
              Hủy
            </button>
            <button type="submit" className={primaryBtnCls}>
              Lưu lịch họp
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
