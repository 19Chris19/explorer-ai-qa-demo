// Greetings and seasonal dress follow the visitor's own calendar.
const lines = {
  zh: {
    dawn: ['早起的人，先看到光', '清晨的光线，最适合采集', '天刚亮，影子还很软'],
    morning: ['早上好，今天想重建点什么？', '早上好，从哪个问题开始？', '早，先看看昨晚的训练结果？', '新的一天，换个角度看世界'],
    noon: ['中午好，歇会儿也聊两句', '中午好，训练跑着，来聊聊？', '正午的影子最短，问题也短一点'],
    afternoon: ['下午好，卡在哪一步了？', '下午好，素材拍得怎么样？', '下午好，绕着问题走一圈', '泡杯茶，慢慢聊'],
    evening: ['晚上好，今天想重建点什么？', '晚上好，来聊聊 3DGS', '晚上好，今天拍到好光线了吗？', '收工了？把今天的疑问说说看'],
    night: ['夜深了，Loss 还在降吗？', '还没睡？一起看看哪里出了问题', '夜里安静，适合想清楚一件事'],
    weekend: ['周末好，带上相机出门？', '周末，适合做点好玩的', '不赶进度的一天，随便问问'],
    winter: ['天冷了，让显卡暖暖手', '冬天的光很低，影子很长', '外面冷，屏幕里转一圈'],
    spring: ['春天到了，出门扫一圈？', '花开了，趁风小去采集'],
    summer: ['夏天的光很硬，先聊聊曝光？', '等太阳斜一点，再出门拍'],
    autumn: ['秋天的颜色，值得重建一次', '叶子正好，光也正好'],
    christmas: ['圣诞快乐，想把哪一刻留成 3D？', '圣诞快乐，今天也可以随便聊聊', '铃铛响了，拆一个问题吧'],
    newyear: ['新年快乐，今年想重建哪里？', '新的一年，从一个好问题开始'],
    springfestival: ['新春快乐，把团圆扫成 3D 吧', '过年好，老房子也值得留一份'],
    lantern: ['元宵快乐，灯火很难拍，但值得'],
    labour: ['五一快乐，今天去哪儿采集？'],
    dragonboat: ['端午安康，龙舟太快，拍粽子吧'],
    midautumn: ['中秋快乐，今晚的月亮很圆', '中秋快乐，月亮只有一面给我们看'],
    national: ['国庆快乐，路上看到什么好场景？'],
  },
  en: {
    dawn: ['Up early? The light is lovely', 'Soft light, good for capturing'],
    morning: ['Good morning. What shall we rebuild?', 'Good morning. Where do we start?', 'New day, new angle'],
    noon: ['Good afternoon. Training running?', 'Short shadows, short questions'],
    afternoon: ['Good afternoon. Stuck on a step?', 'Good afternoon. How did the shoot go?', "Let's walk around the problem"],
    evening: ['Good evening. What shall we rebuild?', "Good evening. Let's talk 3DGS", 'Catch any good light today?'],
    night: ['Late night. Is the loss still dropping?', "Still up? Let's find what went wrong"],
    weekend: ['Happy weekend. Taking the camera out?', 'No rush today. Ask anything'],
    winter: ['Cold out. Let the GPU warm your hands', 'Low sun, long shadows'],
    spring: ['Spring is here. Time for a scan?'],
    summer: ['Harsh summer light. Talk exposure?'],
    autumn: ['Autumn colours deserve a rebuild'],
    christmas: ['Merry Christmas. Which moment goes 3D?', 'Merry Christmas. Unwrap a question'],
    newyear: ['Happy New Year. Where to rebuild first?'],
    springfestival: ['Happy Lunar New Year'],
    lantern: ['Happy Lantern Festival'],
    labour: ['Happy May Day. Where are we scanning?'],
    dragonboat: ['Happy Dragon Boat Festival'],
    midautumn: ['Happy Mid-Autumn. The moon is full'],
    national: ['Happy holidays. Seen a good scene?'],
  },
};
const intros = {
  zh: ['答案来自一线 3DGS 社群的真实交流和实战经验', '拍摄、训练、渲染、排错，都可以问', '说说现象就行，不用想好怎么问'],
  en: ['Answers draw on real 3DGS community conversations and hands-on experience', 'Capture, training, rendering or troubleshooting', 'Just describe what you see'],
};

function lunar(date) {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-chinese', { month: 'numeric', day: 'numeric' }).formatToParts(date);
    const value = type => parts.find(part => part.type === type)?.value || '';
    // Leap months carry a suffix and never hold these festivals.
    return /^\d+$/u.test(value('month')) ? { month: Number(value('month')), day: Number(value('day')) } : null;
  } catch { return null; }
}

export function occasion(date = new Date()) {
  const month = date.getMonth() + 1, day = date.getDate();
  const season = month === 12 || month <= 2 ? 'winter' : month <= 5 ? 'spring' : month <= 8 ? 'summer' : 'autumn';
  const moon = lunar(date);
  let festival = '';
  if (month === 12 && day >= 20 && day <= 26) festival = 'christmas';
  else if (month === 12 && day >= 30 || month === 1 && day <= 3) festival = 'newyear';
  else if (month === 5 && day <= 5) festival = 'labour';
  else if (month === 10 && day <= 7 && !(moon?.month === 8 && moon.day >= 13 && moon.day <= 16)) festival = 'national';
  else if (moon && moon.month === 1 && moon.day >= 14 && moon.day <= 15) festival = 'lantern';
  else if (moon && moon.month === 5 && moon.day === 5) festival = 'dragonboat';
  else if (moon && (moon.month === 1 && moon.day <= 13 || moon.month === 12 && moon.day >= 28)) festival = 'springfestival';
  else if (moon && moon.month === 8 && moon.day >= 13 && moon.day <= 16) festival = 'midautumn';
  return { season, festival };
}

export function dayPart(date = new Date()) {
  const hour = date.getHours();
  return hour < 5 || hour >= 23 ? 'night' : hour < 7 ? 'dawn' : hour < 11 ? 'morning' : hour < 13 ? 'noon' : hour < 18 ? 'afternoon' : 'evening';
}

const pick = (pool, random) => pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];

// `recent` keeps the last few lines out, so coming back does not feel like a loop.
export function greeting(date = new Date(), locale = 'zh', random = Math.random, recent = []) {
  const { season, festival } = occasion(date);
  const copy = lines[locale === 'en' ? 'en' : 'zh'], time = copy[dayPart(date)];
  // A festival leads most of the time without taking over the whole day.
  const pool = festival && random() < .7 ? copy[festival]
    : [...time, ...copy[season], ...([0, 6].includes(date.getDay()) ? copy.weekend : [])];
  const fresh = pool.filter(line => !recent.includes(line));
  return pick(fresh.length ? fresh : pool, random);
}

export const subtitle = (locale = 'zh', random = Math.random) => pick(intros[locale === 'en' ? 'en' : 'zh'], random);
