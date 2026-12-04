import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { TAG_COLORS, type Bookmark, type Request, type Snapshot, type Tag, type TagColor } from '../../lib/model';
import { DEFAULT_TAG_EMOJI, formatNativeTag } from '../../lib/titles';

const EMOJI_OPTIONS = [
  [DEFAULT_TAG_EMOJI, '蓝色菱形'],
  ['🖼️', '图集'],
  ['🧱', '组件'],
  ['🎛️', '界面控件'],
  ['🎞️', '动效'],
  ['🧊', '3D'],
  ['🔤', '字体排版'],
  ['🎯', '品牌定位'],
  ['⚜️', '标志'],
  ['🚀', '落地页'],
  ['📱', '移动端'],
  ['📊', '仪表盘'],
  ['💠', '图标'],
  ['🌀', '生成艺术'],
  ['🤖', '设计 AI'],
  ['📷', '摄影'],
  ['🖥️', '桌面界面'],
  ['✒️', '字体设计'],
  ['🌐', '网站'],
  ['📈', '数据趋势'],
  ['🎲', '随机生成'],
  ['🪄', 'AI 创作'],
  ['🔸', '橙色菱形'],
  ['✨', '闪光'],
  ['⭐', '星星'],
  ['⚡', '闪电'],
  ['🔥', '火焰'],
  ['📌', '图钉'],
  ['🏷️', '标签'],
  ['🎨', '调色盘'],
  ['🧩', '拼图'],
  ['📚', '书籍'],
  ['💡', '灯泡'],
  ['🟢', '绿色圆点'],
  ['🟣', '紫色圆点'],
];

function emojiChoice(value = '') {
  return { value, custom: Boolean(value) && !EMOJI_OPTIONS.some(([emoji]) => emoji === value) };
}

type EmojiChoice = ReturnType<typeof emojiChoice>;
const EMOJI_POSITIONS = ['before', 'after'] as const;
type EmojiPosition = (typeof EMOJI_POSITIONS)[number];
const EMOJI_LABELS = { before: '前置 Emoji', after: '后置 Emoji' };

function EmojiFields({ choices, onChange }: {
  choices: Record<EmojiPosition, EmojiChoice>;
  onChange: (position: EmojiPosition, choice: EmojiChoice) => void;
}) {
  const id = useId();
  const [active, setActive] = useState<EmojiPosition>();
  const palette = useRef<HTMLDivElement>(null);
  const triggers = useRef<Partial<Record<EmojiPosition, HTMLButtonElement | null>>>({});
  const focusCustom = useRef<EmojiPosition | undefined>(undefined);

  useLayoutEffect(() => {
    const options = palette.current;
    (options?.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ?? options?.querySelector('button'))?.focus();
  }, [active]);

  function closePicker() {
    if (active) triggers.current[active]?.focus();
    setActive(undefined);
  }

  function choose(choice: EmojiChoice) {
    if (!active) return;
    if (choice.custom) focusCustom.current = active;
    onChange(active, choice);
    closePicker();
  }

  return (
    <div className="emoji-fields" onKeyDown={(event) => {
      if (active && event.key === 'Escape') {
        event.preventDefault();
        closePicker();
      }
    }}>
      {EMOJI_POSITIONS.map((position) => {
        const choice = choices[position];
        const label = EMOJI_LABELS[position];
        const field = `${id}-${position}`;
        const selected = choice.value.trim() || DEFAULT_TAG_EMOJI;
        const preset = EMOJI_OPTIONS.find(([emoji]) => emoji === selected);
        const display = choice.custom ? choice.value.trim() || '自定义…' : `${selected} ${preset?.[1] ?? ''}`;
        return (
          <div className="emoji-field" key={position}>
            <span className="emoji-field-label" id={`${field}-label`}>{label}</span>
            <button type="button" className="button emoji-trigger"
              ref={(button) => { triggers.current[position] = button; }}
              aria-labelledby={`${field}-label`} aria-describedby={`${field}-value`}
              aria-expanded={active === position} aria-controls={active === position ? `${id}-picker` : undefined}
              onClick={() => setActive(active === position ? undefined : position)}>
              <span id={`${field}-value`}>{display}</span>
            </button>
            {choice.custom && (
              <>
                <label htmlFor={`${field}-custom`}>自定义{label}</label>
                <input id={`${field}-custom`} value={choice.value} placeholder="粘贴一个 Emoji" required
                  ref={(input) => {
                    if (input && focusCustom.current === position) {
                      input.focus();
                      focusCustom.current = undefined;
                    }
                  }}
                  onChange={(event) => onChange(position, { value: event.currentTarget.value, custom: true })} />
              </>
            )}
          </div>
        );
      })}
      {active && (
        <div ref={palette} id={`${id}-picker`} className="emoji-palette" role="group" aria-label={`${EMOJI_LABELS[active]}选项`}>
          <div className="emoji-options">
            {EMOJI_OPTIONS.map(([emoji, label]) => (
              <button key={emoji} type="button" className="button emoji-option" title={label} aria-label={label}
                aria-pressed={!choices[active].custom && (choices[active].value || DEFAULT_TAG_EMOJI) === emoji}
                onClick={() => choose(emojiChoice(emoji === DEFAULT_TAG_EMOJI ? '' : emoji))}>
                {emoji}
              </button>
            ))}
          </div>
          <button type="button" className="button quiet" aria-pressed={choices[active].custom}
            onClick={() => choose(choices[active].custom ? choices[active] : { value: '', custom: true })}>
            自定义 Emoji
          </button>
        </div>
      )}
    </div>
  );
}

interface DialogProps {
  busy: boolean;
  error: string;
  run: (request: Request) => Promise<boolean>;
  onClose: () => void;
}

function Modal({ title, error, onClose, children, fullPanel }: {
  title: string;
  error: string;
  onClose: () => void;
  children: (close: () => void) => ReactNode;
  fullPanel?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useLayoutEffect(() => {
    const element = dialog.current!;
    const first = element.querySelector<HTMLElement>('[data-initial-focus]');
    if (element.open) first?.focus();
    else {
      first?.setAttribute('autofocus', '');
      element.showModal();
    }
  }, [title]);

  return (
    <dialog ref={dialog} className={fullPanel ? 'full-panel' : undefined} aria-labelledby={heading} onClose={onClose}>
      <div className="dialog-header"><h1 id={heading}>{title}</h1></div>
      {children(() => dialog.current?.close())}
      {error ? <p className="feedback dialog-feedback" role="alert">{error}</p> : null}
      <form method="dialog" className="close-form">
        <button className="close-button" aria-label="关闭">×</button>
      </form>
    </dialog>
  );
}

export function TagLabel({ tag }: { tag: Tag }) {
  return <span className="tag-label" data-color={tag.color}>{tag.emoji && `${tag.emoji} `}{tag.name}</span>;
}

type TagManagerView =
  | { type: 'list'; returnTo?: string }
  | { type: 'editor'; tagId?: string }
  | { type: 'delete'; tag: Tag };

export function ManageDialog({ tags, bookmarks, busy, error, run, onClose, onClearError }: DialogProps & {
  tags: Tag[];
  bookmarks: Bookmark[];
  onClearError: () => void;
}) {
  const [view, setView] = useState<TagManagerView>({ type: 'list' });
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState(() => emojiChoice());
  const [suffixEmoji, setSuffixEmoji] = useState(() => emojiChoice());
  const [color, setColor] = useState<TagColor>('olive');
  const { counts, tagged } = useMemo(() => {
    const counts = new Map<string, number>();
    let tagged = 0;
    for (const { tagIds } of bookmarks) {
      if (tagIds.length) tagged += 1;
      for (const id of tagIds) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return { counts, tagged };
  }, [bookmarks]);

  function editTag(tag?: Tag) {
    onClearError();
    setName(tag?.name ?? '');
    setEmoji(emojiChoice(tag?.emoji));
    setSuffixEmoji(emojiChoice(tag?.suffixEmoji));
    setColor(tag?.color ?? 'olive');
    setView({ type: 'editor', tagId: tag?.id });
  }

  function showList(returnTo?: string) {
    onClearError();
    setView({ type: 'list', returnTo });
  }

  if (view.type === 'delete') {
    return (
      <Modal title="删除标签" error={error} onClose={onClose}>
        {() => (
          <div className="dialog-body">
            <p>删除「{view.tag.name}」后，所有书签都会移除这个标签，书签本身会保留。</p>
            <div className="form-actions">
              <button className="button" data-initial-focus disabled={busy} onClick={() => showList(view.tag.id)}>取消</button>
              <button className="button danger" disabled={busy} onClick={async () => {
                if (await run({ type: 'deleteTag', id: view.tag.id })) showList();
              }}>删除标签</button>
            </div>
          </div>
        )}
      </Modal>
    );
  }

  if (view.type === 'editor') {
    const title = view.tagId ? '编辑标签' : '新建标签';
    return (
      <Modal title={title} error={error} onClose={onClose} fullPanel>
        {() => (
          <form className="dialog-body tag-form" aria-label={title} onSubmit={async (event) => {
            event.preventDefault();
            const tag = { id: view.tagId, name, color, emoji: emoji.value, suffixEmoji: suffixEmoji.value };
            if (await run({ type: 'saveTag', tag })) showList(view.tagId);
          }}>
            <div className="tag-fields">
              <label>
                名称
                <input data-initial-focus value={name} maxLength={24} required
                  onChange={(event) => setName(event.currentTarget.value)} placeholder="如：设计资源" />
              </label>
              <EmojiFields choices={{ before: emoji, after: suffixEmoji }}
                onChange={(position, choice) => (position === 'before' ? setEmoji : setSuffixEmoji)(choice)} />
            </div>
            <fieldset className="color-picker">
              <legend>颜色</legend>
              {TAG_COLORS.map((option) => (
                <label className="color-choice" key={option.value} title={option.label}>
                  <input type="radio" name="tag-color" checked={color === option.value}
                    aria-label={option.label} onChange={() => setColor(option.value)} />
                  <span className="color-dot" data-color={option.value} aria-hidden="true" />
                </label>
              ))}
            </fieldset>
            <div className="tag-preview">
              <div className="preview-label">原生书签标题预览</div>
              <div>
                <span>{formatNativeTag({ name: name.trim() || '设计资源', emoji: emoji.value.trim(), suffixEmoji: suffixEmoji.value.trim() })}</span>
                {' '}Google Fonts
              </div>
            </div>
            <div className="form-actions">
              <button type="button" className="button" disabled={busy} onClick={() => showList(view.tagId)}>取消</button>
              <button type="submit" className="button primary" disabled={busy || !name.trim()}>{view.tagId ? '保存标签' : '创建标签'}</button>
            </div>
          </form>
        )}
      </Modal>
    );
  }

  return (
    <Modal title="管理标签" error={error} onClose={onClose} fullPanel>
      {() => (
        <div className="dialog-body">
          <div className="manage-overview">
            <dl className="manage-metric">
              <dt>已打标书签</dt>
              <dd>{tagged}</dd>
            </dl>
            <button type="button" className="button primary manage-create" data-initial-focus={!view.returnTo || undefined}
              disabled={busy} onClick={() => editTag()}>新建标签</button>
          </div>
          <div className="manage-list-heading"><h2>标签</h2><span>{tags.length} 个</span></div>
          {tags.length ? (
            <ul className="manage-list" aria-label="已有标签">
              {tags.map((tag) => (
                <li key={tag.id}>
                  <TagLabel tag={tag} />
                  <span className="manage-tag-count"><span>{counts.get(tag.id) ?? 0}</span> 条</span>
                  <button type="button" className="button quiet" aria-label={`编辑标签「${tag.name}」`} disabled={busy}
                    data-initial-focus={view.returnTo === tag.id || undefined} onClick={() => editTag(tag)}>编辑</button>
                  <button type="button" className="button quiet manage-delete" aria-label={`删除标签「${tag.name}」`} disabled={busy}
                    onClick={() => setView({ type: 'delete', tag })}>删除</button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </Modal>
  );
}

export function ChooseBookmarkDialog({ matches, onClose, onChoose }: {
  matches: { bookmark: Bookmark; folder: string }[];
  onClose: () => void;
  onChoose: (bookmark: Bookmark) => void;
}) {
  return (
    <Modal title="选择要编辑的书签" error="" onClose={onClose}>
      {() => (
        <ul className="dialog-body bookmark-choices">
          {matches.map(({ bookmark, folder }, index) => (
            <li key={bookmark.id}>
              <button type="button" className="button quiet bookmark-choice" data-initial-focus={index === 0 || undefined}
                onClick={() => onChoose(bookmark)}>
                <span>{bookmark.title || bookmark.url}</span>
                <small>{folder || '书签'}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

export function AssignDialog({ bookmark, tags, showNativeTags, busy, error, run, onClose, onManage }: DialogProps & {
  bookmark: Bookmark;
  tags: Tag[];
  showNativeTags: boolean;
  onManage: () => void;
}) {
  const [selected, setSelected] = useState(bookmark.tagIds);
  const nativeHint = useId();
  const offerNative = !showNativeTags && selected.length > 0;
  return (
    <Modal title="编辑书签标签" error={error} onClose={onClose} fullPanel>
      {(close) => (
        <div className="dialog-body assign-body">
          <p className="target-title">{bookmark.title || bookmark.url}</p>
          {tags.length ? (
            <form className="assign-form" onSubmit={async (event) => {
              event.preventDefault();
              const submitter = (event.nativeEvent as SubmitEvent).submitter;
              const enableNativeTags = offerNative && submitter?.getAttribute('value') === 'native';
              if (await run({ type: 'assignTags', bookmarkId: bookmark.id, tagIds: selected, enableNativeTags })) close();
            }}>
              <div className="assign-options">
                <fieldset className="tag-options">
                  <legend className="visually-hidden">选择标签，可多选</legend>
                  {tags.map((tag, index) => (
                    <label key={tag.id}>
                      <input type="checkbox" checked={selected.includes(tag.id)} data-initial-focus={index === 0 || undefined}
                        onChange={(event) => {
                          const checked = event.currentTarget.checked;
                          setSelected((ids) => checked ? [...ids, tag.id] : ids.filter((id) => id !== tag.id));
                        }} />
                      <TagLabel tag={tag} />
                    </label>
                  ))}
                </fieldset>
              </div>
              {offerNative && (
                <p id={nativeHint} className="native-save-hint">
                  显示到 Chrome 会为所有带标签的书签添加标题前缀。标题改动可能随 Chrome 同步。
                </p>
              )}
              <div className="form-actions">
                <button type="button" className="button" onClick={close}>取消</button>
                <button type="submit" className={`button ${offerNative ? '' : 'primary'}`} disabled={busy}>
                  {offerNative ? '仅保存在面板' : '保存标签'}
                </button>
                {offerNative && (
                  <button type="submit" className="button primary" value="native" aria-describedby={nativeHint} disabled={busy}>
                    保存并显示到 Chrome
                  </button>
                )}
              </div>
            </form>
          ) : (
            <>
              <p>先新建一个标签，再把它加到书签上。</p>
              <div className="form-actions">
                <button className="button primary" data-initial-focus onClick={onManage}>管理标签</button>
              </div>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}

export function NativeDialog({ data, busy, error, run, onClose }: DialogProps & { data: Snapshot }) {
  const tagged = data.bookmarks.filter((bookmark) => bookmark.tagIds.length).length;
  return (
    <Modal title="在原生书签栏显示标签" error={error} onClose={onClose}>
      {() => (
        <div className="dialog-body native-dialog">
          <p>开启后，扩展会给带标签的 Chrome 书签添加标题前缀。改动可能随 Chrome 同步到其他设备。</p>
          <div className="title-example"><span>{formatNativeTag(data.tags[0] ?? { name: '设计资源', emoji: '' })}</span> Google Fonts</div>
          <p>当前有 {tagged} 条书签带标签。关闭此功能可恢复原始标题，并保留扩展里的标签。</p>
          {data.pendingTitles ? <p className="pending">{data.pendingTitles} 条标题待更新，可重试。</p> : null}
          <div className="form-actions">
            {data.pendingTitles ? (
              <button className="button" disabled={busy} onClick={() => void run({ type: 'snapshot' })}>重试更新</button>
            ) : null}
            <button className={`button ${data.showNativeTags ? '' : 'primary'}`} disabled={busy}
              onClick={() => void run({ type: 'showNativeTags', enabled: !data.showNativeTags })}>
              {busy ? '正在更新标题…' : data.showNativeTags ? '关闭并恢复原始标题' : '开启原生标题前缀'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
