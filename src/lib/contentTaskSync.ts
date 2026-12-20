import { ContentPost, ContentTrackStatus, TaskItem, TaskStatus } from '../types/dashboard';
import { toLocalDateString, uid } from './utils';

export function mapContentStatusToTaskStatus(status: ContentTrackStatus): TaskStatus {
  if (status === 'Chưa bắt đầu') return 'Nhận task';
  return status;
}

function resolveTrackSection(taskSections: string[], track: 'tt' | 'kt'): string {
  if (track === 'tt') {
    const found = taskSections.find(
      (s) => s.toLowerCase().includes('truyền thông') || s.toLowerCase().includes('content') || s.toLowerCase().includes('caption')
    );
    return found || taskSections[0] || 'Truyền thông';
  }
  const found = taskSections.find(
    (s) => s.toLowerCase().includes('kỹ thuật') || s.toLowerCase().includes('design') || s.toLowerCase().includes('video')
  );
  return found || taskSections[0] || 'Kỹ thuật';
}

export function syncContentPostToTasks(
  post: ContentPost,
  existingTasks: TaskItem[],
  taskSections: string[],
  defaultReviewer?: string
): TaskItem[] {
  if (post.isCanceled) {
    return existingTasks.filter((t) => t.sourceContentId !== post.id);
  }

  const baseDesc = post.direction?.trim() || `Bài đăng ${post.platform} (On-Air: ${post.onAirDate || '—'})`;
  const priority = post.isImportant ? 'High' : 'Medium';

  const upsertTrack = (list: TaskItem[], track: 'tt' | 'kt'): TaskItem[] => {
    const isTt = track === 'tt';
    const existing = list.find(
      (t) => t.sourceContentId === post.id && t.sourceContentTrack === track
    );
    const taskName = isTt
      ? `[${post.code}] Caption: ${post.title}`
      : `[${post.code}] Ấn phẩm: ${post.title}`;
    const pic = isTt ? post.ttPic : post.ktPic;
    const deadlineFinal = isTt ? post.ttDeadline : post.ktDeadline;
    const status = mapContentStatusToTaskStatus(isTt ? post.ttStatus : post.ktStatus);
    const outputLink = isTt ? post.ttCaptionLink : post.ktAssetLink;

    if (existing) {
      const updated: TaskItem = {
        ...existing,
        name: taskName,
        priority,
        pic,
        deadlineFinal,
        status,
        outputLink,
        description: baseDesc,
        reviewer: existing.reviewer || defaultReviewer || '',
      };
      return list.map((t) => (t.id === existing.id ? updated : t));
    }

    const created: TaskItem = {
      id: uid('t'),
      section: resolveTrackSection(taskSections, track),
      priority,
      name: taskName,
      pic,
      reviewer: defaultReviewer || '',
      description: baseDesc,
      refLink: '',
      dateStart: toLocalDateString(),
      deadlineFinal,
      feedbackStatus: 'Chưa feedback',
      feedbackNote: '',
      status,
      outputLink,
      note: '',
      sourceContentId: post.id,
      sourceContentTrack: track,
    };
    return [created, ...list];
  };

  let next = [...existingTasks];
  next = upsertTrack(next, 'kt');
  next = upsertTrack(next, 'tt');
  return next;
}

export function syncTaskChangeBackToContent(
  task: TaskItem,
  contentPosts: ContentPost[]
): ContentPost[] {
  if (!task.sourceContentId || !task.sourceContentTrack) return contentPosts;
  return contentPosts.map((post) => {
    if (post.id !== task.sourceContentId) return post;
    if (task.sourceContentTrack === 'tt') {
      return {
        ...post,
        ttStatus: task.status,
        ttPic: task.pic,
        ttCaptionLink: task.outputLink,
        ttDeadline: task.deadlineFinal,
      };
    }
    return {
      ...post,
      ktStatus: task.status,
      ktPic: task.pic,
      ktAssetLink: task.outputLink,
      ktDeadline: task.deadlineFinal,
    };
  });
}
