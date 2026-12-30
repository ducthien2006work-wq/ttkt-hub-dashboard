import { AuthUser } from '../types/dashboard';

export type UserRole = AuthUser['role'];

export interface RolePermissions {
  isLeader: boolean;
  isCore: boolean;
  canContribute: boolean;
  canApproveContent: boolean;
  canGiveFeedback: boolean;
  canApproveExpense: boolean;
  canEditGuidelines: boolean;
  canManageMembers: boolean;
  canAssignRoles: boolean;
  canManagePrograms: boolean;
  canDeleteRecords: boolean;
  canDeleteProgram: boolean;
  canManageCloudAndRoles: boolean;
}

export function getPermissions(role: UserRole = 'Viewer'): RolePermissions {
  const isLeader = role === 'Leader';
  const isCore = role === 'Leader' || role === 'Vice-Leader';
  const canContribute = role !== 'Viewer';

  return {
    isLeader,
    isCore,
    canContribute,
    canApproveContent: isCore,
    canGiveFeedback: isCore,
    canApproveExpense: isCore,
    canEditGuidelines: isCore,
    canManageMembers: isCore,
    canAssignRoles: isLeader,
    canManagePrograms: isCore,
    canDeleteRecords: isCore,
    canDeleteProgram: isLeader,
    canManageCloudAndRoles: isLeader,
  };
}

export const ROLE_META: Record<
  UserRole,
  { label: string; shortDesc: string; badgeTone: 'brand' | 'violet' | 'sky' | 'slate' }
> = {
  Leader: {
    label: 'Leader',
    shortDesc: 'Toàn quyền quản trị, xóa chương trình, phân quyền & Cloud',
    badgeTone: 'brand',
  },
  'Vice-Leader': {
    label: 'Vice-Leader',
    shortDesc: 'Duyệt bài, feedback, giải ngân, quản lý nhân sự & quy chế',
    badgeTone: 'violet',
  },
  Member: {
    label: 'Member',
    shortDesc: 'Cập nhật task, content, lịch bận, seeding, thực chi & biên bản',
    badgeTone: 'sky',
  },
  Viewer: {
    label: 'Viewer',
    shortDesc: 'Chỉ xem & xuất CSV báo cáo (không chỉnh sửa dữ liệu)',
    badgeTone: 'slate',
  },
};

export interface PermissionMatrixRow {
  capability: string;
  leader: boolean;
  viceLeader: boolean;
  member: boolean;
  viewer: boolean;
}

export const PERMISSION_MATRIX: PermissionMatrixRow[] = [
  { capability: 'Xem toàn bộ dashboard & xuất CSV / JSON', leader: true, viceLeader: true, member: true, viewer: true },
  { capability: 'Tự chỉnh sửa hồ sơ cá nhân & liên lạc dự phòng', leader: true, viceLeader: true, member: true, viewer: false },
  { capability: 'Cập nhật tiến độ task, nộp link & trạng thái TT/KT', leader: true, viceLeader: true, member: true, viewer: false },
  { capability: 'Tick lịch bận, nhập Seeding & check Run-of-Show', leader: true, viceLeader: true, member: true, viewer: false },
  { capability: 'Thêm khoản thực chi & ghi biên bản họp', leader: true, viceLeader: true, member: true, viewer: false },
  { capability: 'Feedback task & duyệt bài (Trình / Duyệt đăng / On-Air)', leader: true, viceLeader: true, member: false, viewer: false },
  { capability: 'Đánh dấu Đã giải ngân thực chi', leader: true, viceLeader: true, member: false, viewer: false },
  { capability: 'Quản lý nhân sự, quy chế & xóa bản ghi', leader: true, viceLeader: true, member: false, viewer: false },
  { capability: 'Phân quyền vai trò thành viên (Leader / Vice / Member / Viewer)', leader: true, viceLeader: false, member: false, viewer: false },
  { capability: 'Tạo chương trình mới, tùy biến màu & bật/tắt module', leader: true, viceLeader: true, member: false, viewer: false },
  { capability: 'Xóa chương trình, cấu hình Supabase & phân quyền thành viên (Riêng Owner tại /admin)', leader: true, viceLeader: false, member: false, viewer: false },
];
