import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { getPermissions } from '../../lib/permissions';
import { ExpenseItem } from '../../types/dashboard';
import { formatShortDate, formatVND, safeUrl, toLocalDateString, uid } from '../../lib/utils';
import {
  Badge,
  EmptyState,
  Modal,
  SectionHeader,
  StatCard,
  inputCls,
  labelCls,
  primaryBtnCls,
  secondaryBtnCls,
} from '../ui/Modal';
import { DonutChart, HorizontalBarChart } from '../ui/Charts';

export const FinancePage: React.FC = () => {
  const { user, activeProgram, updateActiveProgram, notify } = useWorkspace();
  const perms = getPermissions(user?.role || 'Viewer');
  const { expenses, config, members } = activeProgram;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseItem>({
    id: '',
    item: '',
    purpose: '',
    quantity: 1,
    unitPrice: 0,
    payerName: '',
    payerBank: '',
    payerAccount: '',
    status: 'Chưa giải ngân',
    proofLink: '',
    date: toLocalDateString(),
  });

  const totals = useMemo(() => {
    const spent = expenses.reduce((s, e) => s + e.quantity * e.unitPrice, 0);
    const paid = expenses
      .filter((e) => e.status === 'Đã giải ngân')
      .reduce((s, e) => s + e.quantity * e.unitPrice, 0);
    const pending = spent - paid;
    const pct = config.budget > 0 ? Math.min(100, Math.round((spent / config.budget) * 100)) : 0;
    return { spent, paid, pending, pct };
  }, [expenses, config.budget]);

  const byPayer = useMemo(() => {
    const map = new Map<
      string,
      { name: string; bank: string; account: string; total: number; pending: number; count: number }
    >();
    expenses.forEach((e) => {
      const key = e.payerName.trim() || 'Chưa rõ';
      const curr = map.get(key) || {
        name: key,
        bank: e.payerBank,
        account: e.payerAccount,
        total: 0,
        pending: 0,
        count: 0,
      };
      const amount = e.quantity * e.unitPrice;
      curr.total += amount;
      if (e.status === 'Chưa giải ngân') curr.pending += amount;
      curr.count += 1;
      if (!curr.bank && e.payerBank) curr.bank = e.payerBank;
      if (!curr.account && e.payerAccount) curr.account = e.payerAccount;
      map.set(key, curr);
    });
    return [...map.values()].sort((a, b) => b.pending - a.pending);
  }, [expenses]);

  const saveExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing.item.trim()) return;
    const saved: ExpenseItem = {
      ...editing,
      id: editing.id || uid('ex'),
      quantity: Math.max(1, Number(editing.quantity) || 1),
      unitPrice: Math.max(0, Number(editing.unitPrice) || 0),
    };
    updateActiveProgram((prev) => ({
      ...prev,
      expenses: prev.expenses.some((x) => x.id === saved.id)
        ? prev.expenses.map((x) => (x.id === saved.id ? saved : x))
        : [saved, ...prev.expenses],
    }));
    setModalOpen(false);
    notify('Đã lưu khoản thực chi.');
  };

  const toggleStatus = (id: string) => {
    updateActiveProgram((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) =>
        e.id === id
          ? { ...e, status: e.status === 'Đã giải ngân' ? 'Chưa giải ngân' : 'Đã giải ngân' }
          : e
      ),
    }));
  };

  const deleteExpense = (id: string) => {
    updateActiveProgram((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== id),
    }));
    notify('Đã xóa khoản chi.');
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Thực chi & Hoàn ứng"
        actions={
          perms.canContribute ? (
            <button
              type="button"
              onClick={() => {
                setEditing({
                  id: '',
                  item: '',
                  purpose: '',
                  quantity: 1,
                  unitPrice: 0,
                  payerName: '',
                  payerBank: '',
                  payerAccount: '',
                  status: 'Chưa giải ngân',
                  proofLink: '',
                  date: toLocalDateString(),
                });
                setModalOpen(true);
              }}
              className={primaryBtnCls}
            >
              <Plus className="h-4 w-4" /> Thêm chi
            </button>
          ) : (
            <Badge tone="slate">Chỉ xem</Badge>
          )
        }
      />

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Ngân sách dự kiến"
          value={formatVND(config.budget)}
          hint={`Đã dùng ${totals.pct}% ngân sách`}
          icon={<Wallet className="h-5 w-5" />}
          tone="slate"
        />
        <StatCard
          label="Tổng thực chi"
          value={formatVND(totals.spent)}
          hint={`${expenses.length} khoản phát sinh`}
          icon={<Wallet className="h-5 w-5" />}
          tone="brand"
        />
        <StatCard
          label="Đã giải ngân"
          value={formatVND(totals.paid)}
          hint="Đã hoàn ứng xong"
          icon={<CheckCircle2 className="h-5 w-5" />}
          tone="emerald"
        />
        <StatCard
          label="Chưa giải ngân"
          value={formatVND(totals.pending)}
          hint="Cần hoàn ứng cho thành viên"
          icon={<Clock className="h-5 w-5" />}
          tone="amber"
        />
      </div>

      {/* Finance Analytics Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">Cơ cấu Ngân sách</h3>
            <span className={`text-xs font-bold ${totals.spent > config.budget && config.budget > 0 ? 'text-rose-600' : 'brand-text'}`}>
              {formatVND(totals.spent)} / {formatVND(config.budget)}
            </span>
          </div>
          <DonutChart
            size={146}
            centerValue={`${totals.pct}%`}
            centerLabel="Đã sử dụng"
            emptyText="Nhập ngân sách hoặc khoản chi để xem cơ cấu"
            formatValue={(v) => formatVND(v)}
            segments={
              config.budget > 0 && totals.spent > config.budget
                ? [
                    { label: 'Đã giải ngân', value: totals.paid, color: '#10B981' },
                    { label: 'Chờ giải ngân', value: totals.pending, color: '#F59E0B' },
                    { label: 'Vượt ngân sách', value: totals.spent - config.budget, color: '#F43F5E' },
                  ]
                : [
                    { label: 'Đã giải ngân', value: totals.paid, color: '#10B981' },
                    { label: 'Chờ giải ngân', value: totals.pending, color: '#F59E0B' },
                    { label: 'Còn lại', value: Math.max(0, config.budget - totals.spent), color: '#CBD5E1' },
                  ]
            }
          />
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Thực chi theo người ứng tiền</h3>
          <HorizontalBarChart
            emptyText="Chưa có khoản thực chi nào"
            formatValue={(v) => formatVND(v)}
            items={byPayer.slice(0, 6).map((p) => ({
              label: p.name,
              sublabel: `${p.count} khoản`,
              totalLabel: formatVND(p.total),
              segments: [
                { label: 'Đã giải ngân', value: Math.max(0, p.total - p.pending), color: '#10B981' },
                { label: 'Chờ giải ngân', value: p.pending, color: '#F59E0B' },
              ],
            }))}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        {/* Expense Table */}
        <div className="xl:col-span-2">
          {expenses.length === 0 ? (
            <EmptyState
              icon={<Wallet className="h-6 w-6" />}
              title="Chưa có khoản thực chi nào"
              description="Ghi lại các khoản chi thiết bị, in ấn, hậu cần để dễ dàng đối soát và giải ngân."
            />
          ) : (
            <>
              {/* Mobile stacked Expense Cards (Note #1) */}
              <div className="space-y-3 md:hidden">
                {expenses.map((ex) => (
                  <div key={ex.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900">{ex.item}</p>
                        <p className="text-xs text-slate-500">
                          {ex.purpose || formatShortDate(ex.date)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!perms.canApproveExpense}
                        onClick={() => toggleStatus(ex.id)}
                        className="shrink-0 disabled:opacity-75"
                      >
                        <Badge tone={ex.status === 'Đã giải ngân' ? 'emerald' : 'amber'}>
                          {ex.status}
                        </Badge>
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">
                        {ex.quantity} × {formatVND(ex.unitPrice)} • <strong className="text-slate-700">{ex.payerName || '—'}</strong>
                      </span>
                      <span className="text-sm font-extrabold text-slate-900">
                        {formatVND(ex.quantity * ex.unitPrice)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                      {ex.proofLink ? (
                        <a
                          href={safeUrl(ex.proofLink)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold brand-text hover:underline"
                        >
                          Minh chứng <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-[11px] text-slate-400">Không có link minh chứng</span>
                      )}
                      <div className="flex gap-1">
                        {perms.canContribute && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(ex);
                              setModalOpen(true);
                            }}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {perms.canDeleteRecords && (
                          <button
                            type="button"
                            onClick={() => deleteExpense(ex.id)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop table */}
              <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs md:block">
                <table className="w-full min-w-[740px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-3.5 py-3">Sản phẩm / Mục đích</th>
                    <th className="px-3.5 py-3 text-center">SL × Đơn giá</th>
                    <th className="px-3.5 py-3 text-right">Thành tiền</th>
                    <th className="px-3.5 py-3">Người chi</th>
                    <th className="px-3.5 py-3">Tình trạng</th>
                    <th className="px-3.5 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expenses.map((ex) => (
                    <tr key={ex.id} className="hover:bg-slate-50/70">
                      <td className="px-3.5 py-3 max-w-[230px]">
                        <p className="text-sm font-bold text-slate-900">{ex.item}</p>
                        <p className="text-[11px] text-slate-500">
                          {ex.purpose || formatShortDate(ex.date)}
                        </p>
                        {ex.proofLink && (
                          <a
                            href={safeUrl(ex.proofLink)}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-bold brand-text hover:underline"
                          >
                            Minh chứng <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                      </td>
                      <td className="px-3.5 py-3 text-center whitespace-nowrap text-slate-600">
                        {ex.quantity} × {formatVND(ex.unitPrice)}
                      </td>
                      <td className="px-3.5 py-3 text-right whitespace-nowrap text-sm font-extrabold text-slate-900">
                        {formatVND(ex.quantity * ex.unitPrice)}
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap font-medium text-slate-700">
                        {ex.payerName || '—'}
                      </td>
                      <td className="px-3.5 py-3">
                        <button
                          type="button"
                          disabled={!perms.canApproveExpense}
                          onClick={() => toggleStatus(ex.id)}
                          className="cursor-pointer disabled:cursor-not-allowed disabled:opacity-75"
                          title={
                            perms.canApproveExpense
                              ? 'Bấm để đổi trạng thái giải ngân'
                              : 'Chỉ Leader / Vice-Leader được xác nhận giải ngân'
                          }
                        >
                          <Badge tone={ex.status === 'Đã giải ngân' ? 'emerald' : 'amber'}>
                            {ex.status}
                          </Badge>
                        </button>
                      </td>
                      <td className="px-3.5 py-3 text-right whitespace-nowrap">
                        {perms.canContribute && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(ex);
                              setModalOpen(true);
                            }}
                            className="mr-1 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {perms.canDeleteRecords && (
                          <button
                            type="button"
                            onClick={() => deleteExpense(ex.id)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </div>

        {/* Reimbursement Summary by Payer */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">Hoàn ứng theo người chi</h2>
          <div className="mt-4 space-y-3">
            {byPayer.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">Chưa có dữ liệu.</p>
            ) : (
              byPayer.map((p) => (
                <div key={p.name} className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{p.name}</p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {p.bank || 'Ngân hàng: —'} · {p.account || 'STK: —'}
                      </p>
                    </div>
                    <Badge tone={p.pending > 0 ? 'amber' : 'emerald'}>
                      {p.pending > 0 ? `Cần trả ${formatVND(p.pending)}` : 'Đã xong'}
                    </Badge>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    Tổng chi: <strong className="text-slate-800">{formatVND(p.total)}</strong> ({p.count} khoản)
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Expense Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing.id ? 'Sửa khoản thực chi' : 'Thêm khoản thực chi'}
      >
        <form onSubmit={saveExpense} className="space-y-3.5">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Tên sản phẩm / khoản chi *</label>
              <input
                required
                className={inputCls}
                value={editing.item}
                onChange={(e) => setEditing({ ...editing, item: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Ngày chi</label>
              <input
                type="date"
                className={inputCls}
                value={editing.date}
                onChange={(e) => setEditing({ ...editing, date: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className={labelCls}>Mục đích sử dụng</label>
            <input
              className={inputCls}
              value={editing.purpose}
              onChange={(e) => setEditing({ ...editing, purpose: e.target.value })}
            />
          </div>
          <div className="grid gap-3.5 sm:grid-cols-3">
            <div>
              <label className={labelCls}>Số lượng</label>
              <input
                type="number"
                min={1}
                className={inputCls}
                value={editing.quantity}
                onChange={(e) => setEditing({ ...editing, quantity: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className={labelCls}>Đơn giá (VNĐ)</label>
              <input
                type="number"
                min={0}
                step={1000}
                className={inputCls}
                value={editing.unitPrice}
                onChange={(e) => setEditing({ ...editing, unitPrice: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className={labelCls}>Thành tiền</label>
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-extrabold text-slate-900">
                {formatVND((Number(editing.quantity) || 0) * (Number(editing.unitPrice) || 0))}
              </div>
            </div>
          </div>
          <div className="grid gap-3.5 sm:grid-cols-3">
            <div>
              <label className={labelCls}>Người chi</label>
              <input
                list="ex-members"
                className={inputCls}
                value={editing.payerName}
                onChange={(e) => setEditing({ ...editing, payerName: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Ngân hàng</label>
              <input
                className={inputCls}
                placeholder="MB / VCB / TCB..."
                value={editing.payerBank}
                onChange={(e) => setEditing({ ...editing, payerBank: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Số tài khoản</label>
              <input
                className={inputCls}
                value={editing.payerAccount}
                onChange={(e) => setEditing({ ...editing, payerAccount: e.target.value })}
              />
            </div>
          </div>
          <datalist id="ex-members">
            {members.map((m) => <option key={m.id} value={m.fullName} />)}
          </datalist>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Tình trạng giải ngân</label>
              <select
                disabled={!perms.canApproveExpense}
                className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-400`}
                value={editing.status}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    status: e.target.value as 'Chưa giải ngân' | 'Đã giải ngân',
                  })
                }
              >
                <option value="Chưa giải ngân">Chưa giải ngân</option>
                <option value="Đã giải ngân">Đã giải ngân</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Link hóa đơn / minh chứng</label>
              <input
                className={inputCls}
                placeholder="https://..."
                value={editing.proofLink}
                onChange={(e) => setEditing({ ...editing, proofLink: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={secondaryBtnCls} onClick={() => setModalOpen(false)}>Hủy</button>
            <button type="submit" className={primaryBtnCls}>Lưu</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
