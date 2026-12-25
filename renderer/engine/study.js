// 备考设置、章节进度、加练推荐与周回顾共用的本地记录。
WB.engine.study = {
  subjects: ['数学', '英语', '政治', '专业课'],
  marks: { 数学: 150, 英语: 100, 政治: 100, 专业课: 150 },
  stages: ['learn', 'example', 'practice', 'finish'],
  stageLabels: { learn: '看课/教材', example: '例题/手推', practice: '刷题/课后题', finish: '错题/收尾' },

  units: {
    '数学': [
      ['limits-1', '函数、数列极限与函数极限', '函数定义域与性质；复合、反函数、分段和隐函数；数列极限、函数极限、左右极限、夹逼准则、单调有界准则、两个重要极限', '独立完成 4 道极限题，覆盖数列/函数极限、重要极限和夹逼或单调有界方法，并写出关键变形理由'],
      ['limits-2', '无穷小、无穷大与极限计算', '无穷小量阶的比较；等价无穷小替换条件；极限四则运算；未定式的常见处理方法', '完成 4 道不同类型极限题，至少包含 1 道等价无穷小题和 1 道不能直接替换的辨析题'],
      ['continuity', '函数连续、间断点与闭区间性质', '连续、左连续和右连续；间断点分类；初等函数连续性；有界性、最值定理和介值定理', '完成 3 道分段函数连续/间断判断题，并用介值定理或最值定理完整写出 1 道结论依据'],
      ['derivative', '导数、微分与求导法则', '导数定义及几何/物理意义；可导与连续；切线和法线；四则、复合、反函数、隐函数、参数方程求导；高阶导数和微分', '独立完成 5 道求导题，覆盖复合、隐函数/参数方程、分段函数和高阶导数，并完成 1 道切线或微分近似题'],
      ['derivative-app', '微分中值定理、泰勒公式与导数应用', 'Rolle、Lagrange、Cauchy 中值定理；Taylor 公式；L’Hospital 法则；单调区间、极值、最值、凹凸、拐点、渐近线、函数作图；弧微分与曲率', '完成 4 道综合题，至少覆盖中值定理证明/应用、极值最值、未定式和凹凸或曲率中的 3 类'],
      ['integral', '不定积分与积分方法', '原函数和不定积分；基本积分公式；第一换元法、第二换元法和分部积分；有理函数、三角有理式及简单无理函数积分', '独立完成 5 道不定积分，覆盖换元、分部、有理函数和三角有理式，逐题注明所用方法'],
      ['definite-integral', '定积分、反常积分与定积分应用', '定积分性质和中值定理；变上限积分及求导；Newton–Leibniz 公式；反常积分及比较判别；面积、弧长、体积、侧面积、功、压力、质心和平均值', '完成 4 道定积分/反常积分计算题和 2 道几何或物理应用题，写清积分区间与被积量'],
      ['geometry', '向量代数与空间解析几何（数学一）', '向量坐标、线性运算、数量积、向量积、混合积；方向余弦；平面与直线方程、夹角、平行垂直和距离；球面、柱面、旋转曲面、二次曲面及空间曲线投影', '独立完成 4 道题，覆盖平面/直线方程、夹角或距离、曲面识别和空间曲线投影'],
      ['multiple', '多元函数微分学', '二元函数极限与连续；偏导数、全微分及存在条件；复合函数和隐函数求导；二阶偏导与 Taylor 公式；无条件极值和条件极值', '完成 5 道题，覆盖复合或隐函数求导、二阶偏导、无条件极值和 Lagrange 条件极值'],
      ['multiple-geometry', '多元函数几何应用（数学一）', '方向导数与梯度；空间曲线切线和法平面；曲面切平面和法线；多元函数微分学的几何应用', '完成方向导数/梯度题 1 道及空间曲线或曲面切线法线题 2 道'],
      ['double-integral', '二重积分', '重积分概念与性质；直角坐标和极坐标下的二重积分；积分区域与积分次序转换；面积、体积和简单物理应用', '完成 3 道二重积分计算题，覆盖直角坐标和极坐标，并完成 1 道换序题'],
      ['triple-integral', '三重积分（数学一）', '直角坐标、柱面坐标和球面坐标下的三重积分；积分区域投影与坐标选择；体积和简单物理量计算', '完成 3 道三重积分题，分别练习直角、柱面或球面坐标，并画出积分区域'],
      ['field', '曲线积分与曲面积分（数学一）', '第一类/第二类曲线积分；Green 公式和路径无关；全微分方程原函数；第一类/第二类曲面积分；Gauss 公式、Stokes 公式；散度、旋度及应用', '完成 4 道题，覆盖两类曲线积分、Green 或路径无关、两类曲面积分和 Gauss/Stokes 中至少一种'],
      ['series', '常数项级数与幂级数', '级数敛散及必要条件；几何级数、p 级数；正项和交错级数判别；绝对/条件收敛；幂级数收敛半径、区间、和函数、逐项求导/积分及 Taylor 展开', '完成 5 道题，覆盖正项级数判别、交错级数、幂级数收敛域与求和，并完成 1 道由已知展开式求级数'],
      ['ode', '常微分方程', '可分离变量、齐次、一阶线性、Bernoulli、全微分方程；变量代换；可降阶方程；二阶/高阶常系数线性方程；非齐次方程；Euler 方程及简单应用', '独立完成 5 道方程求解题，覆盖一阶方程、可降阶、二阶常系数齐次/非齐次和 Euler 方程'],
      ['determinants', '行列式', '行列式定义与性质；按行/列展开；特殊行列式计算；行列式与矩阵可逆性的联系', '独立完成 4 道行列式计算题，覆盖性质变形、按行列展开和含参数情形'],
      ['linear', '矩阵', '矩阵运算、转置、方阵幂与乘积行列式；逆矩阵、伴随矩阵；初等变换和初等矩阵；矩阵秩与等价；分块矩阵', '完成 5 道计算题，覆盖求逆/矩阵方程、初等变换求秩和分块矩阵'],
      ['vectors', '向量组、向量空间与线性表示', '线性组合与表示；线性相关/无关；极大线性无关组；向量组等价与秩；向量空间、基、维数、坐标变换；内积、正交化和正交矩阵', '完成 4 道题，覆盖相关性判定、极大无关组/秩、基与坐标或 Schmidt 正交化'],
      ['linear-equations', '线性方程组', '齐次与非齐次方程组；有解判定；解的结构；基础解系；通解；含参数方程组', '完成 4 道题，覆盖有解判定、基础解系、非齐次通解和含参数讨论'],
      ['eigenvalues', '特征值、特征向量与相似对角化', '特征值与特征向量；相似矩阵；矩阵对角化条件；实对称矩阵特征值与正交对角化', '完成 4 道题，覆盖求特征值/特征向量、参数矩阵可对角化判断和实对称矩阵正交对角化'],
      ['quadratic-forms', '二次型', '二次型矩阵表示；合同变换；化标准形与规范形；正定二次型及判定', '完成 3 道题，覆盖正交变换化标准形、配方法/合同变换和正定性判定'],
      ['probability', '随机事件、概率与一维随机变量', '事件关系与运算；条件概率、全概率和 Bayes 公式；独立性与独立重复试验；分布函数；离散/连续分布及常见分布；随机变量函数的分布', '完成 5 道题，覆盖全概率/Bayes、独立事件、一维分布函数、常见分布和随机变量函数分布'],
      ['joint-random-variables', '二维随机变量及其分布', '联合分布、边缘分布和条件分布；离散/连续二维变量；独立性；二维常见分布；两个随机变量函数的分布', '完成 4 道题，覆盖联合/边缘/条件分布、独立性和二维变量函数分布'],
      ['probability-moments', '数学期望、方差与协方差', '数学期望、方差、标准差和矩；随机变量函数的期望；协方差、相关系数及性质；常见分布的数字特征', '完成 4 道题，覆盖函数期望、方差计算、协方差/相关系数和数字特征性质'],
      ['probability-limit-theorems', '大数定律与中心极限定理', 'Chebyshev 不等式；Chebyshev、Bernoulli、Khinchin 大数定律；De Moivre–Laplace 定理；Levy–Lindberg 中心极限定理', '完成 3 道题，判断定理适用条件并计算二项正态近似或独立同分布和的近似概率'],
      ['sampling-distributions', '数理统计基本概念与抽样分布', '总体、样本和统计量；经验分布函数；χ²、t、F 分布；正态总体样本均值、样本方差及其抽样分布', '完成 3 道题，覆盖统计量识别、χ²/t/F 分布关系和正态总体抽样分布'],
      ['statistics', '参数估计', '点估计与估计量；矩估计和最大似然估计；估计量的无偏性、有效性和一致性；区间估计及置信区间', '完成 4 道题，覆盖矩估计、最大似然估计、估计量性质和置信区间'],
      ['hypothesis-testing', '假设检验', '原假设与备择假设；显著性水平与拒绝域；正态总体均值和方差的假设检验；单侧与双侧检验', '完成 3 道检验题，分别覆盖均值检验、方差检验和单侧/双侧检验，并写出假设、统计量、拒绝域与结论'],
      ['difference-equations', '一阶差分方程（数学三）', '差分、差分方程与解；一阶常系数线性差分方程及简单经济应用', '独立求解 3 道一阶常系数线性差分方程，并检验初值条件']
    ],
    '英语': [
      ['vocabulary', '基础词汇与滚动复习', '核心词、熟词僻义、词根词缀和同义替换；新词与间隔复习', '按计划完成新词和复习词，抽查 30 个正确率达到 90%'],
      ['sentences', '长难句拆分与翻译', '句子主干、从句边界、非谓语、插入语、指代和逻辑关系', '独立拆解并翻译 3 句，标出主谓宾、从句和核心修饰关系'],
      ['reading', '阅读理解精读', '题干定位、段落主旨、细节题、推断题、态度题、干扰项和原文依据', '限时完成 1 篇真题，逐题标注原文依据并分析每个错项'],
      ['cloze', '完形填空', '上下文逻辑、词义辨析、固定搭配、语法线索和篇章衔接', '限时完成 1 篇并复盘全部错题的上下文线索'],
      ['new-types', '新题型', '段落排序、标题匹配、七选五/信息匹配及篇章衔接线索', '限时完成 1 篇，说明每个选项与上下文的衔接依据'],
      ['translation', '英译汉', '句子结构重组、从句处理、词义选择、指代还原和中文表达', '限时翻译 2 句，对照参考译文逐句修订并记录 3 处问题'],
      ['writing', '应用文与图表/图画作文', '审题、段落结构、功能句、图表描述、论证展开、语法和拼写检查', '完成 1 篇作文并按内容、结构、语言三项自查']
    ],
    '政治': [
      ['marx-philosophy', '马克思主义基本原理 · 哲学基础', '唯物论、辩证法、认识论和唯物史观的基本范畴及相互关系', '合上资料复述各模块框架，完成对应选择题并订正错项'],
      ['marx-political-economy', '马克思主义基本原理 · 政治经济学', '商品与价值、剩余价值、资本积累、资本循环周转和经济全球化', '画出核心概念关系，完成对应选择题并解释易混概念'],
      ['scientific-socialism', '马克思主义基本原理 · 科学社会主义', '社会主义发展进程、科学社会主义基本原则和共产主义理想', '整理阶段脉络，完成对应选择题并复述关键判断依据'],
      ['mao', '毛泽东思想和中国特色社会主义理论体系', '新民主主义革命、社会主义改造、改革开放理论及中国特色社会主义理论成果', '按专题画理论发展脉络，完成对应选择题并订正错因'],
      ['xi-thought', '习近平新时代中国特色社会主义思想', '总论、分领域战略部署及重要理论创新', '用自己的话复述专题框架，完成对应选择题并标注依据'],
      ['history', '中国近现代史纲要', '近代以来重大历史事件、重要会议、革命道路和历史结论', '整理时间线与因果关系，完成对应选择题并解释易错选项'],
      ['ethics', '思想道德与法治', '理想信念、中国精神、核心价值观、道德规范和法治观念', '整理易混概念，完成对应选择题并用考点解释答案'],
      ['current-affairs', '形势与政策及当代世界经济与政治', '年度重大时政、中国特色大国外交和当代世界重要议题', '按当年资料复述专题要点，完成对应练习并核对时效性']
    ],
    '专业课': [
      ['complexity', '数据结构 1 · 基本概念与算法分析', '数据结构定义；逻辑结构、存储结构和数据运算；算法特性、评价标准；时间复杂度与空间复杂度', '独立分析 4 段循环/递归代码的复杂度，并解释逻辑结构与存储结构的区别'],
      ['lists-1', '数据结构 2 · 线性表', '线性表定义、顺序表与单链表/双链表/循环链表/静态链表；插入、删除、查找等基本操作；遍历、合并、去重、逆置和有序表等线性表应用', '手写顺序表和链表的插入、删除、查找；再独立完成 2 道线性表应用题，写出边界情况和时空复杂度', ['lists-2']],
      ['stacks', '数据结构 3 · 栈、队列、数组与特殊矩阵', '顺序/链式栈和队列；循环队列；栈队列应用；多维数组地址计算；对称、三角、带状和稀疏矩阵压缩存储', '手推栈/循环队列状态变化，完成 1 道数组地址计算和 1 道特殊矩阵压缩存储题'],
      ['trees', '数据结构 4 · 树与二叉树', '树和二叉树概念、性质、存储与遍历；线索二叉树；树/森林遍历及森林与二叉树转换；Huffman 树与编码；堆及应用', '完成二叉树遍历/构造题、树森林转换题、Huffman 或堆题各 1 道并分析复杂度'],
      ['graphs', '数据结构 5 · 图及图算法', '图的基本概念；邻接矩阵、邻接表、十字链表和邻接多重表；DFS/BFS；最小生成树、最短路径、拓扑排序和关键路径', '手推 DFS/BFS，完成最小生成树、最短路径、拓扑/关键路径题中的 3 类'],
      ['search-sort', '数据结构 6 · 查找与字符串模式匹配', '顺序、分块和折半查找；二叉搜索树、平衡二叉树；B 树与 B+ 树；散列表；字符串存储、朴素模式匹配和 KMP；查找效率分析', '手推折半查找和散列冲突处理，完成 BST/平衡树或 B 树操作题，并手推 1 道 KMP 的 next 数组和匹配过程'],
      ['sorting', '数据结构 7 · 排序', '插入、折半插入、冒泡、简单选择、希尔、快速、堆、归并、基数和外部排序；稳定性、空间与时间复杂度', '手推至少 4 种排序过程，对比稳定性和复杂度，并独立完成 1 道排序算法分析题'],
      ['computer-system', '计组 1 · 计算机系统概述', '计算机硬件基本组成与结构；软件/硬件关系；存储程序工作方式；高级语言到机器语言转换；吞吐量、响应时间、时钟周期、主频、CPI 和 CPU 执行时间', '完成 3 道性能指标计算题，并能按取指、译码、执行说明一条指令的基本过程'],
      ['encoding', '计组 2 · 数据表示与运算', '进位计数制与编码；定点数、浮点数和 IEEE 754；补码加减、溢出判断；整数乘除；浮点加减；算术逻辑单元', '独立完成进制/编码、补码运算与溢出、IEEE 754 表示和浮点运算各 1 题'],
      ['memory', '计组 3 · 存储器层次结构', '存储器分类与层次；SRAM、DRAM、Flash；主存芯片、内存条和多模块存储；磁盘与 SSD；Cache 映射/替换/写策略；虚拟存储器、页表和 TLB', '完成主存容量/地址划分、Cache 映射与命中、虚拟地址转换题各 1 道'],
      ['instruction', '计组 4 · 指令系统', '指令格式与操作码；寻址方式和有效地址；数据对齐与大小端；CISC/RISC；编译器、汇编器、链接器；选择、循环和函数调用的机器级表示', '完成寻址方式与有效地址题，并阅读一段简单 C/汇编对应代码说明寄存器和栈帧变化'],
      ['cpu', '计组 5 · CPU、数据通路与流水线', 'CPU 功能结构和指令执行；数据通路；硬布线/微程序控制；异常和中断；流水线实现、结构/数据/控制冒险；超标量、动态流水线；多处理器基本概念', '完成单周期数据通路或控制信号题、流水线时序/冒险题各 1 道，说明异常或中断响应流程'],
      ['io', '计组 6 · 总线与输入/输出系统', '总线组成、性能指标、事务和定时；I/O 接口与端口编址；程序查询、中断驱动和 DMA；中断响应/处理/屏蔽；DMA 控制器与传送过程', '对比三种 I/O 方式，完成 1 道中断过程或 DMA 传送分析题'],
      ['os-basics', '操作系统 1 · 操作系统基础', '操作系统概念、特征、目标和功能；发展与结构；内核态/用户态；系统调用；中断、异常和系统调用的切换过程', '画出用户程序通过系统调用进入内核并返回的过程，完成 3 道概念辨析题'],
      ['process', '操作系统 2 · 进程、线程、调度、同步与死锁', '进程/线程状态与控制、组织和通信；CPU 调度与上下文切换；同步互斥、锁、信号量、条件变量和经典问题；死锁预防、避免、检测和解除', '完成调度算法计算、信号量同步题和死锁/银行家算法题各 1 道，逐步写出状态变化'],
      ['vm', '操作系统 3 · 内存管理与虚拟内存', '逻辑/物理地址；连续分配、分页、分段和段页式；虚拟内存、请求分页、页框分配；页面置换；内存映射文件和性能影响', '完成地址转换题、页面置换题和页框分配题各 1 道，解释缺页处理过程'],
      ['files', '操作系统 4 · 文件管理', '文件属性、inode、操作与保护；逻辑/物理结构；树形目录和目录操作；硬链接/软链接；文件系统内外存结构、空闲空间管理、VFS 和挂载', '完成文件索引/分配方式计算题，并能说明路径查找、打开文件和目录项关系'],
      ['io-os', '操作系统 5 · I/O 管理与外存', '设备与接口；轮询/中断/DMA；I/O 软件层次和应用接口；阻塞/非阻塞；缓冲区、设备分配回收、SPOOLing、驱动接口；磁盘调度和 SSD', '完成磁盘调度或缓冲计算题，比较轮询/中断/DMA，并画出 I/O 软件层次'],
      ['net-basics', '计网 1 · 计算机网络概述', '网络定义、组成、功能、分类和性能指标；分层结构；协议、接口和服务；OSI 与 TCP/IP 参考模型', '画出两种参考模型并完成 2 道性能指标题，说明各层服务与协议的区别'],
      ['physical', '计网 2 · 物理层', '信道、信号、带宽、码元、波特率和速率；Nyquist/Shannon 定理；编码调制；电路/报文/分组交换；数据报/虚电路；传输介质、中继器和集线器', '完成 Nyquist/Shannon 速率计算题及交换方式辨析题各 1 道'],
      ['link', '计网 3 · 数据链路层', '链路层功能与组帧；检错/纠错；停止等待、GBN、SR 和滑动窗口；信道划分、ALOHA、CSMA/CD、CSMA/CA、令牌；以太网、802.11、VLAN、PPP 和交换机', '手推可靠传输窗口或效率题，完成介质访问控制辨析及交换机/VLAN 题各 1 道'],
      ['network', '计网 4 · 网络层', '网络层功能；IPv4 编址、子网划分和 CIDR；ARP、DHCP、ICMP；路由表与路由算法；IPv6；IP 分组和分片；路由器工作原理', '完成子网/CIDR 计算、路由表最长前缀匹配和 IP 分片题各 1 道'],
      ['transport', '计网 5 · 传输层', '端口与复用分用；UDP；TCP 报文段、连接管理和三次握手/四次挥手；可靠传输；流量控制；拥塞控制', '画出 TCP 建连/释放时序，完成序号确认号、窗口或拥塞控制题各 1 道'],
      ['application', '计网 6 · 应用层', 'DNS；FTP；电子邮件 SMTP/POP3/IMAP；WWW、HTTP 与 HTTPS 基础；客户/服务器和应用协议', '按一次网页访问顺序说明 DNS、TCP 和 HTTP 的交互，完成 DNS/HTTP 题各 1 道']
    ]
  },

  data() {
    return WB.state.study || (WB.state.study = {});
  },

  settings() {
    return WB.state.study?.settings || {};
  },

  ensureDefaults() {
    const data = this.data();
    const defaults = {
      startDate: '2026-12-13', lightMinutes: 160,
      mathBook: '武忠祥', majorBook: '王道 408', politicsStart: '2027-07-01',
      dayEnd: '21:00',
      lunchStart: '12:00', lunchEnd: '13:30',
      dinnerStart: '18:00', dinnerEnd: '19:00',
      subjectWeights: {},
      scoreTargets: {}
    };
    data.settings = { ...defaults, ...(data.settings || {}),
      subjectWeights: { ...defaults.subjectWeights, ...(data.settings?.subjectWeights || {}) },
      scoreTargets: { ...defaults.scoreTargets, ...(data.settings?.scoreTargets || {}) }
    };
  },

  unitFor(subject, chapterId, date = WB.today()) {
    if (!chapterId) return null;
    const list = this.chapterUnits(subject, date);
    const hit = list.find(([id, , , , aliases = []]) => id === chapterId || aliases.includes(chapterId))
      || (this.units[subject] || []).find(([id, , , , aliases = []]) => id === chapterId || aliases.includes(chapterId));
    return hit ? { id: hit[0], title: hit[1], scope: hit[2], practice: hit[3] } : null;
  },

  weekStart(date) {
    return WB.addDays(date, 1 - WB.weekday(date));
  },

  isLight(date) {
    const start = this.settings().startDate;
    return Boolean(start && date < start);
  },

  chapterUnits(subject, date = WB.today()) {
    const sub = WB.state.profile?.subjects || {};
    if (subject === '数学' && sub.math && sub.math !== '不考') {
      const mathOneOnly = ['geometry', 'multiple-geometry', 'triple-integral', 'field'];
      const mathTwoExcluded = ['series', 'probability', 'joint-random-variables', 'probability-moments',
        'probability-limit-theorems', 'sampling-distributions', 'statistics', 'hypothesis-testing'];
      const mathThreeOnly = ['difference-equations'];
      const excluded = (sub.math === '数学一' ? [] : mathOneOnly)
        .concat(sub.math === '数学二' ? mathTwoExcluded : [])
        .concat(sub.math === '数学三' ? [] : mathThreeOnly);
      return this.units[subject].filter(([id]) => !excluded.includes(id));
    }
    if (subject === '专业课' && /408/.test(sub.major || '')) return this.units[subject];
    if (subject === '政治') {
      const active = WB.engine.tasks.activeSubjects(WB.engine.tasks.phaseFor(date), date);
      return active.includes('政治') ? this.units[subject] : [];
    }
    return subject === '英语' ? (this.units[subject] || []) : [];
  },

  progress(subject, date = WB.today()) {
    const records = new Map();
    const checks = WB.state.study?.chapterChecks || {};
    const units = this.chapterUnits(subject, date);
    for (const task of WB.state.tasks) {
      if (task.category !== subject || !task.chapterId || !task.done || task.dropped || task.date > date) continue;
      // 仅当任务未标注子阶段（兼容旧记录）或明确为 finish（收尾）时，才计为整章完成
      if (task.chapterStage && task.chapterStage !== 'finish') continue;
      const unit = units.find(([id, , , , aliases = []]) => id === task.chapterId || aliases.includes(task.chapterId));
      if (!unit) continue;
      const previous = records.get(unit[0]);
      if (!previous || task.date < previous.date) records.set(unit[0], { date: task.date, updatedAt: task.updatedAt || 0 });
    }
    return units.map(([id, title, scope, practice, aliases = []]) => {
      const manual = [id, ...aliases].map(key => checks[key]).filter(Boolean)
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];
      const task = records.get(id);
      const doneOn = manual && manual.date <= date && (!task || manual.updatedAt >= task.updatedAt)
        ? (manual.done ? manual.date : '')
        : task?.date || '';
      const stageInfo = this.stageFor(subject, id, date, aliases);
      return { id, title, scope, practice, doneOn, aliases, stage: stageInfo.stage, stageNote: stageInfo.note };
    });
  },

  stageFor(subject, chapterId, date = WB.today(), aliases = []) {
    const stageMap = WB.state.study?.chapterStages || {};
    const manual = [chapterId, ...aliases].map(k => stageMap[k]).filter(Boolean)
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];
    const keys = new Set([chapterId, ...aliases]);
    let highest = -1;
    let latestTaskTs = 0;
    for (const t of WB.state.tasks || []) {
      if (t.category !== subject || !t.done || t.dropped || t.date > date || !keys.has(t.chapterId)) continue;
      const idx = this.stages.indexOf(t.chapterStage);
      if (idx > highest || (idx === highest && (t.updatedAt || 0) > latestTaskTs)) {
        highest = idx;
        latestTaskTs = t.updatedAt || 0;
      }
    }
    if (manual && this.stages.includes(manual.stage)) {
      const manualIdx = this.stages.indexOf(manual.stage);
      // 若手动设置阶段之后又完成了同级或更高阶段的任务，自动推进到下一步
      if (highest >= manualIdx && latestTaskTs >= (manual.updatedAt || 0)) {
        const nextIdx = Math.min(this.stages.length - 1, highest + 1);
        const stage = this.stages[nextIdx];
        return { stage, note: manual.note || '', label: this.stageLabels[stage] };
      }
      return { stage: manual.stage, note: manual.note || '', label: this.stageLabels[manual.stage] };
    }
    const nextIdx = Math.min(this.stages.length - 1, highest + 1);
    const stage = this.stages[Math.max(0, nextIdx)];
    return { stage, note: '', label: this.stageLabels[stage] };
  },

  setChapterStage(chapterId, stage, note = '') {
    if (!chapterId || !this.stages.includes(stage)) return;
    const data = this.data();
    const map = data.chapterStages || (data.chapterStages = {});
    map[chapterId] = { stage, note: String(note || '').trim(), updatedAt: WB.now() };
    WB.markSyncStamp('study');
  },

  stageTaskTitle(subject, label, unit, stage, note) {
    const stageText = this.stageLabels[stage] || '学习';
    const noteSuffix = note ? '（备注：' + note + '）' : '';
    if (stage === 'learn') return `${label} · ${unit.title}（${stageText}）：通读本单元核心概念并理清框架${noteSuffix}`;
    if (stage === 'example') return `${label} · ${unit.title}（${stageText}）：独立重做配套例题与关键推导${noteSuffix}`;
    if (stage === 'finish') return `${label} · ${unit.title}（${stageText}）：复盘本单元错题并独立完成达标检验${noteSuffix}`;
    return `${label} · ${unit.title}（${stageText}）：${unit.practice}${noteSuffix}`;
  },

  // 英语为持续滚动科目：按阶段与每日预算给出可执行配额，不套用一次性章节
  englishPlan(phase, date, minutes) {
    const engName = (WB.state.profile?.subjects?.english) || '英语一';
    const light = this.isLight(date);
    if (light) {
      return `${engName}：复习易忘单词 30 个 + 拆解长难句 1 句`;
    }
    if (phase === '冲刺') {
      return minutes >= 90
        ? `${engName}：真题限时阅读/套卷 + 错题精析 + 作文模板默写 1 篇`
        : `${engName}：真题阅读 2 篇限时练 + 核心词汇维持`;
    }
    if (phase === '强化') {
      return minutes >= 90
        ? `${engName}：背单词 60 个 + 真题阅读精读 1 篇 + 翻译/新题型 1 项`
        : `${engName}：背单词 50 个 + 真题阅读精读 1 篇`;
    }
    // 基础阶段
    if (minutes >= 100) return `${engName}：背单词 60 个 + 长难句拆解 3 句 + 精读短篇/外刊 1 篇`;
    if (minutes >= 60) return `${engName}：背单词 50 个 + 长难句拆解 2 句`;
    return `${engName}：背单词 40 个 + 长难句 1 句`;
  },

  // 近 N 天各科推进与卡壳检测
  recentSummary(targetDate, days = 7) {
    const from = WB.addDays(targetDate, -days);
    const through = WB.addDays(targetDate, -1);
    const active = WB.engine.tasks.activeSubjects(WB.engine.tasks.phaseFor(targetDate), targetDate);
    const bySubject = [];
    for (const subject of active) {
      const list = (WB.state.tasks || []).filter(t => !t.dropped && t.category === subject && t.date >= from && t.date <= through);
      const done = list.filter(t => t.done).length;
      const undone = list.length - done;
      // 统计哪个章节最近连续多次未完成
      const chapterUndone = new Map();
      for (const t of list) {
        if (!t.chapterId || t.done) continue;
        const prev = chapterUndone.get(t.chapterId) || { count: 0, lastDate: '' };
        chapterUndone.set(t.chapterId, { count: prev.count + 1, lastDate: t.date > prev.lastDate ? t.date : prev.lastDate });
      }
      const stuck = [...chapterUndone.entries()]
        .filter(([, info]) => info.count >= 2)
        .sort((a, b) => b[1].count - a[1].count)[0];
      const stuckUnit = stuck ? this.unitFor(subject, stuck[0], targetDate) : null;
      bySubject.push({
        subject, total: list.length, done, undone,
        stuckChapterId: stuck ? stuck[0] : null,
        stuckTitle: stuckUnit ? stuckUnit.title : '',
        stuckDays: stuck ? stuck[1].count : 0
      });
    }
    return { from, through, bySubject };
  },

  // 按考试日期倒推基础/强化阶段单元推进速度
  paceFor(targetDate) {
    const ex = WB.state.profile?.examDate;
    if (!ex) return [];
    const [ey, em, ed] = ex.split('-').map(Number);
    const [ty, tm, td] = targetDate.split('-').map(Number);
    const weeksLeft = Math.max(1, Math.round((new Date(ey, em - 1, ed) - new Date(ty, tm - 1, td)) / (7 * 24 * 3600 * 1000)));
    const phase = WB.engine.tasks.phaseFor(targetDate);
    // 基础阶段目标在考前 ~10 个月（40 周）前完成首轮，强化阶段目标在考前 ~4 个月（16 周）前完成
    const targetWeeks = phase === '基础' ? Math.max(4, weeksLeft - 40)
      : phase === '强化' ? Math.max(4, weeksLeft - 16) : weeksLeft;
    const active = WB.engine.tasks.activeSubjects(phase, targetDate).filter(s => s !== '英语');
    return active.map(subject => {
      const units = this.progress(subject, targetDate);
      if (!units.length) return null;
      const done = units.filter(u => u.doneOn).length;
      const remaining = units.length - done;
      const perWeek = Math.round((remaining / targetWeeks) * 10) / 10;
      const recentDone = units.filter(u => u.doneOn && u.doneOn >= WB.addDays(targetDate, -13)).length;
      const recentPace = Math.round((recentDone / 2) * 10) / 10;
      const status = remaining === 0 ? '已完成' : recentPace >= perWeek * 0.9 ? '节奏正常' : '略落后';
      return { subject, done, total: units.length, remaining, targetWeeks, perWeek, recentPace, status };
    }).filter(Boolean);
  },

  weakPoints(from, through) {
    const counts = new Map();
    for (const [date, log] of Object.entries(WB.state.study?.weakByDate || {})) {
      if (date < from || date > through || !Array.isArray(log)) continue;
      for (const item of new Set(log)) {
        const key = item.replace(/\s+/g, '');
        const previous = counts.get(key);
        if (previous) previous.count++;
        else counts.set(key, { topic: item, count: 1 });
      }
    }
    return [...counts.values()].sort((a, b) => b.count - a.count);
  },

  extra(date, minutes) {
    const recent = this.weakPoints(WB.addDays(date, -6), date);
    const active = WB.engine.tasks.activeSubjects(WB.engine.tasks.phaseFor(date), date);
    const candidate = recent.find(({ topic }) => {
      const subject = this.subjects.find(name => topic.startsWith(name + '：'));
      return !subject || active.includes(subject);
    });
    const focused = WB.getActiveTasks(date).find(t => t.chapterId);
    const subject = candidate && active.find(name => candidate.topic.startsWith(name + '：'));
    const unit = focused && this.chapterUnits(focused.category, date).find(([id]) => id === focused.chapterId);
    const topic = candidate?.topic.replace(/^(数学|英语|政治|专业课)：/, '') || unit?.[1];
    if (topic) return {
      category: subject || focused?.category || '其他',
      title: minutes === 15 ? '重做 1 道「' + topic + '」错题，写出错因' : '重做 2 道「' + topic + '」错题，再做 1 道同类题'
    };
    return {
      category: '英语',
      title: minutes === 15 ? '复习今天标记的 15 个单词，遮住释义自测' : '复习 20 个易忘单词，并重读 2 句错过的长难句'
    };
  },

  weekly(start) {
    const end = WB.addDays(start, 6);
    const through = end < WB.today() ? end : WB.today();
    const tasks = WB.state.tasks.filter(t => !t.dropped && t.date >= start && t.date <= through);
    const done = tasks.filter(t => t.done);
    const rate = tasks.length ? Math.round(done.length * 100 / tasks.length) : null;
    const next = WB.addDays(start, 7);
    const nextEnd = WB.addDays(next, 6);
    const startDate = this.settings().startDate;
    const nextIsLight = startDate ? nextEnd < startDate : this.isLight(next);
    const nextBase = nextIsLight ? this.settings().lightMinutes : (WB.state.profile?.dailyMinutes || 120);
    const previousBudget = WB.state.study?.weekBudgets?.[start] ?? WB.availableMinutes(start);
    const crossesStart = this.isLight(start) !== nextIsLight;
    const proposed = crossesStart || rate === null ? nextBase
      : rate < 70 ? previousBudget - 15 : rate >= 90 ? previousBudget + 15 : previousBudget;
    const minutes = Math.max(60, Math.min(600, proposed));
    return { start, end, through, tasks, done, rate, next, minutes, weak: this.weakPoints(start, through) };
  }
};

