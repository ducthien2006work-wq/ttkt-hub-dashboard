import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { Modal, inputCls, labelCls, primaryBtnCls, secondaryBtnCls } from './ui/Modal';
import { useWorkspace } from '../context/WorkspaceContext';

export const COLOR_PRESETS = [
  { name: 'Đỏ Cam (Năng động)', primary: '#D92D20', accent: '#F97316' },
  { name: 'Xanh Dương (Công nghệ)', primary: '#1D4ED8', accent: '#06B6D4' },
  { name: 'Tím Indigo (Học thuật)', primary: '#4F46E5', accent: '#EC4899' },
  { name: 'Xanh Ngọc (Bền vững)', primary: '#059669', accent: '#14B8A6' },
  { name: 'Vàng Hổ Phách (Lễ hội)', primary: '#B45309', accent: '#F59E0B' },
  { name: 'Hồng Coral (Sáng tạo)', primary: '#E11D48', accent: '#FB7185' },
];

export const CreateProgramModal: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  const { createProgram } = useWorkspace();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [orgName, setOrgName] = useState('Ban Truyền thông – Kỹ thuật');
  const [tagline, setTagline] = useState('CHỈN CHU • ĐÚNG GIỜ • RÕ RÀNG');
  const [period, setPeriod] = useState('2026');
  const [budget, setBudget] = useState('2000000');
  const [hashtag, setHashtag] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#1D4ED8');
  const [accentColor, setAccentColor] = useState('#06B6D4');
  const [teamsText, setTeamsText] = useState(
    'Đối ngoại – Khách mời\nTài chính – Hậu cần\nNội dung – Sân khấu'
  );
  const [includeRules, setIncludeRules] = useState(true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) return;
    createProgram({
      name,
      code,
      orgName,
      tagline,
      period,
      budget: Number(budget) || 0,
      primaryColor,
      accentColor,
      hashtag: hashtag.trim() || `#TTKT #${code.trim().toUpperCase()}`,
      externalTeams: teamsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      includeStandardGuidelines: includeRules,
    });
    setName('');
    setCode('');
    setHashtag('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Tạo chương trình mới"
      subtitle="Khởi tạo workspace trống áp dụng quy trình chuẩn TTKT cho mùa sự kiện/dự án mới."
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className={labelCls}>Tên chương trình / sự kiện *</label>
            <input
              type="text"
              required
              className={inputCls}
              placeholder="VD: Ngày hội Chào tân 2027"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>Mã viết tắt *</label>
            <input
              type="text"
              required
              maxLength={12}
              className={`${inputCls} uppercase`}
              placeholder="VD: CT27"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Đơn vị / Tên team</label>
            <input
              type="text"
              className={inputCls}
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>Thời gian chạy</label>
            <input
              type="text"
              className={inputCls}
              placeholder="VD: 03/2027 – 05/2027"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-1">
            <label className={labelCls}>Ngân sách dự kiến (VNĐ)</label>
            <input
              type="number"
              min={0}
              step={50000}
              className={inputCls}
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
            />
          </div>
          <div className="sm:col-span-1">
            <label className={labelCls}>Hashtag mặc định</label>
            <input
              type="text"
              className={inputCls}
              placeholder={`#TTKT #${code || 'PRJ'}`}
              value={hashtag}
              onChange={(e) => setHashtag(e.target.value)}
            />
          </div>
          <div className="sm:col-span-1">
            <label className={labelCls}>Tagline / Slogan</label>
            <input
              type="text"
              className={inputCls}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>Chọn màu nhận diện (Theme Palette)</label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {COLOR_PRESETS.map((preset) => {
              const selected =
                primaryColor.toLowerCase() === preset.primary.toLowerCase() &&
                accentColor.toLowerCase() === preset.accent.toLowerCase();
              return (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => {
                    setPrimaryColor(preset.primary);
                    setAccentColor(preset.accent);
                  }}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition cursor-pointer ${
                    selected
                      ? 'border-slate-900 bg-slate-900/5 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex shrink-0 -space-x-1">
                    <span
                      className="h-4 w-4 rounded-full border border-white"
                      style={{ backgroundColor: preset.primary }}
                    />
                    <span
                      className="h-4 w-4 rounded-full border border-white"
                      style={{ backgroundColor: preset.accent }}
                    />
                  </span>
                  <span className="truncate">{preset.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className={labelCls}>Danh sách ban phối hợp / Follow chéo (mỗi dòng 1 ban)</label>
          <textarea
            rows={3}
            className={inputCls}
            value={teamsText}
            onChange={(e) => setTeamsText(e.target.value)}
          />
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm">
          <input
            type="checkbox"
            checked={includeRules}
            onChange={(e) => setIncludeRules(e.target.checked)}
            className="h-4 w-4 accent-[var(--brand-primary)]"
          />
          <span className="font-medium text-slate-700">
            Kế thừa sẵn bộ Quy chế & Guideline chuẩn TTKT (tự thay mã <strong>{code || 'PRJ'}</strong>)
          </span>
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className={secondaryBtnCls} onClick={onClose}>
            Hủy
          </button>
          <button type="submit" className={primaryBtnCls}>
            <Plus className="h-4 w-4" />
            Tạo chương trình
          </button>
        </div>
      </form>
    </Modal>
  );
};
