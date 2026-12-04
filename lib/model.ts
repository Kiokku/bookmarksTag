export const TAG_COLORS = [
  { value: 'olive', label: '橄榄绿' },
  { value: 'blue', label: '蓝色' },
  { value: 'ochre', label: '赭黄色' },
  { value: 'rose', label: '玫瑰红' },
  { value: 'violet', label: '紫色' },
] as const;

export type TagColor = (typeof TAG_COLORS)[number]['value'];

export interface Tag {
  id: string;
  name: string;
  emoji: string;
  suffixEmoji?: string;
  color: TagColor;
}

export interface Bookmark {
  id: string;
  title: string;
  url: string;
  tagIds: string[];
}

export type BookmarkNode =
  | { type: 'bookmark'; id: string }
  | { type: 'folder'; id: string; title: string; children: BookmarkNode[] };

export interface Snapshot {
  tags: Tag[];
  bookmarks: Bookmark[];
  tree: BookmarkNode[];
  showNativeTags: boolean;
  pendingTitles: number;
}

export type Request =
  | { type: 'snapshot' }
  | { type: 'saveTag'; tag: Omit<Tag, 'id'> & { id?: string } }
  | { type: 'deleteTag'; id: string }
  | { type: 'assignTags'; bookmarkId: string; tagIds: string[]; enableNativeTags?: boolean }
  | { type: 'showNativeTags'; enabled: boolean };

export type Response = { data: Snapshot } | { error: string };
