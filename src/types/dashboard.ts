export type ModuleKey =
  | 'overview'
  | 'members'
  | 'guidelines'
  | 'tasks'
  | 'content'
  | 'seeding'
  | 'schedule'
  | 'onsite'
  | 'finance'
  | 'resources'
  | 'settings';

export type MemberRole = 'Leader' | 'Vice-Leader' | 'Member' | 'Support';
export type MemberTrack = 'Truyền thông' | 'Kỹ thuật' | 'Cả hai';

export type TaskPriority = 'High' | 'Medium' | 'Low';
export type FeedbackStatus = 'Chưa feedback' | 'Đang feedback' | 'Cần sửa' | 'Đã duyệt';
export type TaskStatus =
  | 'Nhận task'
  | 'Đang làm'
  | 'Chờ duyệt'
  | 'Đã sửa theo feedback'
  | 'Done';

export type ContentTrackStatus =
  | 'Chưa bắt đầu'
  | 'Nhận task'
  | 'Đang làm'
  | 'Chờ duyệt'
  | 'Đã sửa theo feedback'
  | 'Done';

export type GuidelineTab = 'work_rules' | 'formatting' | 'content' | 'design' | 'video';
export type GuidelineLevel = 'mandatory' | 'recommended' | 'forbidden' | 'info';

export type OnsiteFuncGroup =
  | 'Điều phối tổng'
  | 'Kỹ thuật'
  | 'Live Update'
  | 'Media Quay/Chụp'
  | 'Khác';

export type LiveUpdateStatus = 'Chờ ảnh' | 'Đang viết' | 'Chờ duyệt' | 'Đã đăng';

export type AssetCategory =
  | 'Bộ nhận diện'
  | 'Trình duyệt'
  | 'Workspace'
  | 'Media & Video'
  | 'Kỹ thuật & LED'
  | 'Tài liệu chung';

export interface BrandColorSwatch {
  id: string;
  label: string;
  hex: string;
  usage?: string;
}

export interface AvoidedColorPair {
  id: string;
  label: string;
  c1: string;
  c2: string;
}

export interface ProgramConfig {
  id: string;
  name: string;
  code: string;
  orgName: string;
  tagline: string;
  period: string;
  budget: number;
  primaryColor: string;
  accentColor: string;
  brandPalette?: BrandColorSwatch[];
  avoidedColorPairs?: AvoidedColorPair[];
  eventDate?: string;
  hashtag?: string;
  driveFolderUrl?: string;
  externalTeams: string[];
  taskSections: string[];
  platforms: string[];
  enabledModules: Record<ModuleKey, boolean>;
  notificationSettings?: NotificationSettings;
  createdAt: string;
  updatedAt: string;
}

export interface Member {
  id: string;
  fullName: string;
  nickname: string;
  classUnit: string;
  dob: string;
  studentId: string;
  phone: string;
  email: string;
  socialLink: string;
  role: MemberRole;
  track: MemberTrack;
  skills: string[];
  backupContactName?: string;
  backupPhone?: string;
  backupEmail?: string;
  backupChannel?: string;
  backupNote?: string;
}

export interface CrossFollowItem {
  id: string;
  externalTeam: string;
  picNames: string[];
  coreSupport: string;
  contactNote: string;
  groupLink: string;
}

export interface GuidelineItem {
  id: string;
  tab: GuidelineTab;
  category: string;
  title: string;
  content: string;
  level: GuidelineLevel;
  linkUrl?: string;
  linkLabel?: string;
}

export interface TaskItem {
  id: string;
  section: string;
  priority: TaskPriority;
  name: string;
  pic: string;
  reviewer?: string;
  description: string;
  refLink: string;
  dateStart: string;
  deadlineFinal: string;
  feedbackStatus: FeedbackStatus;
  feedbackNote: string;
  status: TaskStatus;
  outputLink: string;
  note: string;
  sourceContentId?: string;
  sourceContentTrack?: 'tt' | 'kt';
}

export interface ContentPost {
  id: string;
  code: string;
  onAirDate: string;
  title: string;
  orderTeam: string;
  direction: string;
  platform: string;
  ttPic: string;
  ttCaptionLink: string;
  ttDeadline: string;
  ttStatus: ContentTrackStatus;
  ktPic: string;
  ktAssetLink: string;
  ktDeadline: string;
  ktStatus: ContentTrackStatus;
  isImportant: boolean;
  submittedToLead: boolean;
  approvedToPost: boolean;
  isOnAir: boolean;
  isCanceled: boolean;
  note: string;
}

export interface SeedingTeamRow {
  id: string;
  teamName: string;
  memberCount: number;
  fanpageActual: number;
  tiktokActual: number;
}

export interface SeedingPhase {
  id: string;
  name: string;
  dateRange: string;
  phaseLabel: string;
  fanpagePerMember: number;
  tiktokPerMember: number;
  teams: SeedingTeamRow[];
}

export interface SeedingPostMetric {
  id: string;
  postTitle: string;
  airDate: string;
  postType: 'Bình thường' | 'Quan trọng';
  likes: number;
  comments: number;
  shares: number;
  targetLikes: number;
  targetComments: number;
  targetShares: number;
  link: string;
  note: string;
}

/** memberId -> array of slot keys like "T2-08", "T3-14" */
export type BusySchedule = Record<string, string[]>;

export interface OnsiteAllocation {
  id: string;
  funcGroup: OnsiteFuncGroup;
  position: string;
  memberName: string;
  keyDuty: string;
  location: string;
  reportsTo: string;
  equipment: string;
  note: string;
}

export interface RunOfShowItem {
  id: string;
  eventPhase: string;
  stage: string;
  timeRange: string;
  team: string;
  taskTitle: string;
  detail: string;
  location: string;
  pic: string;
  coordinator: string;
  docLink: string;
  done: boolean;
}

export interface LiveUpdatePost {
  id: string;
  timeSlot: string;
  title: string;
  pic: string;
  platform: string;
  captionLink: string;
  status: LiveUpdateStatus;
  note: string;
}

export interface ExpenseItem {
  id: string;
  item: string;
  purpose: string;
  quantity: number;
  unitPrice: number;
  payerName: string;
  payerBank: string;
  payerAccount: string;
  status: 'Chưa giải ngân' | 'Đã giải ngân';
  proofLink: string;
  date: string;
}

export interface MeetingActionItem {
  id: string;
  text: string;
  assignee: string;
  done: boolean;
  convertedToTask?: boolean;
}

export interface MeetingMinute {
  id: string;
  date: string;
  title: string;
  attendees: string;
  summary: string;
  docLink: string;
  actionItems: MeetingActionItem[];
}

export interface AssetLink {
  id: string;
  category: AssetCategory;
  title: string;
  description: string;
  url: string;
  accessNote: string;
}

export type WeeklyMeetingDay = 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7' | 'CN';

export interface WeeklyMeeting {
  id: string;
  title: string;
  day: WeeklyMeetingDay;
  startTime: string;
  endTime: string;
  location: string;
  meetingLink: string;
  agenda: string;
  participants: 'ALL' | 'CORE' | 'CUSTOM';
  customMemberIds?: string[];
  remindBeforeHours: number;
  active: boolean;
  updatedAt: string;
  updatedBy?: string;
}

export type NotificationEventType =
  | 'task_assigned'
  | 'task_due_soon'
  | 'task_overdue'
  | 'task_submitted'
  | 'task_feedback'
  | 'content_approval'
  | 'meeting_updated'
  | 'meeting_reminder'
  | 'member_registration';

export type NotificationEmailStatus = 'sent' | 'queued_local' | 'failed' | 'skipped';

export interface NotificationItem {
  id: string;
  type: NotificationEventType;
  title: string;
  message: string;
  recipientName: string;
  recipientEmail: string;
  ccEmails: string[];
  actorName: string;
  relatedId?: string;
  targetTab: ModuleKey;
  createdAt: string;
  read: boolean;
  readBy?: string[];
  dismissedBy?: string[];
  emailStatus: NotificationEmailStatus;
  emailNote?: string;
  emailSubject: string;
  emailBody: string;
  dedupeKey?: string;
}

export interface NotificationSettings {
  autoEmailEnabled: boolean;
  emailProvider: 'vercel_resend' | 'webhook' | 'mailto_only';
  webhookUrl: string;
  senderName: string;
  remindDaysBefore: number;
  ccBackupOnOverdue: boolean;
  notifyOnAssign: boolean;
  notifyOnSubmit: boolean;
  notifyOnFeedback: boolean;
  notifyOnDeadline: boolean;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  autoEmailEnabled: true,
  emailProvider: 'vercel_resend',
  webhookUrl: '',
  senderName: 'TTKT Hub Bot',
  remindDaysBefore: 2,
  ccBackupOnOverdue: true,
  notifyOnAssign: true,
  notifyOnSubmit: true,
  notifyOnFeedback: true,
  notifyOnDeadline: true,
};

export interface ProgramData {
  config: ProgramConfig;
  members: Member[];
  crossFollow: CrossFollowItem[];
  guidelines: GuidelineItem[];
  tasks: TaskItem[];
  contentPosts: ContentPost[];
  seedingPhases: SeedingPhase[];
  seedingPosts: SeedingPostMetric[];
  busySchedule: BusySchedule;
  onsiteAllocations: OnsiteAllocation[];
  runOfShow: RunOfShowItem[];
  liveUpdates: LiveUpdatePost[];
  expenses: ExpenseItem[];
  meetingMinutes: MeetingMinute[];
  assets: AssetLink[];
  notifications?: NotificationItem[];
  weeklyMeetings?: WeeklyMeeting[];
}

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface OnboardingProfileData {
  nickname?: string;
  phone?: string;
  classUnit?: string;
  studentId?: string;
  track?: MemberTrack;
  skills?: string[];
  socialLink?: string;
  backupContactName?: string;
  backupChannel?: string;
  backupPhone?: string;
  backupEmail?: string;
  note?: string;
  submittedAt?: string;
  signupNotifiedAt?: string;
  joinNotifiedProgramId?: string;
  joinNotifiedSubmittedAt?: string;
}

export interface CloudMemberProfile {
  id: string;
  email: string;
  full_name: string | null;
  role: AuthUser['role'];
  is_owner?: boolean;
  approval_status: ApprovalStatus;
  requested_program_id: string | null;
  onboarding_data?: OnboardingProfileData | null;
  rejection_reason?: string | null;
  updated_at: string;
}

export interface JoinableProgramSummary {
  id: string;
  name: string;
  code: string;
  org_name: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'Leader' | 'Vice-Leader' | 'Member' | 'Viewer';
  mode: 'local' | 'supabase';
  isOwner?: boolean;
  approvalStatus?: ApprovalStatus;
  requestedProgramId?: string | null;
  onboardingData?: OnboardingProfileData | null;
  rejectionReason?: string | null;
}

export type SyncStatus = 'local' | 'synced' | 'syncing' | 'error';

export const DEFAULT_ENABLED_MODULES: Record<ModuleKey, boolean> = {
  overview: true,
  members: true,
  guidelines: true,
  tasks: true,
  content: true,
  seeding: true,
  schedule: true,
  onsite: true,
  finance: true,
  resources: true,
  settings: true,
};
