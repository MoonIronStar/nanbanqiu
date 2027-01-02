// 比赛数据的测试样本：机构、网址、日期都是虚构的（example 域名），不抄真实主办方。
const ev = (source, read_by, o = {}) => ({ source, where: '日期表第一行', origin: 'official', read_by, checked_on: '2027-01-02', checked_by: read_by === 'human' ? 'tester' : null, ...o });
const f = (value, e = 'h', o = {}) => ({ value, ev: e, ...o });
export const base = () => ({
  sources: [
    { id: 'demo-a', mode: 'program', why: '条款和 robots 都放行', hosts: ['a.example.org'], pages: [{ url: 'https://a.example.org/dates' }] },
    { id: 'demo-b', mode: 'human', why: '条款禁止程序读', hosts: ['b.example.org'], look: [{ on: '01-20', why: '开放报名' }] },
    { id: 'demo-c', mode: 'lead', why: '第三方', hosts: ['c.example.org'] }],
  types: [{ id: 'flex', name: '灵活联赛', en: 'Flex League', link: 'https://b.example.org/', evidence: { h: ev('demo-b', 'human'), p: ev('demo-a', 'program'), c: { origin: 'common', read_by: 'none', checked_on: '2027-01-02', checked_by: null } },
    facts: { team: f('solo', 'p'), clock: f('self', 'p'), solo: f('能，自己报'), cost: f('每季 $30 起'), when: f('全年多季', 'p'), fit: f('时间不固定的人', 'c') } }],
  organisers: [{ id: 'demo-org', name: 'Demo Region Tennis', zh: '演示片区', kind: 'association', area: 'east', link: 'https://a.example.org/' }],
  competitions: [{ id: 'demo-weekend', type: 'flex', organiser: 'demo-org', name: '演示周末赛', link: 'https://a.example.org/dates', evidence: { h: ev('demo-a', 'human'), p: ev('demo-a', 'program') },
    facts: { running: f('on', 'p'), format: f('doubles', 'p'), entry: f('club'), days: f(['sat'], 'p'), play_months: f([4, 5, 6, 7, 8, 9], 'p'), entry_months: f([3], 'p'), fee: f({ min: 55, per: 'team' }) } }],
  seasons: [{ id: 'demo-weekend-2027-winter', competition: 'demo-weekend', name: '2027 冬季', evidence: { h: ev('demo-a', 'human') },
    facts: { starts: f('2027-04-17'), ends: f('2027-09-04') }, windows: [{ kind: 'entry', audience: 'club', facts: { opens: f('2027-03-16'), closes: f('2027-03-25') } }] }],
  terms: [{ id: 'ladder', name: 'Ladder', evidence: { c: { origin: 'common', read_by: 'none', checked_on: '2027-01-02', checked_by: null } }, facts: { text: f('积分榜', 'c') } }],
  ids: { sources: ['demo-a', 'demo-b', 'demo-c'], types: ['flex'], organisers: ['demo-org'], competitions: ['demo-weekend'], seasons: ['demo-weekend-2027-winter'], terms: ['ladder'] },
});
