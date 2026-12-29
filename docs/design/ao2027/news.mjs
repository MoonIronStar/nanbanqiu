// 官方公告提醒：官网新闻接口里和赛事安排有关的新文章 → 记进 news.json，工作流开 Issue 请管理员看。只提醒，不自动改页面、不对外发布。
import fs from 'node:fs';

export const NEWS_API = 'https://ausopen.com/api/news?items_per_page=25&offset=0';   // items_per_page 只认固定几档，30 会返回空
const TOPICS = new Set(['AO 2027', 'Media release', 'AO Hacks']);   // 专访、评述、播客（Feature / In focus / Report / Podcast）不提醒
const KEEP = 40, SEEN = 300;
// 标题是外部内容，要进 Issue 正文：去掉换行和控制字符，挡住 @ 提醒和链接 / HTML 语法
const clean = s => String(s || '').replace(/[\u0000-\u001f]+/g, ' ').replace(/@/g, '＠').replace(/[\[\]<>`]/g, ' ').replace(/#(?=\d)/g, '＃').replace(/\s+/g, ' ').trim().slice(0, 140);

export function pickNews(rows, old = {}) {
  const seen = new Set(old.seen || []);
  const fresh = (rows || []).filter(r => r?.id && !seen.has(r.id) && TOPICS.has(r.field_news_topic) && /^https:\/\/ausopen\.com\/[a-z0-9/_-]+$/i.test(r.path || ''))
    .map(r => ({ id: r.id, date: String(r.created || '').slice(0, 10), topic: r.field_news_topic, title: clean(r.title), url: r.path }));
  return { fresh, next: { seen: [...fresh.map(x => x.id), ...(old.seen || [])].slice(0, SEEN), latest: [...fresh, ...(old.latest || [])].slice(0, KEEP) } };
}
export const newsBody = fresh => fresh.map(x => `- ${x.date} 〔${x.topic}〕${x.title}\n  ${x.url}`).join('\n');

// daily_sync 用：读接口 → 有新的就给出要写的 news.json 和提醒正文。接口出错只记一行提示，不挡其他同步
export async function checkNews(dir, get) {
  try {
    const old = fs.existsSync(`${dir}/news.json`) ? JSON.parse(fs.readFileSync(`${dir}/news.json`, 'utf8')) : {};
    const rows = (await (await get(NEWS_API)).json()).rows;
    if (!rows?.length) return { fresh: [], warn: '官网新闻接口没返回条目（接口可能改了）' };
    const { fresh, next } = pickNews(rows, old);
    return { fresh, next };
  } catch (e) { return { fresh: [], warn: `官网新闻接口读取失败：${e.message}` } }
}
