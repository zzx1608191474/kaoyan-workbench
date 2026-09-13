// 学习指引静态库（考研版）：按科目匹配「做中学 + 名师资源 + 0基础分步」
// 点开即学：B站搜索链接始终有效；书籍为考研通用口碑教材
WB.engine = WB.engine || {};

// 每个科目的学习指引
const GUIDES = {
  数学: {
    name: '数学',
    intro: '数学是拉分主战场，一定要「看懂 + 动笔」两手抓，光看课不做题等于白学。',
    steps: [
      '① 选定一位老师的高数主线（张宇 / 武忠祥任选其一，别贪多），跟完整套基础课。',
      '② 每看 1 节课，当天就把配套例题自己动手算一遍，算错的地方标记下来。',
      '③ 线代跟李永乐、概率跟余丙森或汤家凤，同样「一课一练」。',
      '④ 每个章节结束后，用习题册（660 / 1000 / 1800 选一本）刷对应章节的基础题。',
      '⑤ 错题进错题本：写清「当时为什么错」，每周翻一次。'
    ],
    resources: [
      { title: 'B站搜「张宇基础30讲」（高数，官方免费）', url: 'https://search.bilibili.com/all?keyword=张宇基础30讲' },
      { title: 'B站搜「武忠祥高数基础」（高数，口碑稳）', url: 'https://search.bilibili.com/all?keyword=武忠祥高数基础' },
      { title: 'B站搜「李永乐线性代数」（线代必看）', url: 'https://search.bilibili.com/all?keyword=李永乐线性代数' },
      { title: 'B站搜「汤家凤概率论」或「余丙森概率论」（概率）', url: 'https://search.bilibili.com/all?keyword=概率论基础' }
    ],
    books: ['《660题》（选填小题打基础）', '《张宇1000题》或《汤家凤1800》（选一本刷题）']
  },

  英语: {
    name: '英语',
    intro: '英语是「慢功夫」，单词是地基、长难句是骨架、阅读是得分大头。每天都要碰。',
    steps: [
      '① 每天背单词（50 个左右，用墨墨 / 不背单词 / 恋练有词都可以），滚动复习。',
      '② 长难句跟田静：先会拆主谓宾，再练习翻译。',
      '③ 阅读跟唐迟《阅读的逻辑》：先做题，再精读，逐句弄懂，总结每道题为什么错。',
      '④ 作文后期跟王江涛背模板，平时积累好词好句。',
      '⑤ 真题用《张剑黄皮书》，基础阶段只做阅读部分，冲刺再限时整套。'
    ],
    resources: [
      { title: 'B站搜「田静长难句」（语法基础）', url: 'https://search.bilibili.com/all?keyword=田静长难句' },
      { title: 'B站搜「唐迟阅读的逻辑」（阅读技巧）', url: 'https://search.bilibili.com/all?keyword=唐迟阅读的逻辑' },
      { title: 'B站搜「恋练有词」（单词）', url: 'https://search.bilibili.com/all?keyword=恋练有词' },
      { title: 'B站搜「王江涛作文」（作文模板）', url: 'https://search.bilibili.com/all?keyword=王江涛作文' }
    ],
    books: ['《张剑黄皮书》真题', '《恋练有词》或墨墨背单词 App']
  },

  政治: {
    name: '政治',
    intro: '政治前期不用太急，强化阶段再发力性价比最高；冲刺靠肖四肖八冲刺背诵。',
    steps: [
      '① 强化阶段：跟徐涛强化班（或腿姐），配合《肖秀荣1000题》刷对应章节。',
      '② 只刷选择题就够拿大部分分，大题后期再背。',
      '③ 冲刺阶段：肖四肖八到手后反复背大题，同时看时政热点。',
      '④ 腿姐技巧班可帮你快速提分（选做）。'
    ],
    resources: [
      { title: 'B站搜「徐涛强化班」（政治主流）', url: 'https://search.bilibili.com/all?keyword=徐涛强化班' },
      { title: 'B站搜「腿姐技巧班」（冲刺提分）', url: 'https://search.bilibili.com/all?keyword=腿姐技巧班' },
      { title: 'B站搜「肖秀荣」（肖四肖八讲解）', url: 'https://search.bilibili.com/all?keyword=肖秀荣' }
    ],
    books: ['《肖秀荣1000题》', '《肖四》《肖八》（冲刺必背）']
  },

  专业课: {
    name: '专业课',
    intro: '专业课分值不亚于数学，而且是「信息战」：先吃透目标院校指定教材，再刷真题。',
    steps: [
      '① 找到目标院校官网的「专业目录 + 参考书目 + 考试大纲」，锁定教材。',
      '② 基础阶段：把指定教材从头到尾过一遍，每章做课后题。',
      '③ 强化阶段：按专题整理重点，开始刷目标院校历年真题。',
      '④ 冲刺阶段：真题反复做，把高频考点背熟，查漏补缺。',
      '⑤ 若能找到目标院校学长学姐，请教出题风格（选做，很有用）。'
    ],
    resources: [
      { title: 'B站搜「目标院校 + 专业课」或「XX专业考研」', url: 'https://search.bilibili.com/all?keyword=考研专业课' },
      { title: 'B站搜「王道计算机考研」（考 408 计算机必看）', url: 'https://search.bilibili.com/all?keyword=王道计算机考研' },
      { title: 'B站搜「法硕考研」或「教育学考研」等按专业搜索', url: 'https://search.bilibili.com/all?keyword=考研专业课' }
    ],
    books: ['目标院校指定教材 + 历年真题', '408 计算机：《王道四本》（数据结构/计组/OS/计网）']
  },

  复盘: {
    name: '复盘',
    intro: '复盘比刷题还重要：知道自己「卡在哪」，进步才快。',
    steps: [
      '① 写下今天完成了什么（对应任务打勾）。',
      '② 找出今天最卡的一个点，一句话写清「为什么卡」。',
      '③ 定明天一个小改进（比如「数学这章再看一遍」）。',
      '④ 每周日把本周错题本翻一遍，总结常错题型。'
    ],
    resources: [],
    books: []
  }
};

WB.engine.library = {
  // 根据任务返回学习指引（按科目匹配，未知科目给通用指引）
  guideFor(task) {
    const key = (task && task.category) || '';
    const g = GUIDES[key] || {
      name: key || '学习',
      intro: '按自己的节奏推进，先把当下这步做扎实。',
      steps: ['① 明确今天这一步要完成什么。', '② 动手做，卡住先自己思考 20 分钟。', '③ 完成后写下收获与疑问。'],
      resources: [],
      books: []
    };
    return { ...g, key };
  },

  // 供「今日」页展示的科目指引链接（按任务类别）
  linksFor(task) {
    return this.guideFor(task).resources;
  }
};
