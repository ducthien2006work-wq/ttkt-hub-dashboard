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
import { GuidelineItem, GuidelineLevel, GuidelineTab } from '../../types/dashboard';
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
        subtitle="Nội dung tự động điền mã, tên chương trình và hashtag theo cài đặt hiện tại."
        actions={
          perms.canEditGuidelines ? (
            <button type="button" onClick={openAdd} className={primaryBtnCls}>
              <Plus className="h-4 w-4" />
              Thêm quy định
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
            <h3 className="text-sm font-bold text-slate-900">Bảng màu chủ đạo ({config.code})</h3>
            <p className="mt-0.5 text-xs text-slate-500">Đồng bộ trực tiếp với Cài đặt chương trình.</p>
            <div className="mt-4 flex flex-wrap gap-3">
              {[
                { label: 'Màu chính', hex: config.primaryColor },
                { label: 'Màu phụ / Accent', hex: config.accentColor },
                { label: 'Trắng nền', hex: '#FFFFFF' },
                { label: 'Xám nhạt', hex: '#F1F5F9' },
              ].map((sw) => (
                <div key={sw.label} className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-2 pr-3">
                  <div
                    className="h-9 w-9 rounded-lg border border-slate-200 shadow-inner"
                    style={{ backgroundColor: sw.hex }}
                  />
                  <div>
                    <p className="text-xs font-bold text-slate-800">{sw.label}</p>
                    <p className="font-mono text-[11px] text-slate-500">{sw.hex}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-5">
            <h3 className="text-sm font-bold text-rose-800">Cặp màu mặc định cần tránh</h3>
            <p className="mt-0.5 text-xs text-rose-700/80">
              Theo quy chuẩn nội bộ TTKT (có thể chỉnh sửa tùy concept từng sự kiện).
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              {[
                { label: 'Trắng – Đen', c1: '#FFFFFF', c2: '#0F172A' },
                { label: 'Trắng – Tím', c1: '#FFFFFF', c2: '#7C3AED' },
                { label: 'Đỏ – Vàng', c1: '#DC2626', c2: '#FACC15' },
              ].map((pair) => (
                <div
                  key={pair.label}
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
              ))}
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
        title={editing.id ? 'Chỉnh sửa quy định' : 'Thêm quy định / guideline mới'}
        subtitle="Mẹo: có thể dùng {{CODE}}, {{EVENT_NAME}}, {{ORG_NAME}}, {{HASHTAG}}, {{TAGLINE}} để tự động điền theo chương trình."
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
              Lưu quy định
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
