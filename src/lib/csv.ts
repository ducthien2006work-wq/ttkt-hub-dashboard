import {
  ContentPost,
  ContentTrackStatus,
  Member,
  MemberRole,
  MemberTrack,
  TaskItem,
  TaskPriority,
  TaskStatus,
} from '../types/dashboard';
import { subtractDays, toLocalDateString, uid } from './utils';

/**
 * RFC-4180 style parser supporting both CSV (comma) and TSV (tab from Google Sheets copy/paste),
 * UTF-8 BOM, quoted fields, and escaped quotes.
 */
export function parseDelimitedText(raw: string): string[][] {
  const cleaned = raw.replace(/^\uFEFF/, '');
  if (!cleaned.trim()) return [];

  // Auto-detect delimiter from the first 5 non-empty lines
  const sampleLines = cleaned
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0)
    .slice(0, 5);
  const tabCount = sampleLines.reduce((s, l) => s + (l.match(/\t/g) || []).length, 0);
  const commaCount = sampleLines.reduce((s, l) => s + (l.match(/,/g) || []).length, 0);
  const semiCount = sampleLines.reduce((s, l) => s + (l.match(/;/g) || []).length, 0);
  const delimiter = tabCount > commaCount && tabCount > 0 ? '\t' : semiCount > commaCount && semiCount > 0 ? ';' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export function escapeCsvCell(val: string | number | boolean | undefined | null): string {
  const s = val === undefined || val === null ? '' : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | undefined | null)[][]
): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  // UTF-8 BOM ensures Excel opens Vietnamese characters cleanly
  const content = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function normHeader(h: string): string {
  return h
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeDateInput(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  // YYYY-MM-DD or YYYY-MM-DD HH:mm:ss
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  // DD/MM/YYYY or DD-MM-YYYY
  const vnMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (vnMatch) {
    const [, d, m, y] = vnMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  // DD/MM (assume current year)
  const shortMatch = s.match(/^(\d{1,2})[-/](\d{1,2})$/);
  if (shortMatch) {
    const [, d, m] = shortMatch;
    const y = new Date().getFullYear();
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  return '';
}

function parseBool(raw: string): boolean {
  const v = normHeader(raw);
  return ['true', '1', 'x', 'yes', 'co', 'done', 'ok', 'checked', 'duyet'].includes(v);
}

function findHeaderRow(rows: string[][], keywords: string[]): { headerIdx: number; cols: string[] } {
  const maxScan = Math.min(rows.length, 8);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < maxScan; i++) {
    const normCols = rows[i].map(normHeader);
    let score = 0;
    for (const kw of keywords) {
      if (normCols.some((c) => c.includes(kw))) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return { headerIdx: bestIdx, cols: rows[bestIdx].map(normHeader) };
}

function colIndex(cols: string[], patterns: string[]): number {
  for (const p of patterns) {
    const exact = cols.findIndex((c) => c === p);
    if (exact >= 0) return exact;
  }
  for (const p of patterns) {
    const partial = cols.findIndex((c) => c.includes(p));
    if (partial >= 0) return partial;
  }
  return -1;
}

export interface CsvParseResult<T> {
  items: T[];
  detectedColumns: string[];
  rawHeaders: string[];
}

export function mapCsvToMembers(rawText: string): CsvParseResult<Member> {
  const rows = parseDelimitedText(rawText);
  if (rows.length < 2) return { items: [], detectedColumns: [], rawHeaders: [] };

  const { headerIdx, cols } = findHeaderRow(rows, ['ho va ten', 'ho ten', 'name', 'lop', 'mssv', 'sdt', 'mail', 'vai tro']);
  const rawHeaders = rows[headerIdx];

  const iName = colIndex(cols, ['ho va ten', 'ho ten', 'full name', 'fullname', 'name', 'ten']);
  const iNick = colIndex(cols, ['nickname', 'biet danh', 'ten goi']);
  const iClass = colIndex(cols, ['lop', 'class', 'don vi']);
  const iDob = colIndex(cols, ['ngay sinh', 'dob', 'sinh nhat']);
  const iMssv = colIndex(cols, ['mssv', 'ma sv', 'student id']);
  const iPhone = colIndex(cols, ['sdt', 'so dien thoai', 'dien thoai', 'phone']);
  const iEmail = colIndex(cols, ['email', 'mail']);
  const iSocial = colIndex(cols, ['facebook', 'fb', 'link', 'portfolio']);
  const iRole = colIndex(cols, ['vai tro', 'role', 'chuc vu']);
  const iTrack = colIndex(cols, ['mang', 'track', 'chuyen mon', 'ban']);
  const iSkills = colIndex(cols, ['ky nang', 'skills', 'the manh']);

  const detectedColumns: string[] = [];
  if (iName >= 0) detectedColumns.push('Họ tên');
  if (iClass >= 0) detectedColumns.push('Lớp/Đơn vị');
  if (iRole >= 0) detectedColumns.push('Vai trò');
  if (iTrack >= 0) detectedColumns.push('Mảng');
  if (iPhone >= 0) detectedColumns.push('SĐT');
  if (iEmail >= 0) detectedColumns.push('Email');
  if (iSkills >= 0) detectedColumns.push('Kỹ năng');

  const items: Member[] = [];
  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    const fullName = iName >= 0 ? row[iName] || '' : '';
    if (!fullName.trim()) continue;

    const rawRole = iRole >= 0 ? normHeader(row[iRole] || '') : '';
    const role: MemberRole =
      rawRole.includes('vice') || rawRole.includes('pho')
        ? 'Vice-Leader'
        : rawRole.includes('lead') || rawRole.includes('truong')
        ? 'Leader'
        : rawRole.includes('support') || rawRole.includes('ho tro') || rawRole.includes('ctv')
        ? 'Support'
        : 'Member';

    const rawTrack = iTrack >= 0 ? normHeader(row[iTrack] || '') : '';
    const track: MemberTrack =
      rawTrack.includes('ca hai') || (rawTrack.includes('tt') && rawTrack.includes('kt'))
        ? 'Cả hai'
        : rawTrack.includes('ky thuat') || rawTrack === 'kt' || rawTrack.includes('design') || rawTrack.includes('video')
        ? 'Kỹ thuật'
        : 'Truyền thông';

    items.push({
      id: uid('m'),
      fullName: fullName.trim(),
      nickname: iNick >= 0 ? row[iNick] || '' : '',
      classUnit: iClass >= 0 ? row[iClass] || '' : '',
      dob: iDob >= 0 ? normalizeDateInput(row[iDob] || '') : '',
      studentId: iMssv >= 0 ? row[iMssv] || '' : '',
      phone: iPhone >= 0 ? row[iPhone] || '' : '',
      email: iEmail >= 0 ? row[iEmail] || '' : '',
      socialLink: iSocial >= 0 && /^https?:\/\//i.test(row[iSocial] || '') ? row[iSocial] : '',
      role,
      track,
      skills: iSkills >= 0 ? (row[iSkills] || '').split(/[,;/]/).map((s) => s.trim()).filter(Boolean) : [],
    });
  }

  return { items, detectedColumns, rawHeaders };
}

export function mapCsvToContentPosts(
  rawText: string,
  defaultCode: string,
  existingCount: number
): CsvParseResult<ContentPost> {
  const rows = parseDelimitedText(rawText);
  if (rows.length < 2) return { items: [], detectedColumns: [], rawHeaders: [] };

  const { headerIdx, cols } = findHeaderRow(rows, [
    'bai dang',
    'tieu de',
    'noi dung',
    'on air',
    'platform',
    'kenh',
    'team',
    'id',
  ]);
  const rawHeaders = rows[headerIdx];

  const iTitle = colIndex(cols, ['bai dang du kien', 'bai dang', 'tieu de', 'noi dung', 'title']);
  const iCode = colIndex(cols, ['id', 'ma bai', 'code']);
  const iDate = colIndex(cols, ['on air (du kien)', 'ngay air', 'on air', 'date', 'ngay dang', 'ngay']);
  const iTeam = colIndex(cols, ['team dat hang', 'team', 'ban dat', 'ban']);
  const iDir = colIndex(cols, ['huong trien khai', 'dinh huong', 'mo ta', 'direction']);
  const iPlat = colIndex(cols, ['platform', 'kenh dang', 'kenh', 'nen tang']);
  const iTtPic = colIndex(cols, ['tt pic', 'pic caption', 'pic tt', 'truyen thong', 'pic']);
  const iKtPic = colIndex(cols, ['kt pic', 'pic an pham', 'pic kt', 'ky thuat', 'design']);
  const iImportant = colIndex(cols, ['quan trong', 'important']);
  const iSubmitted = colIndex(cols, ['trinh bi thu', 'trinh duyet', 'submitted']);
  const iApproved = colIndex(cols, ['duyet dang', 'approved']);
  const iCanceled = colIndex(cols, ['cancel', 'huy']);
  const iNote = colIndex(cols, ['note', 'ghi chu']);

  const detectedColumns: string[] = [];
  if (iTitle >= 0) detectedColumns.push('Tiêu đề bài');
  if (iDate >= 0) detectedColumns.push('Ngày On-Air');
  if (iCode >= 0) detectedColumns.push('Mã bài');
  if (iTeam >= 0) detectedColumns.push('Team đặt');
  if (iPlat >= 0) detectedColumns.push('Kênh đăng');
  if (iTtPic >= 0) detectedColumns.push('PIC TT');
  if (iKtPic >= 0) detectedColumns.push('PIC KT');

  const items: ContentPost[] = [];
  let seq = existingCount + 1;
  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    const title = iTitle >= 0 ? row[iTitle] || '' : '';
    if (!title.trim()) continue;

    const airDate = (iDate >= 0 ? normalizeDateInput(row[iDate] || '') : '') || toLocalDateString();
    const code = (iCode >= 0 && row[iCode]?.trim()) ? row[iCode].trim().toUpperCase() : `${defaultCode}-${String(seq).padStart(2, '0')}`;
    seq++;

    // Handle the case where "ON AIR" column is boolean True/False instead of a date
    const rawOnAirBool = iDate >= 0 && /^(true|false|yes|no|co|khong)$/i.test(row[iDate] || '');
    const isOnAir = rawOnAirBool ? parseBool(row[iDate] || '') : false;

    const statusFallback: ContentTrackStatus = isOnAir ? 'Done' : 'Chưa bắt đầu';

    items.push({
      id: uid('cp'),
      code,
      onAirDate: airDate,
      title: title.trim(),
      orderTeam: iTeam >= 0 && row[iTeam]?.trim() ? row[iTeam].trim() : 'TTKT',
      direction: iDir >= 0 ? row[iDir] || '' : '',
      platform: iPlat >= 0 && row[iPlat]?.trim() ? row[iPlat].trim() : 'Fanpage',
      ttPic: iTtPic >= 0 ? row[iTtPic] || '' : '',
      ttCaptionLink: '',
      ttDeadline: subtractDays(airDate, 7),
      ttStatus: statusFallback,
      ktPic: iKtPic >= 0 ? row[iKtPic] || '' : '',
      ktAssetLink: '',
      ktDeadline: subtractDays(airDate, 5),
      ktStatus: statusFallback,
      isImportant: iImportant >= 0 ? parseBool(row[iImportant] || '') : false,
      submittedToLead: iSubmitted >= 0 ? parseBool(row[iSubmitted] || '') : false,
      approvedToPost: iApproved >= 0 ? parseBool(row[iApproved] || '') : false,
      isOnAir,
      isCanceled: iCanceled >= 0 ? parseBool(row[iCanceled] || '') : false,
      note: iNote >= 0 ? row[iNote] || '' : '',
    });
  }

  return { items, detectedColumns, rawHeaders };
}

export function mapCsvToTasks(rawText: string, defaultSection: string): CsvParseResult<TaskItem> {
  const rows = parseDelimitedText(rawText);
  if (rows.length < 2) return { items: [], detectedColumns: [], rawHeaders: [] };

  const { headerIdx, cols } = findHeaderRow(rows, [
    'task name',
    'ten task',
    'section',
    'phan ban',
    'priority',
    'p.i.c',
    'deadline',
    'status',
  ]);
  const rawHeaders = rows[headerIdx];

  const iName = colIndex(cols, ['task name', 'ten task', 'cong viec', 'dau viec', 'task', 'name']);
  const iSection = colIndex(cols, ['section', 'phan ban', 'ban', 'mang']);
  const iPriority = colIndex(cols, ['priority', 'uu tien', 'muc do']);
  const iPic = colIndex(cols, ['p.i.c', 'pic', 'nguoi phu trach', 'phu trach', 'assignee']);
  const iDesc = colIndex(cols, ['description', 'mo ta', 'chi tiet']);
  const iRef = colIndex(cols, ['ref', 'tham khao']);
  const iStart = colIndex(cols, ['date start', 'ngay bat dau', 'start']);
  const iDeadline = colIndex(cols, ['deadline final', 'deadline', 'han chot', 'han']);
  const iStatus = colIndex(cols, ['status', 'trang thai']);
  const iOutput = colIndex(cols, ['output', 'san pham', 'link nop']);
  const iNote = colIndex(cols, ['note', 'ghi chu']);

  const detectedColumns: string[] = [];
  if (iName >= 0) detectedColumns.push('Tên Task');
  if (iSection >= 0) detectedColumns.push('Phân ban');
  if (iPriority >= 0) detectedColumns.push('Ưu tiên');
  if (iPic >= 0) detectedColumns.push('P.I.C');
  if (iDeadline >= 0) detectedColumns.push('Deadline');
  if (iStatus >= 0) detectedColumns.push('Status');

  const items: TaskItem[] = [];
  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    const name = iName >= 0 ? row[iName] || '' : '';
    if (!name.trim()) continue;

    const rawPrio = iPriority >= 0 ? normHeader(row[iPriority] || '') : '';
    const priority: TaskPriority = rawPrio.includes('high') || rawPrio.includes('cao')
      ? 'High'
      : rawPrio.includes('low') || rawPrio.includes('thap')
      ? 'Low'
      : 'Medium';

    const rawSt = iStatus >= 0 ? normHeader(row[iStatus] || '') : '';
    const status: TaskStatus = rawSt.includes('done') || rawSt.includes('xong') || rawSt.includes('hoan thanh')
      ? 'Done'
      : rawSt.includes('da sua')
      ? 'Đã sửa theo feedback'
      : rawSt.includes('cho duyet') || rawSt.includes('review')
      ? 'Chờ duyệt'
      : rawSt.includes('dang lam') || rawSt.includes('progress')
      ? 'Đang làm'
      : 'Nhận task';

    items.push({
      id: uid('t'),
      section: iSection >= 0 && row[iSection]?.trim() ? row[iSection].trim() : defaultSection,
      priority,
      name: name.trim(),
      pic: iPic >= 0 ? row[iPic] || '' : '',
      description: iDesc >= 0 ? row[iDesc] || '' : '',
      refLink: iRef >= 0 ? row[iRef] || '' : '',
      dateStart: (iStart >= 0 ? normalizeDateInput(row[iStart] || '') : '') || toLocalDateString(),
      deadlineFinal: iDeadline >= 0 ? normalizeDateInput(row[iDeadline] || '') : '',
      feedbackStatus: status === 'Done' ? 'Đã duyệt' : 'Chưa feedback',
      feedbackNote: '',
      status,
      outputLink: iOutput >= 0 ? row[iOutput] || '' : '',
      note: iNote >= 0 ? row[iNote] || '' : '',
    });
  }

  return { items, detectedColumns, rawHeaders };
}

export function exportMembersCsv(members: Member[], code: string): void {
  downloadCsv(
    `ttkt-${code.toLowerCase()}-members.csv`,
    ['Họ và tên', 'Nickname', 'Lớp / Đơn vị', 'Ngày sinh', 'MSSV', 'SĐT', 'Email', 'Vai trò', 'Mảng', 'Kỹ năng'],
    members.map((m) => [
      m.fullName,
      m.nickname,
      m.classUnit,
      m.dob,
      m.studentId,
      m.phone,
      m.email,
      m.role,
      m.track,
      m.skills.join(', '),
    ])
  );
}

export function exportTasksCsv(tasks: TaskItem[], code: string): void {
  downloadCsv(
    `ttkt-${code.toLowerCase()}-tasks.csv`,
    ['Phân ban', 'Priority', 'Tên Task', 'P.I.C', 'Mô tả', 'Ngày bắt đầu', 'Deadline Final', 'Feedback', 'Status', 'Link Output', 'Ghi chú'],
    tasks.map((t) => [
      t.section,
      t.priority,
      t.name,
      t.pic,
      t.description,
      t.dateStart,
      t.deadlineFinal,
      t.feedbackStatus,
      t.status,
      t.outputLink,
      t.note,
    ])
  );
}

export function exportContentCsv(posts: ContentPost[], code: string): void {
  downloadCsv(
    `ttkt-${code.toLowerCase()}-content.csv`,
    ['Mã bài', 'On-Air', 'Tiêu đề', 'Team đặt', 'Kênh', 'PIC TT', 'Hạn TT (-7d)', 'Status TT', 'PIC KT', 'Hạn KT (-5d)', 'Status KT', 'Quan trọng', 'Trình duyệt', 'Duyệt đăng', 'Đã On-Air', 'Ghi chú'],
    posts.map((p) => [
      p.code,
      p.onAirDate,
      p.title,
      p.orderTeam,
      p.platform,
      p.ttPic,
      p.ttDeadline,
      p.ttStatus,
      p.ktPic,
      p.ktDeadline,
      p.ktStatus,
      p.isImportant ? 'TRUE' : 'FALSE',
      p.submittedToLead ? 'TRUE' : 'FALSE',
      p.approvedToPost ? 'TRUE' : 'FALSE',
      p.isOnAir ? 'TRUE' : 'FALSE',
      p.note,
    ])
  );
}

export function downloadSampleCsv(kind: 'members' | 'tasks' | 'content'): void {
  if (kind === 'members') {
    downloadCsv(
      'mau-danh-sach-thanh-vien.csv',
      ['Họ và tên', 'Nickname', 'Lớp', 'Ngày sinh', 'MSSV', 'SĐT', 'Email', 'Vai trò', 'Mảng', 'Kỹ năng'],
      [
        ['Nguyễn Minh Anh', 'Minh Anh', 'K65-CLC', '15/08/2007', '26111001', '0900 111 222', 'minhanh@example.com', 'Member', 'Truyền thông', 'Copywriting, Seeding'],
        ['Lê Hoàng Bảo', 'Bảo', 'K64-QTKD', '20/11/2006', '25111002', '0900 333 444', 'bao@example.com', 'Vice-Leader', 'Kỹ thuật', 'LED, Quay phim'],
      ]
    );
  } else if (kind === 'tasks') {
    downloadCsv(
      'mau-task-tracking.csv',
      ['Section', 'Priority', 'Task Name', 'P.I.C', 'Description', 'Date Start', 'Deadline Final', 'Status', 'Note'],
      [
        ['Thiết kế', 'High', 'Poster công bố sự kiện', 'Nguyễn Thảo Vy', 'Xuất bản 1:1 và 4:5', '19/12/2026', '24/12/2026', 'Đang làm', 'Theo đúng palette'],
        ['Truyền thông', 'Medium', 'Lên lịch bài tuần cuối', 'Võ Khánh Linh', 'Đủ caption & hashtag', '20/12/2026', '26/12/2026', 'Nhận task', ''],
      ]
    );
  } else {
    downloadCsv(
      'mau-content-calendar.csv',
      ['ID', 'ON AIR', 'BÀI ĐĂNG DỰ KIẾN', 'TEAM', 'PLATFORM', 'PIC TT', 'PIC KT', 'QUAN TRỌNG', 'HƯỚNG TRIỂN KHAI'],
      [
        ['EV26-11', '28/12/2026', 'Teaser hé lộ khách mời đặc biệt', 'TTKT', 'Fanpage', 'Võ Khánh Linh', 'Nguyễn Thảo Vy', 'TRUE', 'Ảnh silhouette tạo tò mò'],
        ['EV26-12', '30/12/2026', 'Hướng dẫn đường đi & check-in', 'Lễ Khai mạc', 'TikTok', 'Bùi Phương Mai', 'Phạm Hoàng Nam', 'FALSE', 'Clip POV ngắn 30s'],
      ]
    );
  }
}
