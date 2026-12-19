import React, { useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { ContentPost, Member, TaskItem } from '../types/dashboard';
import {
  downloadSampleCsv,
  mapCsvToContentPosts,
  mapCsvToMembers,
  mapCsvToTasks,
} from '../lib/csv';
import { formatDayMonth } from '../lib/utils';
import { Badge, Modal, inputCls, primaryBtnCls, secondaryBtnCls } from './ui/Modal';

export type ImportKind = 'members' | 'tasks' | 'content';

interface ImportCsvModalProps {
  open: boolean;
  onClose: () => void;
  kind: ImportKind;
  programCode: string;
  defaultSection: string;
  existingContentCount: number;
  onConfirmMembers?: (items: Member[]) => void;
  onConfirmTasks?: (items: TaskItem[]) => void;
  onConfirmContent?: (items: ContentPost[]) => void;
}

const KIND_META: Record<ImportKind, { title: string; subtitle: string }> = {
  members: {
    title: 'Nhập danh sách thành viên từ CSV / Google Sheets',
    subtitle: 'Tải file .csv từ Google Sheets hoặc copy-paste thẳng vùng bảng vào ô bên dưới.',
  },
  tasks: {
    title: 'Nhập Task hàng loạt từ CSV / Google Sheets',
    subtitle: 'Tự nhận diện cột Section, Priority, Task Name, P.I.C, Deadline Final, Status.',
  },
  content: {
    title: 'Nhập Content Calendar từ CSV / Google Sheets',
    subtitle: 'Tự nhận diện tiêu đề, ngày On-Air, kênh, team đặt và tự tính hạn TT (−7d) / KT (−5d).',
  },
};

export const ImportCsvModal: React.FC<ImportCsvModalProps> = ({
  open,
  onClose,
  kind,
  programCode,
  defaultSection,
  existingContentCount,
  onConfirmMembers,
  onConfirmTasks,
  onConfirmContent,
}) => {
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const parsed = useMemo((): {
    items: (Member | TaskItem | ContentPost)[];
    count: number;
    detectedColumns: string[];
    previewRows: Record<string, string>[];
  } => {
    if (!rawText.trim()) {
      return { items: [], count: 0, detectedColumns: [], previewRows: [] };
    }
    if (kind === 'members') {
      const res = mapCsvToMembers(rawText);
      return {
        items: res.items,
        count: res.items.length,
        detectedColumns: res.detectedColumns,
        previewRows: res.items.slice(0, 8).map((m) => ({
          'Họ tên': m.fullName,
          'Lớp': m.classUnit || '—',
          'Vai trò': m.role,
          'Mảng': m.track,
        })),
      };
    }
    if (kind === 'tasks') {
      const res = mapCsvToTasks(rawText, defaultSection);
      return {
        items: res.items,
        count: res.items.length,
        detectedColumns: res.detectedColumns,
        previewRows: res.items.slice(0, 8).map((t) => ({
          'Tên Task': t.name,
          'Phân ban': t.section,
          'Ưu tiên': t.priority,
          'P.I.C': t.pic || '—',
          'Deadline': t.deadlineFinal ? formatDayMonth(t.deadlineFinal) : '—',
        })),
      };
    }
    const res = mapCsvToContentPosts(rawText, programCode, existingContentCount);
    return {
      items: res.items,
      count: res.items.length,
      detectedColumns: res.detectedColumns,
      previewRows: res.items.slice(0, 8).map((p) => ({
        'Mã': p.code,
        'On-Air': formatDayMonth(p.onAirDate),
        'Tiêu đề': p.title,
        'TT (−7d)': formatDayMonth(p.ttDeadline),
        'KT (−5d)': formatDayMonth(p.ktDeadline),
        'Kênh': p.platform,
      })),
    };
  }, [rawText, kind, programCode, defaultSection, existingContentCount]);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setRawText(String(reader.result || ''));
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleConfirm = () => {
    if (!parsed.count || !('items' in parsed)) return;
    if (kind === 'members' && onConfirmMembers) onConfirmMembers(parsed.items as Member[]);
    if (kind === 'tasks' && onConfirmTasks) onConfirmTasks(parsed.items as TaskItem[]);
    if (kind === 'content' && onConfirmContent) onConfirmContent(parsed.items as ContentPost[]);
    setRawText('');
    setFileName('');
    onClose();
  };

  const previewHeaders = parsed.previewRows.length > 0 ? Object.keys(parsed.previewRows[0]) : [];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={KIND_META[kind].title}
      subtitle={KIND_META[kind].subtitle}
      size="xl"
    >
      <div className="space-y-4">
        {/* Upload / Sample bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="brand-soft-bg brand-text flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-800">
                {fileName || 'Chọn file .csv từ máy tính (hoặc dán ở ô dưới)'}
              </p>
              <p className="text-xs text-slate-500">
                Trong Google Sheets: <strong>Tệp → Tải xuống → Giá trị phân tách bằng dấu phẩy (.csv)</strong>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadSampleCsv(kind)}
              className={secondaryBtnCls}
            >
              <Download className="h-3.5 w-3.5" /> Tải CSV mẫu
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className={primaryBtnCls}
            >
              <Upload className="h-3.5 w-3.5" /> Chọn file .csv
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.tsv,.txt"
              onChange={handleFile}
              className="hidden"
            />
          </div>
        </div>

        {/* Paste area */}
        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-600">
            Hoặc copy-paste trực tiếp dữ liệu từ Google Sheets / Excel (hỗ trợ cả dấu phẩy CSV & Tab TSV):
          </label>
          <textarea
            rows={5}
            className={`${inputCls} font-mono text-xs`}
            placeholder={
              kind === 'content'
                ? 'ON AIR\tBÀI ĐĂNG DỰ KIẾN\tTEAM\tPLATFORM\n25/12/2026\tTeaser sự kiện\tTTKT\tFanpage'
                : kind === 'tasks'
                ? 'Section\tPriority\tTask Name\tP.I.C\tDeadline Final\nThiết kế\tHigh\tLàm poster chính\tThảo Vy\t28/12/2026'
                : 'Họ và tên\tLớp\tVai trò\tMảng\tKỹ năng\nNguyễn Văn A\tK65\tMember\tTruyền thông\tCopywriting'
            }
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              if (fileName) setFileName('');
            }}
          />
        </div>

        {/* Preview */}
        {rawText.trim() && (
          <div className="space-y-2.5">
            {parsed.count > 0 ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="emerald">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Sẵn sàng nhập {parsed.count} dòng hợp lệ
                  </Badge>
                  {parsed.detectedColumns.length > 0 && (
                    <span className="text-xs text-slate-500">
                      Đã khớp cột: <strong className="text-slate-700">{parsed.detectedColumns.join(', ')}</strong>
                    </span>
                  )}
                </div>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 font-bold text-slate-600">
                      <tr>
                        {previewHeaders.map((h) => (
                          <th key={h} className="px-3 py-2 whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsed.previewRows.map((row, idx) => (
                        <tr key={idx}>
                          {previewHeaders.map((h) => (
                            <td key={h} className="px-3 py-2 max-w-[220px] truncate text-slate-700">
                              {row[h]}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {parsed.count > 8 && (
                  <p className="text-xs text-slate-400">
                    Đang xem trước 8/{parsed.count} dòng đầu tiên.
                  </p>
                )}
              </>
            ) : (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Chưa nhận diện được dòng dữ liệu hợp lệ. Hãy kiểm tra dòng tiêu đề đầu tiên (vd: <strong>Họ và tên</strong>, <strong>Tên Task</strong>, hoặc <strong>Bài đăng dự kiến</strong>) hoặc bấm <strong>Tải CSV mẫu</strong>.
                </span>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            className={secondaryBtnCls}
            onClick={() => {
              setRawText('');
              setFileName('');
              onClose();
            }}
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={parsed.count === 0}
            className={primaryBtnCls}
            onClick={handleConfirm}
          >
            <Upload className="h-4 w-4" />
            Xác nhận nhập {parsed.count > 0 ? `${parsed.count} dòng` : ''}
          </button>
        </div>
      </div>
    </Modal>
  );
};
