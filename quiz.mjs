// IDs stay stable when the UI shuffles options. The server grades whole attempts only.
export const questions = {
  years: [2020, 2021, 2022, 2019],
  values: ['速度', '互助', '诚信', '竞赛', '守时', '冒险'],
  events: [
    '12 月 · 第一次跨年巡游',
    '7 月 · 冰晶湖步道开放',
    '1 月 · 雪松广场点亮',
    '4 月 · 心愿邮局开张',
    '10 月 · 姜饼小屋烘焙节',
  ],
  customers: ['心愿邮局', '跨年列车', '冰晶湖', '时光照相馆'],
  projects: ['制作年度照片卡', '冬日答题', '写新年心愿', '分享年度回忆'],
}
export function grade(answers) {
  const { year, values, order, momo, matches } = answers || {}
  const valid = (i, n) => Number.isInteger(i) && i >= 0 && i < n
  const unique = (items, n) =>
    Array.isArray(items) &&
    items.length > 0 &&
    items.every((i) => valid(i, n)) &&
    new Set(items).size === items.length
  if (
    !valid(year, 4) ||
    !unique(values, 6) ||
    !unique(order, 5) ||
    order.length !== 5 ||
    !valid(momo, 4) ||
    !unique(matches, 4) ||
    matches.length !== 4
  )
    return null
  return [
    questions.years[year] === 2021,
    values.slice().sort().join() === '1,2,4',
    order.join() === '2,3,1,4,0',
    momo === 2,
    matches.join() === '2,3,1,0',
  ]
}
