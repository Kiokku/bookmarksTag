import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import type { Bookmark, BookmarkNode, Request, Response, Snapshot } from '../../lib/model';
import { BookmarkTree } from './BookmarkTree';
import { AssignDialog, ChooseBookmarkDialog, ManageDialog, NativeDialog, TagLabel } from './dialogs';

type Dialog = { type: 'manage' | 'native' | 'chooseBookmark' } | { type: 'assign'; bookmark: Bookmark };

const PAGE_SIZE = 60;

function findCurrentBookmarks(data: Snapshot, url: string) {
  const byId = new Map(data.bookmarks.filter((bookmark) => bookmark.url === url).map((bookmark) => [bookmark.id, bookmark]));
  const matches: { bookmark: Bookmark; folder: string }[] = [];

  function visit(nodes: BookmarkNode[], folder: string) {
    for (const node of nodes) {
      if (node.type === 'folder') {
        const title = node.title || '未命名文件夹';
        visit(node.children, folder ? `${folder} / ${title}` : title);
      } else {
        const bookmark = byId.get(node.id);
        if (bookmark) matches.push({ bookmark, folder });
      }
    }
  }

  if (byId.size) visit(data.tree, '');
  return matches;
}

export function App() {
  const [data, setData] = useState<Snapshot>();
  const [currentTab, setCurrentTab] = useState<{ url: string; title: string }>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [openFolders, setOpenFolders] = useState(() => new Set<string>());
  const [closedMatches, setClosedMatches] = useState(() => new Set<string>());
  const [dialog, setDialog] = useState<Dialog>();

  const run = useCallback(async (request: Request) => {
    setBusy(true);
    setError('');
    try {
      const response: Response = await chrome.runtime.sendMessage(request);
      if ('error' in response) throw new Error(response.error);
      setData(response.data);
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : '暂时无法访问 Chrome 书签。');
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void run({ type: 'snapshot' });
    void chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      if (tab?.url && /^(https?:|file:)/.test(tab.url)) {
        setCurrentTab({ url: tab.url, title: tab.title || tab.url });
      }
    }).catch(() => {});
  }, [run]);

  const tags = data?.tags;
  const tagMap = useMemo(() => new Map(tags?.map((tag) => [tag.id, tag])), [tags]);
  const currentMatches = useMemo(() => {
    return data && currentTab ? findCurrentBookmarks(data, currentTab.url) : [];
  }, [data, currentTab]);
  const currentMatch = currentMatches.length === 1 ? currentMatches[0] : undefined;
  const activeFilter = tagMap.has(filter) ? filter : '';
  const search = useDeferredValue(query.trim().toLowerCase());
  const isFiltered = Boolean(activeFilter || search);
  const visible = useMemo(() => data?.bookmarks.filter((bookmark) => {
    if (activeFilter && !bookmark.tagIds.includes(activeFilter)) return false;
    if (!search) return true;
    return bookmark.title.toLowerCase().includes(search)
      || bookmark.url.toLowerCase().includes(search)
      || bookmark.tagIds.some((id) => tagMap.get(id)?.name.toLowerCase().includes(search));
  }) ?? [], [data, activeFilter, search, tagMap]);

  function resetResults() {
    setLimit(PAGE_SIZE);
    setClosedMatches(new Set());
  }

  function toggleFolder(id: string, open: boolean) {
    const setExceptions = isFiltered ? setClosedMatches : setOpenFolders;
    setExceptions((previous) => {
      const next = new Set(previous);
      if (open !== isFiltered) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function openDialog(next?: Dialog) {
    setError('');
    setDialog(next);
  }

  async function openBookmark(bookmark: Bookmark) {
    setError('');
    try {
      await chrome.tabs.create({ url: bookmark.url });
      window.close();
    } catch {
      setError('Chrome 无法从扩展打开这条书签。可以在原生书签菜单中打开它。');
    }
  }

  return (
    <main className="panel">
      <header className="panel-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          <h1>书签标签</h1>
        </div>
        <button className="button" disabled={!data} onClick={() => openDialog({ type: 'manage' })}>
          管理标签
        </button>
      </header>

      {data && currentTab && (
        <section className="current-page" aria-label="当前标签页">
          <div className="current-page-copy">
            <h2>当前标签页</h2>
            <p className="current-page-title" title={currentTab.title}>{currentTab.title}</p>
            {currentMatch?.folder && <p className="current-page-detail" title={currentMatch.folder}>{currentMatch.folder}</p>}
            {currentMatch?.bookmark.tagIds.length ? (
              <div className="row-tags">
                {currentMatch.bookmark.tagIds.map((id) => {
                  const tag = tagMap.get(id);
                  return tag ? <TagLabel key={id} tag={tag} /> : null;
                })}
              </div>
            ) : null}
            {!currentMatches.length && <p className="current-page-detail">点击 Chrome 地址栏的星标收藏后即可打标。</p>}
            {currentMatches.length > 1 && <p className="current-page-detail">已收藏在 {currentMatches.length} 条书签里</p>}
          </div>
          {currentMatch ? (
            <button className="button primary" aria-haspopup="dialog"
              onClick={() => openDialog({ type: 'assign', bookmark: currentMatch.bookmark })}>
              {currentMatch.bookmark.tagIds.length ? '编辑标签' : '打标签'}
            </button>
          ) : currentMatches.length > 1 ? (
            <button className="button primary" aria-haspopup="dialog"
              onClick={() => openDialog({ type: 'chooseBookmark' })}>选择书签</button>
          ) : null}
        </section>
      )}

      <section className="controls" aria-label="查找书签">
        <label className="search">
          <span className="search-icon" aria-hidden="true" />
          <input
            type="search"
            aria-label="搜索书签"
            placeholder="搜索标题、网址或标签"
            value={query}
            onChange={(event) => {
              setQuery(event.currentTarget.value);
              resetResults();
            }}
          />
        </label>
        {tags?.length ? (
          <div className="filters" role="group" aria-label="按标签筛选">
            <button className="filter" aria-pressed={!activeFilter} onClick={() => {
              setFilter('');
              resetResults();
            }}>全部</button>
            {tags.map((tag) => (
              <button key={tag.id} className="filter" aria-pressed={activeFilter === tag.id} onClick={() => {
                setFilter(tag.id);
                resetResults();
              }}>
                <span className="color-dot" data-color={tag.color} aria-hidden="true" />
                {tag.emoji && <span aria-hidden="true">{tag.emoji}</span>}
                {tag.name}
              </button>
            ))}
          </div>
        ) : null}
      </section>

      {error && !dialog ? <p className="feedback" role="alert">{error}</p> : null}

      {data ? (
        <>
          <div className="results-heading">
            <h2>书签</h2>
            <span role="status">{visible.length} 条</span>
          </div>
          <section className="results" aria-label="书签列表">
            {visible.length ? (
              <>
                <BookmarkTree
                  nodes={data.tree}
                  bookmarks={visible}
                  limit={isFiltered ? limit : Infinity}
                  tags={tagMap}
                  expandedByDefault={isFiltered}
                  exceptions={isFiltered ? closedMatches : openFolders}
                  onToggle={toggleFolder}
                  onOpen={(bookmark) => void openBookmark(bookmark)}
                  onEdit={(bookmark) => openDialog({ type: 'assign', bookmark })}
                />
                {isFiltered && visible.length > limit && (
                  <button className="button more" onClick={() => setLimit(limit + PAGE_SIZE)}>显示更多书签</button>
                )}
              </>
            ) : (
              <div className="empty">
                <strong>{data.bookmarks.length ? '没有匹配的书签' : '还没有书签'}</strong>
                <p>{data.bookmarks.length ? '试试其他关键词或标签。' : '在 Chrome 收藏网页后，就可以在这里为它打标签。'}</p>
              </div>
            )}
          </section>
        </>
      ) : (
        <div className="results empty">
          {busy ? <span role="status">正在读取 Chrome 书签…</span> : (
            <button className="button" onClick={() => void run({ type: 'snapshot' })}>重试</button>
          )}
        </div>
      )}

      <footer className="panel-footer">
        <button className="native-button" aria-haspopup="dialog" disabled={!data} onClick={() => openDialog({ type: 'native' })}>
          <span className="state-dot" data-enabled={data?.showNativeTags} aria-hidden="true" />
          原生书签栏标签
          {data && <span className="state-text">{data.showNativeTags ? '已开启' : '已关闭'}</span>}
        </button>
        {data?.pendingTitles ? <span className="pending" role="status">{data.pendingTitles} 条待更新</span> : null}
      </footer>

      {data && dialog?.type === 'manage' && (
        <ManageDialog {...{ tags: data.tags, bookmarks: data.bookmarks, busy, error, run }} onClose={() => openDialog()} />
      )}
      {dialog?.type === 'chooseBookmark' && (
        <ChooseBookmarkDialog matches={currentMatches} onClose={() => openDialog()}
          onChoose={(bookmark) => openDialog({ type: 'assign', bookmark })} />
      )}
      {data && dialog?.type === 'assign' && (
        <AssignDialog
          key={dialog.bookmark.id}
          bookmark={dialog.bookmark}
          tags={data.tags}
          showNativeTags={data.showNativeTags}
          busy={busy}
          error={error}
          run={run}
          onClose={() => openDialog()}
          onManage={() => openDialog({ type: 'manage' })}
        />
      )}
      {data && dialog?.type === 'native' && (
        <NativeDialog {...{ data, busy, error, run }} onClose={() => openDialog()} />
      )}
    </main>
  );
}
