import { defineBackground } from 'wxt/utils/define-background';
import { TAG_COLORS, type Bookmark, type BookmarkNode, type Request, type Response, type Snapshot, type Tag } from '../lib/model';
import { formatNativeTag, isSingleEmoji, originalTitle, reconcileTitle, type TitleRecord } from '../lib/titles';

type NativeBookmark = Omit<Bookmark, 'tagIds'> & { managed: boolean };

interface Link {
  tagIds: string[];
  title?: TitleRecord;
}

interface State {
  tags: Tag[];
  links: Record<string, Link>;
  showNativeTags: boolean;
}

const STORAGE_KEY = 'bookmarkTagger.v1';

async function readState(): Promise<State> {
  const saved = await chrome.storage.local.get<Partial<Record<typeof STORAGE_KEY, State>>>(STORAGE_KEY);
  return saved[STORAGE_KEY] ?? { tags: [], links: {}, showNativeTags: false };
}

async function readBookmarkTree() {
  const bookmarks: NativeBookmark[] = [];

  function visit(nodes: chrome.bookmarks.BookmarkTreeNode[]): BookmarkNode[] {
    return nodes.map((node) => {
      if (node.url !== undefined) {
        bookmarks.push({
          id: node.id,
          title: node.title,
          url: node.url,
          managed: node.unmodifiable === 'managed',
        });
        return { type: 'bookmark', id: node.id };
      }
      return { type: 'folder', id: node.id, title: node.title, children: visit(node.children ?? []) };
    });
  }

  const roots = await chrome.bookmarks.getTree();
  const tree = visit(roots.flatMap((root) => root.children ?? []));
  return { bookmarks, tree };
}

function applyRequest(state: State, request: Request, bookmarks: Map<string, NativeBookmark>) {
  switch (request.type) {
    case 'snapshot':
      return;
    case 'showNativeTags':
      state.showNativeTags = request.enabled;
      return;
    case 'saveTag': {
      const { id, color } = request.tag;
      const name = request.tag.name.trim();
      const emoji = request.tag.emoji.trim();
      const tag = state.tags.find((tag) => tag.id === id);
      if (id && !tag) throw new Error('这个标签已被删除。');
      const suffixEmoji = (request.tag.suffixEmoji ?? tag?.suffixEmoji ?? '').trim();
      if (!name || name.length > 24) throw new Error('标签名称需要 1–24 个字符。');
      if (!TAG_COLORS.some((option) => option.value === color)) throw new Error('请选择标签颜色。');
      if (emoji && emoji !== tag?.emoji && !isSingleEmoji(emoji)) throw new Error('前置位置请选择一个 Emoji。');
      if (suffixEmoji && !isSingleEmoji(suffixEmoji)) throw new Error('后置位置请选择一个 Emoji。');
      if (state.tags.some((tag) => tag.id !== id && tag.name.toLowerCase() === name.toLowerCase())) {
        throw new Error('已有同名标签。');
      }
      if (tag) Object.assign(tag, { name, emoji, suffixEmoji, color });
      else state.tags.push({ id: crypto.randomUUID(), name, emoji, suffixEmoji, color });
      return;
    }
    case 'deleteTag':
      state.tags = state.tags.filter((tag) => tag.id !== request.id);
      for (const link of Object.values(state.links)) {
        link.tagIds = link.tagIds.filter((id) => id !== request.id);
      }
      return;
    case 'assignTags': {
      if (!bookmarks.has(request.bookmarkId)) throw new Error('这条书签已从 Chrome 移除。');
      const tags = new Set(state.tags.map((tag) => tag.id));
      const tagIds = [...new Set(request.tagIds)];
      if (tagIds.some((id) => !tags.has(id))) throw new Error('部分标签已删除，请重新选择。');
      const link = (state.links[request.bookmarkId] ??= { tagIds: [] });
      link.tagIds = tagIds;
      if (request.enableNativeTags && tagIds.length) state.showNativeTags = true;
    }
  }
}

async function update(request: Request, state?: State): Promise<Snapshot> {
  const [data, { bookmarks, tree }] = await Promise.all([state ?? readState(), readBookmarkTree()]);
  const byBookmarkId = new Map(bookmarks.map((bookmark) => [bookmark.id, bookmark]));
  let lastSaved = JSON.stringify(data);

  async function persist() {
    const serialized = JSON.stringify(data);
    if (serialized === lastSaved) return;
    await chrome.storage.local.set({ [STORAGE_KEY]: data });
    lastSaved = serialized;
  }

  function finish(id: string, title?: TitleRecord) {
    const link = data.links[id]!;
    if (title) link.title = title;
    else delete link.title;
    if (!link.title && !link.tagIds.length) delete data.links[id];
  }

  applyRequest(data, request, byBookmarkId);

  const tagPrefixes = new Map(data.tags.map((tag) => [tag.id, formatNativeTag(tag)]));
  const writes: { bookmark: NativeBookmark; title: string; complete?: TitleRecord }[] = [];

  for (const [id, link] of Object.entries(data.links)) {
    const bookmark = byBookmarkId.get(id);
    if (!bookmark) {
      delete data.links[id];
      continue;
    }
    if (bookmark.managed) {
      finish(id, link.title);
      continue;
    }
    const prefixes = data.showNativeTags ? link.tagIds.flatMap((id) => tagPrefixes.get(id) ?? []) : [];
    const plan = reconcileTitle(bookmark.title, link.title, prefixes);
    if (plan.intent) {
      link.title = plan.intent;
      writes.push({ bookmark, title: plan.title, complete: plan.complete });
    } else {
      finish(id, plan.complete);
    }
  }

  await persist();
  for (const { bookmark, title, complete } of writes) {
    try {
      const [current] = await chrome.bookmarks.get(bookmark.id);
      // Let the next reconciliation incorporate a newer edit from Chrome.
      if (current?.title !== bookmark.title) continue;
      await chrome.bookmarks.update(bookmark.id, { title });
      bookmark.title = title;
      finish(bookmark.id, complete);
    } catch {
      // The stored intent lets the next reconciliation retry or pick up a native edit.
    }
  }
  await persist();

  return {
    tags: data.tags,
    tree,
    showNativeTags: data.showNativeTags,
    pendingTitles: Object.values(data.links).filter((link) => link.title?.pending !== undefined).length,
    bookmarks: bookmarks.map(({ id, title, url }) => {
      const link = data.links[id];
      return { id, title: originalTitle(title, link?.title), url, tagIds: link?.tagIds ?? [] };
    }),
  };
}

export default defineBackground(() => {
  let queue: Promise<unknown> = Promise.resolve();

  function enqueue<T>(run: () => Promise<T>) {
    const job = queue.then(run);
    queue = job.catch(() => {});
    return job;
  }

  function refresh() {
    void enqueue(() => update({ type: 'snapshot' })).catch(console.error);
  }

  chrome.runtime.onMessage.addListener((message: Request, sender, sendResponse: (reply: Response) => void) => {
    if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL(''))) return;
    void enqueue(() => update(message)).then(
      (data) => sendResponse({ data }),
      (error) => {
        sendResponse({ error: error instanceof Error ? error.message : '无法读取 Chrome 书签。' });
      },
    );
    return true;
  });

  chrome.bookmarks.onChanged.addListener((id, change) => {
    if (change.title === undefined) return;
    void enqueue(async () => {
      const state = await readState();
      const link = state.links[id];
      if (link && (state.showNativeTags || link.title) && change.title !== link.title?.applied) {
        await update({ type: 'snapshot' }, state);
      }
    }).catch(console.error);
  });

  chrome.bookmarks.onRemoved.addListener(refresh);
  chrome.runtime.onStartup.addListener(refresh);
  chrome.runtime.onInstalled.addListener(refresh);
});
