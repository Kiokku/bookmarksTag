import { useMemo } from 'react';
import type { Bookmark, BookmarkNode, Tag } from '../../lib/model';
import { TagLabel } from './dialogs';

type TreeItem =
  | { type: 'bookmark'; bookmark: Bookmark }
  | { type: 'folder'; id: string; title: string; count: number; children: TreeItem[] };

interface TreeControls {
  tags: Map<string, Tag>;
  expandedByDefault: boolean;
  exceptions: Set<string>;
  onToggle: (id: string, open: boolean) => void;
  onOpen: (bookmark: Bookmark) => void;
  onEdit: (bookmark: Bookmark) => void;
}

function buildTree(nodes: BookmarkNode[], bookmarks: Bookmark[], limit: number): TreeItem[] {
  const matches = new Map(bookmarks.map((bookmark) => [bookmark.id, bookmark]));
  let remaining = limit;

  function visit(nodes: BookmarkNode[]) {
    const items: TreeItem[] = [];
    let count = 0;
    for (const node of nodes) {
      if (node.type === 'folder') {
        const branch = visit(node.children);
        count += branch.count;
        if (branch.items.length) {
          items.push({ type: 'folder', id: node.id, title: node.title, count: branch.count, children: branch.items });
        }
      } else {
        const bookmark = matches.get(node.id);
        if (!bookmark) continue;
        count += 1;
        if (remaining > 0) {
          items.push({ type: 'bookmark', bookmark });
          remaining -= 1;
        }
      }
    }
    return { items, count };
  }

  return visit(nodes).items;
}

function siteLabel(url: string) {
  try {
    return new URL(url).hostname || url;
  } catch {
    return url;
  }
}

function TreeItems({ items, depth, ...controls }: TreeControls & { items: TreeItem[]; depth: number }) {
  const paddingInlineStart = 11 + Math.min(depth, 6) * 13;

  return (
    <ul className={depth === 0 ? 'tree-list bookmark-list' : 'tree-list folder-children'}>
      {items.map((item) => {
        if (item.type === 'folder') {
          const title = item.title || '未命名文件夹';
          const open = controls.expandedByDefault !== controls.exceptions.has(item.id);
          return (
            <li key={item.id}>
              <details open={open} onToggle={(event) => {
                if (event.target === event.currentTarget && event.currentTarget.open !== open) {
                  controls.onToggle(item.id, event.currentTarget.open);
                }
              }}>
                <summary className="folder-row" style={{ paddingInlineStart }} title={title}>
                  <span className="folder-mark" aria-hidden="true" />
                  <span className="folder-title">{title}</span>
                  <span className="folder-count">{item.count} 条</span>
                </summary>
                {open && <TreeItems {...controls} items={item.children} depth={depth + 1} />}
              </details>
            </li>
          );
        }

        const { bookmark } = item;
        const title = bookmark.title || bookmark.url;
        return (
          <li className="bookmark-row" key={bookmark.id} style={{ paddingInlineStart }}>
            <div className="item-mark" aria-hidden="true" />
            <div className="bookmark-copy">
              <button className="bookmark-title" title={title} onClick={() => controls.onOpen(bookmark)}>
                {title}
              </button>
              <div className="bookmark-meta" title={bookmark.url}>{siteLabel(bookmark.url)}</div>
              {bookmark.tagIds.length ? (
                <div className="row-tags">
                  {bookmark.tagIds.map((id) => {
                    const tag = controls.tags.get(id);
                    return tag ? <TagLabel key={tag.id} tag={tag} /> : null;
                  })}
                </div>
              ) : null}
            </div>
            <button className="button row-action" aria-label={`编辑「${title}」的标签`} onClick={() => controls.onEdit(bookmark)}>
              标签
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function BookmarkTree({ nodes, bookmarks, limit, ...controls }: TreeControls & {
  nodes: BookmarkNode[];
  bookmarks: Bookmark[];
  limit: number;
}) {
  const items = useMemo(() => buildTree(nodes, bookmarks, limit), [nodes, bookmarks, limit]);
  return <TreeItems {...controls} items={items} depth={0} />;
}
