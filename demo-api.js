import { gifts, scene } from './gifts.js'
import { grade, questions } from './quiz.js'

const key = 'holiday-quest:demo:v1'
const name = '雪夜访客'
const photoURL = 'art/town.webp'
const wishes = ['希望新的一年多去户外走走。', '愿每一个平凡的日子都有好消息。']
const now = Date.now()
let memoryOnly

function initial() {
  return {
    round: 1, visited: [], attempts: [], wish: '', memory: '', reward: null,
    photo: null, sampleLikes: false, sampleHidden: false, sampleIssued: false,
  }
}

function read() {
  if (memoryOnly) return memoryOnly
  try {
    return JSON.parse(localStorage.getItem(key)) || initial()
  } catch {
    return initial()
  }
}

function save(data) {
  try {
    localStorage.setItem(key, JSON.stringify(data))
  } catch {
    memoryOnly = data
  }
}

export function resetDemo() {
  save(initial())
}

const mapPrize = (i) => ({ ...gifts[i], id: i + 1, requiresSize: gifts[i].prize === '灰外套' })
const sampleReward = { ...mapPrize(0), player: 2, box: 1, claimed: now, clothingSize: null }
const samplePhoto = {
  id: 2, name: '示例玩家', office: '示例小组', uid: 'sample', original: 'sample',
  frame: 'christmas', visibility: 'signed', author: '示例玩家',
  caption: '雪夜小镇的第一场烟花', updated: now, likes: 1, liked: false, hidden: false,
}

function plaza(state) {
  return { wishes: state.wish ? [state.wish, ...wishes] : wishes, claimed: 1 + Number(!!state.reward) }
}

function photoSample(state) {
  return { ...samplePhoto, hidden: state.sampleHidden, liked: state.sampleLikes, likes: 1 + Number(state.sampleLikes) }
}

function dashboard(state) {
  const rewards = [state.reward, { ...sampleReward, issued: state.sampleIssued ? now : null }]
  const people = ['雪夜访客', '示例玩家', '演示伙伴'].map((player, i) => {
    const reward = rewards[i]
    const visited = i === 0 ? state.visited : i === 1 ? [0, 1, 2, 3, 4] : [1, 2]
    return {
      ...reward, id: i + 1, name: player, office: i === 0 ? '访客分组' : '示例小组',
      gift: reward?.name, visited, explored: visited.length, lastLogin: now,
      attempts: i === 0 ? state.attempts : [],
      wish: i === 0 ? state.wish : wishes[i - 1],
      memory: i === 0 ? state.memory : i === 1 ? '在雪夜小镇看烟花。' : '',
    }
  })
  const boxes = gifts.map((_, i) => {
    const prize = mapPrize(i)
    const person = people.find((p) => p.box === prize.id)
    if (!person) return { ...prize, requiresSize: false }
    const { id: player, name: owner, office, claimed, issued, clothingSize } = person
    return { ...prize, player, owner, office, claimed, issued, clothingSize }
  })
  const quizzes = state.attempts.map((a) => ({
    ...a, id: 1, name, office: '访客分组', results: JSON.stringify(a.results),
  }))
  return {
    round: state.round, owner: '演示后台', people, boxes, quizzes,
    photos: [photoSample(state), ...(state.photo ? [state.photo] : [])],
  }
}

function text(value, limit, hint) {
  const result = typeof value === 'string' ? value.trim() : ''
  if (!result || result.length > limit) throw Error(hint)
  return result
}

export function demoImage() {
  return photoURL
}

export function demoApi(path, body) {
  const state = read()
  const action = path.split('?')[0]
  const stamp = (place) => {
    if (!state.visited.includes(place)) state.visited.push(place)
  }
  if (!body) {
    switch (action) {
      case 'town': return {
        ...plaza(state), round: state.round, boxes: scene,
        player: { id: 1, name, wish: state.wish },
        visited: state.visited, memory: state.memory, reward: state.reward,
        photo: state.photo, attempts: state.attempts,
      }
      case 'plaza': return plaza(state)
      case 'questions': return questions
      case 'manage': return dashboard(state)
      case 'wall': return [photoSample(state), state.photo]
        .filter((item) => item && !item.hidden && item.visibility !== 'private')
      default: throw Error('该操作在演示版中不可用')
    }
  }

  let result = {}
  switch (action) {
    case 'plaza':
      stamp(1)
      break
    case 'wish':
      state.wish = text(body.wish, 100, '请输入一条示例心愿')
      stamp(2)
      break
    case 'memory':
      state.memory = text(body.memory, 200, '请输入一段示例回忆')
      stamp(3)
      break
    case 'photo':
      state.photo = {
        id: 1, name, office: '访客分组', uid: 'visitor', original: 'visitor',
        updated: Date.now(), likes: state.photo?.likes || 0, liked: state.photo?.liked || false,
        hidden: state.photo?.hidden || false, frame: body.frame, visibility: body.visibility,
        author: body.visibility === 'signed' ? name : null, caption: (body.caption || '').slice(0, 30),
      }
      stamp(0)
      break
    case 'heart': {
      if (body.uid === 'sample' && !state.sampleHidden) {
        state.sampleLikes = !!body.liked
        const { liked, likes } = photoSample(state)
        result = { liked, likes }
      } else if (body.uid === 'visitor' && state.photo && !state.photo.hidden) {
        state.photo.liked = !!body.liked
        state.photo.likes = Number(state.photo.liked)
        result = { liked: state.photo.liked, likes: state.photo.likes }
      } else throw Error('这张照片已移除')
      break
    }
    case 'quiz': {
      if (state.visited.includes(4) || state.attempts.length >= 3 || body.attempt !== state.attempts.length + 1)
        throw Error('本轮无法提交，请重新进入冰晶湖')
      const results = grade(body.answers)
      if (!results) throw Error('请完整回答五道题')
      const score = results.filter(Boolean).length
      state.attempts.push({ attempt: body.attempt, score, results, submitted: Date.now() })
      if (score === 5) stamp(4)
      result = { score }
      break
    }
    case 'claim': {
      if (state.visited.length < 5 || state.reward) throw Error('请集齐五枚印记，每次体验可领取一份礼物')
      const prize = mapPrize(1 + Math.floor(Math.random() * (gifts.length - 1)))
      state.reward = {
        ...prize, player: 1, box: prize.id, claimed: Date.now(), issued: null,
        entrance: body.box, clothingSize: null,
      }
      break
    }
    case 'size': {
      if (!state.reward?.requiresSize || state.reward.issued) throw Error('当前礼物无法登记尺码')
      state.reward.clothingSize = text(body.size, 20, '请输入演示尺码，例如 XL').toUpperCase()
      break
    }
    case 'moderate':
      if (body.uid === 'sample') state.sampleHidden = !!body.hidden
      if (body.uid === 'visitor' && state.photo) state.photo.hidden = !!body.hidden
      break
    case 'issue':
      if (body.id === 1 && state.reward) state.reward.issued = body.issued ? null : Date.now()
      if (body.id === 2) state.sampleIssued = !body.issued
      break
    default:
      throw Error('该操作在演示版中不可用')
  }
  save(state)
  return result
}
