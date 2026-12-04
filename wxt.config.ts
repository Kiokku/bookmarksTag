import { defineConfig } from 'wxt';

const icons = {
  16: 'icons/16.png',
  32: 'icons/32.png',
  48: 'icons/48.png',
  128: 'icons/128.png',
};

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Bookmark Tagger · 书签标签',
    description: '给 Chrome 书签添加多个标签，按用途快速找到收藏的网页。',
    permissions: ['bookmarks', 'storage', 'activeTab'],
    icons,
    action: { default_icon: icons },
  },
});
