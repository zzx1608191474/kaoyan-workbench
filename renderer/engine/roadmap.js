// 长期备考路线（考研版）：基础 → 强化 → 冲刺 三阶段 + 各科轨道
WB.engine = WB.engine || {};

WB.engine.roadmap = [
  {
    id: '基础',
    title: '基础阶段',
    timeRange: '现在 ~ 考前 10 个月',
    color: 'accent',
    desc: '打地基。数学过基础课、英语背单词练长难句、专业课过一遍教材。政治先不用开始。',
    goal: '数学基础课过完 · 单词一轮 · 专业课教材过一遍',
    tracks: [
      {
        subject: '数学',
        units: [
          { title: '高数基础课', detail: '张宇 / 武忠祥任选其一，跟完整套基础课，配套例题动手算' },
          { title: '线代基础课', detail: '李永乐线代，一课一练' },
          { title: '概率基础课', detail: '考数学一/三需学（余丙森或汤家凤）' }
        ]
      },
      {
        subject: '英语',
        units: [
          { title: '单词一轮', detail: '每天 50 个，用墨墨 / 恋练有词，滚动复习' },
          { title: '长难句入门', detail: '跟田静，会拆主谓宾、能翻译' }
        ]
      },
      {
        subject: '专业课',
        units: [
          { title: '教材通读', detail: '目标院校指定教材过一遍，每章做课后题' }
        ]
      }
    ]
  },
  {
    id: '强化',
    title: '强化阶段',
    timeRange: '考前 10 ~ 4 个月',
    color: 'purple',
    desc: '上强度。数学专题刷题、英语精读阅读、政治开始发力、专业课刷真题。',
    goal: '数学强化完成 · 阅读正确率稳定 · 政治过一轮',
    tracks: [
      {
        subject: '数学',
        units: [
          { title: '数学专题强化', detail: '分章节刷 660/1000/1800，错题进错题本' },
          { title: '薄弱专题突破', detail: '针对错题集中章节二刷，直到吃透' }
        ]
      },
      {
        subject: '英语',
        units: [
          { title: '阅读精读', detail: '唐迟《阅读的逻辑》，真题阅读逐句精读' },
          { title: '翻译 + 新题型', detail: '开始练翻译和完形新题型' }
        ]
      },
      {
        subject: '政治',
        units: [
          { title: '政治强化课', detail: '徐涛强化班 + 肖秀荣1000题对应章节' }
        ]
      },
      {
        subject: '专业课',
        units: [
          { title: '专业课专题', detail: '按专题整理重点，开始刷目标院校真题' }
        ]
      }
    ]
  },
  {
    id: '冲刺',
    title: '冲刺阶段',
    timeRange: '考前 4 个月 ~ 考试',
    color: 'yellow',
    desc: '收尾冲刺。各科真题限时模拟、政治背诵、作文模板、查漏补缺。',
    goal: '真题刷透 · 政治背诵到位 · 稳定心态',
    tracks: [
      {
        subject: '数学',
        units: [
          { title: '真题限时', detail: '近 10 年真题限时做 + 逐题订正' },
          { title: '模拟卷', detail: '张宇/李林模拟卷，保持手感' }
        ]
      },
      {
        subject: '英语',
        units: [
          { title: '真题整套', detail: '限时整套真题，把握时间分配' },
          { title: '作文模板', detail: '王江涛作文模板背熟 + 默写' }
        ]
      },
      {
        subject: '政治',
        units: [
          { title: '肖四肖八背诵', detail: '肖八刷选择、肖四背大题' },
          { title: '时政热点', detail: '腿姐时政 + 全年热点' }
        ]
      },
      {
        subject: '专业课',
        units: [
          { title: '真题反复刷', detail: '目标院校真题反复做，高频考点背熟' }
        ]
      }
    ]
  }
];
