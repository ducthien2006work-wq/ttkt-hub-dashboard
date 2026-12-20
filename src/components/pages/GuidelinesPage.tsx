import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  Film,
  Info,
  Palette,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  AvoidedColorPair,
  BrandColorSwatch,
  GuidelineItem,
  GuidelineLevel,
  GuidelineTab,
} from '../../types/dashboard';
import { interpolateRuleText, safeUrl, uid } from '../../lib/utils';
import { getPermissions } from '../../lib/permissions';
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

const TABS: { key: GuidelineTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { key: 'work_rules', label: 'Quy tắc làm việc', icon: ShieldAlert },
  { key: 'formatting', label: 'Quy tắc trình bày', icon: FileText },
  { key: 'content', label: 'Content Guideline', icon: BookOpen },
  { key: 'design', label: 'Design Guideline', icon: Palette },
  { key: 'video', label: 'Video Guideline', icon: Film },
];

const LEVEL_META: Record<
  GuidelineLevel,
  { label: string; tone: 'brand' | 'emerald' | 'rose' | 'sky'; icon: React.FC<{ className?: string }> }
> = {
  mandatory: { label: 'Bắt buộc', tone: 'brand', icon: ShieldAlert },
  forbidden: { label: 'Cấm / Tránh', tone: 'rose', icon: AlertOctagon },
  recommended: { label: 'Khuyến nghị', tone: 'emerald', icon: CheckCircle2 },
  info: { label: 'Lưu ý chung', tone: 'sky', icon: Info },
};

const emptyRule = (tab: GuidelineTab): GuidelineItem => ({
  id: '',
  tab,
  category: '',
  title: '',
  content: '',
  level: 'mandatory',
  linkUrl: '',
  linkLabel: '',
});

export const GuidelinesPage: React.FC = () => {
  const { user, activeProgram, updateActiveProgram, notify } = useWorkspace();
  const perms = getPermissions(user?.role || 'Viewer');
  const { guidelines, config } = activeProgram;

  const [tab, setTab] = useState<GuidelineTab>('work_rules');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GuidelineItem>(emptyRule('work_rules'));

  const [paletteModalOpen, setPaletteModalOpen] = useState(false);
  const [draftPalette, setDraftPalette] = useState<BrandColorSwatch[]>([]);
  const [avoidedModalOpen, setAvoidedModalOpen] = useState(false);
  const [draftAvoided, setDraftAvoided] = useState<AvoidedColorPair[]>([]);

  const resolvedPalette: BrandColorSwatch[] = useMemo(() => {
    if (config.brandPalette && config.brandPalette.length > 0) return config.brandPalette;
    return [
      { id: 'sw-primary', label: 'Màu chính', hex: config.primaryColor || '#D92D20', usage: 'Chủ đạo' },
      { id: 'sw-accent', label: 'Màu phụ / Accent', hex: config.accentColor || '#F97316', usage: 'Nhấn' },
      { id: 'sw-white', label: 'Trắng nền', hex: '#FFFFFF', usage: 'Nền sáng' },
      { id: 'sw-gray', label: 'Xám nhạt', hex: '#F1F5F9', usage: 'Khung phụ' },
    ];
  }, [config.accentColor, config.brandPalette, config.primaryColor]);

  const resolvedAvoided: AvoidedColorPair[] = useMemo(() => {
    if (Array.isArray(config.avoidedColorPairs)) return config.avoidedColorPairs;
    return [
      { id: 'av-1', label: 'Trắng – Đen', c1: '#FFFFFF', c2: '#0F172A' },
      { id: 'av-2', label: 'Trắng – Tím', c1: '#FFFFFF', c2: '#7C3AED' },
      { id: 'av-3', label: 'Đỏ – Vàng', c1: '#DC2626', c2: '#FACC15' },
    ];
  }, [config.avoidedColorPairs]);

  const normalizeHex = (raw: string, fallback = '#D92D20') => {
    const cleaned = raw.trim().toUpperCase();
    if (/^#[0-9A-F]{6}$/.test(cleaned)) return cleaned;
    if (/^[0-9A-F]{6}$/.test(cleaned)) return `#${cleaned}`;
    if (/^#([0-9A-F]{3})$/.test(cleaned)) {
      const s = cleaned.slice(1);
      return `#${s[0]}${s[0]}${s[1]}${s[1]}${s[2]}${s[2]}`;
    }
    return fallback;
  };

  const copyHex = (hex: string) => {
    const up = hex.toUpperCase();
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(up).catch(() => undefined);
    }
    notify(`Đã copy mã màu ${up}`);
  };

  const openPaletteEditor = () => {
    setDraftPalette(resolvedPalette.map((s) => ({ ...s })));
    setPaletteModalOpen(true);
  };

  const savePalette = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftPalette
      .map((sw, idx) => ({
        id: sw.id || uid('sw'),
        label: sw.label.trim() || `Màu ${idx + 1}`,
        hex: normalizeHex(sw.hex, idx === 0 ? config.primaryColor : '#64748B'),
        usage: sw.usage?.trim() || '',
      }))
      .filter(Boolean);
    if (cleaned.length === 0) return;
    updateActiveProgram((prev) => ({
      ...prev,
      config: {
        ...prev.config,
        brandPalette: cleaned,
        primaryColor: cleaned[0]?.hex || prev.config.primaryColor,
        accentColor: cleaned[1]?.hex || prev.config.accentColor,
      },
    }));
    setPaletteModalOpen(false);
    notify('Đã cập nhật bảng màu chương trình!');
  };

  const openAvoidedEditor = () => {
    setDraftAvoided(resolvedAvoided.map((p) => ({ ...p })));
    setAvoidedModalOpen(true);
  };

  const saveAvoided = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftAvoided.map((p, idx) => ({
      id: p.id || uid('av'),
      label: p.label.trim() || `Cặp ${idx + 1}`,
      c1: normalizeHex(p.c1, '#FFFFFF'),
      c2: normalizeHex(p.c2, '#0F172A'),
    }));
    updateActiveProgram((prev) => ({
      ...prev,
      config: {
        ...prev.config,
        avoidedColorPairs: cleaned,
      },
    }));
    setAvoidedModalOpen(false);
    notify('Đã cập nhật cặp màu cần tránh!');
  };

  const items = useMemo(() => guidelines.filter((g) => g.tab === tab), [guidelines, tab]);

  const grouped = useMemo(() => {
    const map = new Map<string, GuidelineItem[]>();
    items.forEach((item) => {
      const cat = item.category.trim() || 'Quy định chung';
      const arr = map.get(cat) || [];
      arr.push(item);
      map.set(cat, arr);
    });
    return [...map.entries()];
  }, [items]);

  const openAdd = () => {
    setEditing(emptyRule(tab));
    setModalOpen(true);
  };

  const openEdit = (item: GuidelineItem) => {
    setEditing({ ...item });
    setModalOpen(true);
  };

  const saveRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing.title.trim() || !editing.content.trim()) return;
    const saved: GuidelineItem = {
      ...editing,
      id: editing.id || uid('g'),
      category: editing.category.trim() || 'Quy định chung',
    };
    updateActiveProgram((prev) => {
      const exists = prev.guidelines.some((g) => g.id === saved.id);
      return {
        ...prev,
        guidelines: exists
          ? prev.guidelines.map((g) => (g.id === saved.id ? saved : g))
          : [...prev.guidelines, saved],
      };
    });
    notify('Đã lưu quy định / guideline.');
    setModalOpen(false);
  };

  const deleteRule = (id: string) => {
    updateActiveProgram((prev) => ({
      ...prev,
      guidelines: prev.guidelines.filter((g) => g.id !== id),
    }));
    notify('Đã xóa quy định.');
  };

  return (
    <div>
      <SectionHeader
        title="Quy chế & Brand Guidelines"
        badge={config.code}
        actions={
          perms.canEditGuidelines ? (
            <button type="button" onClick={openAdd} className={primaryBtnCls}>
              <Plus className="h-4 w-4" />
              Thêm
            </button>
          ) : (
            <Badge tone="slate">Chỉ xem</Badge>
          )
        }
      />

      {/* Tabs */}
      <div className="mb-6 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          const count = guidelines.filter((g) => g.tab === t.key).length;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition cursor-pointer ${
                active
                  ? 'brand-bg border-transparent text-white shadow-xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{t.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  active ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Live Brand Swatch panel inside Design Guideline */}
      {tab === 'design' && (
        <div className="mb-5 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">Bảng màu ({config.code})</h3>
              {perms.canEditGuidelines && (
                <button
                  type="button"
                  onClick={openPaletteEditor}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 transition hover:bg-slate-100 cursor-pointer"
                >
                  <Pencil className="h-3 w-3" /> Sửa bảng màu
                </button>
              )}
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
              {resolvedPalette.map((sw) => (
                <button
                  key={sw.id}
                  type="button"
                  onClick={() => copyHex(sw.hex)}
                  title="Nhấn để copy mã màu"
                  className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-2 pr-3 text-left transition hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
                >
                  <div
                    className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 shadow-inner"
                    style={{ backgroundColor: sw.hex }}
                  />
                  <div>
                    <p className="text-xs font-bold text-slate-800">{sw.label}</p>
                    <p className="font-mono text-[11px] text-slate-500">
                      {sw.hex.toUpperCase()}
                      {sw.usage ? ` · ${sw.usage}` : ''}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-rose-800">Cặp màu cần tránh</h3>
              {perms.canEditGuidelines && (
                <button
                  type="button"
                  onClick={openAvoidedEditor}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-bold text-rose-700 transition hover:bg-rose-100 cursor-pointer"
                >
                  <Pencil className="h-3 w-3" /> Sửa
                </button>
              )}
            </div>
            <div className="mt-4 flex flex-wrap gap-2.5">
              {resolvedAvoided.length === 0 ? (
                <p className="text-xs text-rose-600/80">Chưa khai báo cặp màu cần tránh.</p>
              ) : (
                resolvedAvoided.map((pair) => (
                  <div
                    key={pair.id}
                    className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-bold text-rose-700"
                  >
                    <span className="flex -space-x-1">
                      <span
                        className="h-4 w-4 rounded-full border border-slate-300"
                        style={{ backgroundColor: pair.c1 }}
                      />
                      <span
                        className="h-4 w-4 rounded-full border border-slate-300"
                        style={{ backgroundColor: pair.c2 }}
                      />
                    </span>
                    <span className="line-through">{pair.label}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {grouped.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" />}
          title="Chưa có quy định trong mục này"
          description="Thêm nội quy, tiêu chuẩn đặt tên file hoặc lưu ý kiểm duyệt để cả team dễ tra cứu."
          action={
            <button type="button" onClick={openAdd} className={primaryBtnCls}>
              <Plus className="h-4 w-4" /> Thêm quy định đầu tiên
            </button>
          }
        />
      ) : (
        <div className="space-y-6">
          {grouped.map(([category, groupItems]) => (
            <div key={category}>
              <h2 className="mb-3 text-sm font-extrabold uppercase tracking-wider text-slate-500">
                {category}
              </h2>
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {groupItems.map((item) => {
                  const meta = LEVEL_META[item.level];
                  const Icon = meta.icon;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1.5">
                          <Badge tone={meta.tone}>
                            <Icon className="h-3 w-3" />
                            {meta.label}
                          </Badge>
                          <h3 className="text-base font-bold text-slate-900">
                            {interpolateRuleText(item.title, config)}
                          </h3>
                        </div>
                        {perms.canEditGuidelines && (
                          <div className="flex shrink-0 gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteRule(item.id)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                      <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                        {interpolateRuleText(item.content, config)}
                      </p>
                      {item.linkUrl && (
                        <a
                          href={safeUrl(item.linkUrl)}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-3 inline-flex items-center gap-1 text-xs font-bold brand-text hover:underline"
                        >
                          {item.linkLabel || 'Mở tài liệu liên quan'}
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Rule Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing.id ? 'Sửa quy định' : 'Thêm quy định'}
        subtitle="Biến: {{CODE}} {{EVENT_NAME}} {{HASHTAG}}"
      >
        <form onSubmit={saveRule} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Tab hiển thị</label>
              <select
                className={inputCls}
                value={editing.tab}
                onChange={(e) => setEditing({ ...editing, tab: e.target.value as GuidelineTab })}
              >
                {TABS.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Mức độ</label>
              <select
                className={inputCls}
                value={editing.level}
                onChange={(e) => setEditing({ ...editing, level: e.target.value as GuidelineLevel })}
              >
                <option value="mandatory">Bắt buộc</option>
                <option value="forbidden">Cấm / Tránh</option>
                <option value="recommended">Khuyến nghị</option>
                <option value="info">Lưu ý chung</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelCls}>Nhóm / Đầu mục</label>
            <input
              className={inputCls}
              placeholder="VD: Check tin nhắn, Drive & Đặt tên..."
              value={editing.category}
              onChange={(e) => setEditing({ ...editing, category: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Tiêu đề *</label>
            <input
              required
              className={inputCls}
              value={editing.title}
              onChange={(e) => setEditing({ ...editing, title: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Nội dung chi tiết *</label>
            <textarea
              required
              rows={5}
              className={inputCls}
              value={editing.content}
              onChange={(e) => setEditing({ ...editing, content: e.target.value })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Link đính kèm (tùy chọn)</label>
              <input
                className={inputCls}
                placeholder="https://..."
                value={editing.linkUrl || ''}
                onChange={(e) => setEditing({ ...editing, linkUrl: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Tên hiển thị link</label>
              <input
                className={inputCls}
                placeholder="VD: Mở thư mục Logo"
                value={editing.linkLabel || ''}
                onChange={(e) => setEditing({ ...editing, linkLabel: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={secondaryBtnCls} onClick={() => setModalOpen(false)}>
              Hủy
            </button>
            <button type="submit" className={primaryBtnCls}>
              Lưu
            </button>
          </div>
        </form>
      </Modal>
      {/* Palette Editor Modal */}
      <Modal
        open={paletteModalOpen}
        onClose={() => setPaletteModalOpen(false)}
        title={`Sửa bảng màu (${config.code})`}
        subtitle="Màu đầu tiên & thứ hai sẽ tự đồng bộ làm Màu chính / Màu phụ toàn web."
        size="lg"
      >
        <form onSubmit={savePalette} className="space-y-3">
          {draftPalette.map((sw, idx) => (
            <div
              key={sw.id}
              className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12 sm:items-center"
            >
              <div className="flex items-center gap-2 sm:col-span-3">
                <input
                  type="color"
                  value={/^#[0-9A-Fa-f]{6}$/.test(sw.hex) ? sw.hex : '#D92D20'}
                  onChange={(e) => {
                    const next = [...draftPalette];
                    next[idx] = { ...sw, hex: e.target.value.toUpperCase() };
                    setDraftPalette(next);
                  }}
                  className="h-9 w-11 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5"
                />
                <input
                  className={`${inputCls} font-mono text-xs`}
                  value={sw.hex}
                  onChange={(e) => {
                    const next = [...draftPalette];
                    next[idx] = { ...sw, hex: e.target.value };
                    setDraftPalette(next);
                  }}
                  placeholder="#D92D20"
                />
              </div>
              <div className="sm:col-span-4">
                <input
                  className={inputCls}
                  value={sw.label}
                  onChange={(e) => {
                    const next = [...draftPalette];
                    next[idx] = { ...sw, label: e.target.value };
                    setDraftPalette(next);
                  }}
                  placeholder={idx === 0 ? 'Màu chính' : idx === 1 ? 'Màu phụ' : 'Tên màu'}
                />
              </div>
              <div className="sm:col-span-4">
                <input
                  className={inputCls}
                  value={sw.usage || ''}
                  onChange={(e) => {
                    const next = [...draftPalette];
                    next[idx] = { ...sw, usage: e.target.value };
                    setDraftPalette(next);
                  }}
                  placeholder="Ghi chú (VD: Nền, Chữ, CTA...)"
                />
              </div>
              <div className="flex justify-end sm:col-span-1">
                <button
                  type="button"
                  disabled={draftPalette.length <= 2}
                  onClick={() => setDraftPalette(draftPalette.filter((_, i) => i !== idx))}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                  title="Xóa màu"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={() =>
                setDraftPalette([
                  ...draftPalette,
                  { id: uid('sw'), label: `Màu ${draftPalette.length + 1}`, hex: '#0EA5E9', usage: '' },
                ])
              }
              className={secondaryBtnCls}
            >
              <Plus className="h-4 w-4" /> Thêm màu
            </button>
            <div className="flex gap-2">
              <button type="button" className={secondaryBtnCls} onClick={() => setPaletteModalOpen(false)}>
                Hủy
              </button>
              <button type="submit" className={primaryBtnCls}>
                Lưu bảng màu
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Avoided Color Pairs Editor Modal */}
      <Modal
        open={avoidedModalOpen}
        onClose={() => setAvoidedModalOpen(false)}
        title="Sửa cặp màu cần tránh"
      >
        <form onSubmit={saveAvoided} className="space-y-3">
          {draftAvoided.map((pair, idx) => (
            <div
              key={pair.id}
              className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-200 bg-rose-50/40 p-2.5"
            >
              <input
                type="color"
                value={/^#[0-9A-Fa-f]{6}$/.test(pair.c1) ? pair.c1 : '#FFFFFF'}
                onChange={(e) => {
                  const next = [...draftAvoided];
                  next[idx] = { ...pair, c1: e.target.value.toUpperCase() };
                  setDraftAvoided(next);
                }}
                className="h-9 w-10 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5"
              />
              <input
                type="color"
                value={/^#[0-9A-Fa-f]{6}$/.test(pair.c2) ? pair.c2 : '#0F172A'}
                onChange={(e) => {
                  const next = [...draftAvoided];
                  next[idx] = { ...pair, c2: e.target.value.toUpperCase() };
                  setDraftAvoided(next);
                }}
                className="h-9 w-10 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5"
              />
              <input
                className={`${inputCls} min-w-[140px] flex-1`}
                value={pair.label}
                onChange={(e) => {
                  const next = [...draftAvoided];
                  next[idx] = { ...pair, label: e.target.value };
                  setDraftAvoided(next);
                }}
                placeholder="VD: Đỏ – Vàng"
              />
              <button
                type="button"
                onClick={() => setDraftAvoided(draftAvoided.filter((_, i) => i !== idx))}
                className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-100 hover:text-rose-700 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={() =>
                setDraftAvoided([
                  ...draftAvoided,
                  { id: uid('av'), label: 'Cặp mới', c1: '#FFFFFF', c2: '#EF4444' },
                ])
              }
              className={secondaryBtnCls}
            >
              <Plus className="h-4 w-4" /> Thêm cặp màu
            </button>
            <div className="flex gap-2">
              <button type="button" className={secondaryBtnCls} onClick={() => setAvoidedModalOpen(false)}>
                Hủy
              </button>
              <button type="submit" className={primaryBtnCls}>
                Lưu
              </button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
};
