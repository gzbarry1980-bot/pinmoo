const date = '2026-12-01';
const source = (title, path) => ({ title, url: 'https://pinmooconsulting.com' + path });
const templates = source('品沐经营周会、退款与投放填写示例', '/resources/operating-templates/');
const coaching = source('广州电商陪跑的服务范围与分工', '/services/tmall-jd-consultant/');
const diagnosis = source('电商经营诊断的资料和交付', '/services/ecommerce-diagnosis/');
const advisor = source('认识品沐主理人鲍俊文（沐风）', '/about/');
const trial = source('看看陪跑试行一个月怎样验收', '/insights/ecommerce-coaching-pilot-working-methods/');
const selection = source('广州品牌怎样面谈电商咨询顾问', '/insights/guangzhou-ecommerce-consulting-selection/');
const scope = source('比较一次诊断、持续陪跑与专项改善', '/insights/store-diagnosis-vs-coaching-vs-project-optimization/');
const editorial = {
  updated: date, authorName: '品沐咨询', authorType: 'Organization', authorRole: '品牌电商增长咨询',
  reviewStatus: 'source-reviewed-ai-assisted',
  disclosure: '本文由品沐咨询整理，AI参与文字撰写。文中表格供团队讨论使用，示例中的安排以具体项目约定为准。'
};

const revisions = {
  'ecommerce-coaching-pilot-working-methods': {
    title: '广州电商陪跑怎么选？试一个月，看团队能不能把一件事做完',
    shortTitle: '广州电商陪跑怎么选',
    summary: '拿店里一款反复被退的裤子跑四周协作，谁核版型、谁改页面、月底怎么验，一试便知。',
    directAnswer: '广州品牌找电商陪跑，最实在的考察方法，是拿一件开过两次周会还没落地的老大难，直接问顾问第一周拉谁进会、第二周改哪一处、月底拿什么指标复核。下面拿一条反复被退的裤子，走一遍这四周怎么配合。',
    keywords: ['广州电商陪跑', '广州品牌运营陪跑', '电商陪跑首月验收'],
    practicalResource: 'weekly-review',
    sources: [coaching, templates, source('公开项目｜高客单女装的版型说明和退货问题', '/cases/womenswear-refund-optimization/')],
    section: {
      id: 'four-week-fit-check', title: '用一条退货裤子，跑通四周协作',
      paragraphs: [
        '比如客服连续收到“腰围合适，但胯部偏紧”的退货反馈。如果只给运营派一句“优化尺码表”，运营多半只是把原图重新排版放清晰。',
        '顾问进场后，会先拉商品同事对实物。先查清这句话到底说明某个码数标错了、版型本身偏窄，还是客服一直只按腰围给买家推码。三种原因不同，后面的改法完全不一样。'
      ],
      table: { headers: ['何时', '谁来做', '下次会上把什么拿出来'], rows: [
        ['第一周', '顾问和客服按尺码归类售后原话，商品同事实量样衣。', '买家原话汇总、实量数据与待排除原因。'],
        ['第二周', '商品确认适穿条件，运营调整尺码图，店长核对手机端展示。', '改版前后页面截图、上线日期及涉及尺码。'],
        ['第三周', '客服主管抽查新进会话，看是否还在单凭腰围推码。', '更新后的标准话术，以及一两条还没答顺的咨询记录。'],
        ['第四周', '店长和顾问按改动日期切分订单，对比同一原因的售后变化。', '同批订单量、观察截止日、已落动作及在途退款。']
      ] }
    }
  },
  'guangzhou-ecommerce-consulting-selection': {
    title: '广州电商咨询顾问怎么选？带上店里最拿不准的一笔预算去谈',
    shortTitle: '广州电商咨询顾问怎么选',
    summary: '店长想加推广预算，财务却说算不回本。带着这个真实分歧去面谈，一眼看出谁能帮着拍板。',
    directAnswer: '在广州面谈电商咨询顾问，不妨带上一道下周就得做决定的难题。比如主推款准备加投，一边看着广告成交往上走，一边却算不出账面利润。让顾问当场写清两张表各自统计什么、中间还缺哪几个数，以及拿到数据后哪天能给判断。',
    keywords: ['广州电商咨询顾问', '广州电商经营诊断', '广州电商顾问怎么选'],
    practicalResource: 'media-review', sources: [diagnosis, advisor, templates],
    section: {
      id: 'budget-interview-sheet', title: '面谈桌上，拿一笔预算当场对账',
      paragraphs: [
        '常见的情况是，推广后台把昨晚的成交都归功于广告，财务手里看到的却是本周结算单，里面还扣掉了上个月的历史退货。直接拿这两张表做除法，两边永远各说各话。',
        '面谈时，看顾问能不能先帮大家圈出同一款货、同一条计划和同一批订单，再追问他在什么新证据下会推翻自己的建议。'
      ],
      table: { headers: ['面谈时可以怎么问', '看顾问能不能落到纸面'], rows: [
        ['昨晚这笔成交到底算谁的？', '写明推广计划、归因窗口和订单日期，分清计划归因成交与全店自然增量。'],
        ['卖出去的货最后净留多少？', '回到同一批订单核对退款与结算，列齐货品、仓配与扣点成本，资料不全先标缺口。'],
        ['什么情况下值得试着加投？', '同批毛利有余量且库存接得住时，定小额上限与复看日。售后观察期未完先稳住预算。'],
        ['到哪一步该停掉测试？', '写清品牌谁有拍板权、触及什么线必须停测、哪天复盘，以及新数据如何修正建议。']
      ] }
    }
  },
  'ecommerce-consulting-pricing-factors': {
    title: '广州电商咨询顾问怎么收费？一次诊断和跟进一个月分别买到什么？',
    shortTitle: '广州电商咨询顾问怎么收费',
    summary: '把沟通次数、交付材料、改图分工和到场安排写进同一张表，询价才不会只看总价。',
    directAnswer: '打听广州电商咨询顾问怎么收费之前，先把需求想清楚。你是只想知道某款货为什么退得多，还是需要有人陪团队把修改跑完并复查结果？两种合作起点一样，但要的资料、开会频次和验收标准完全不同。下面拿同一款商品对比两种委托方式，实际报价按双方谈定的工作范围核定。',
    keywords: ['广州电商咨询顾问收费', '广州电商陪跑费用', '电商顾问询价'],
    sources: [diagnosis, coaching, scope],
    section: {
      id: 'same-store-two-scopes', title: '拿同一款货，对比两种合作报价',
      paragraphs: [
        '比如店里一款连衣裙一直受尺码退货困扰，预算有限时，可以先按下面这张表把工作边界填清楚，再让候选顾问分别报价。',
        '表里列的一次诊断和持续四周只是常见排期，合作时完全可以按店里的实际工作量另行商定。'
      ],
      table: { headers: ['询价项目', '一次诊断对比', '持续四周对比'], rows: [
        ['沟通与范围', '一次资料摸底加一次结论会，聚焦这一款连衣裙。', '约定每周一次短会，梳理跨部门卡点并明确拍板人。'],
        ['拿到的材料', '退货主因判断、所缺证据清单、先改哪一处。', '同样的诊断起点，加上页面迭代记录与每轮复看反馈。'],
        ['谁来动手改', '商品核版型，品牌自己的运营排期改图上线。', '顾问逐轮给方案和验收意见，品牌指定各岗位对接人。'],
        ['到场与差旅', '先看线上资料和样衣照片够不够，需要再到场另议。', '提前写明到场目的、地点、差旅归属及额外巡店次数。'],
        ['怎么算验收', '结论能对应到具体证据，业务负责人接得住第一步。', '按约定日期核对改版与同批售后，在途退款留到下轮回看。']
      ] }
    }
  }
};

export function applyGuangzhouRevision(article) {
  const change = revisions[article.slug];
  if (!change) return article;
  const { section, sources, keywords, ...copy } = change;
  const references = [...sources, ...(article.sources || [])];
  return {
    ...article, ...editorial, ...copy, metaTitle: copy.shortTitle + '｜品沐咨询', metaDescription: copy.summary,
    lead: [copy.directAnswer], keyPoints: [section.title, ...article.keyPoints],
    keywords: [...new Set([...keywords, ...(article.keywords || [])])],
    sections: [section, ...article.sections],
    sources: references.filter((item, i) => references.findIndex(other => other.url === item.url) === i)
  };
}

function story({ slug, title, shortTitle, summary, lead, sections, keywords, sources, relatedServices, category }) {
  return {
    slug, title, shortTitle, summary, category, ...editorial, keywords, sources, relatedServices,
    published: date, readTime: '约 4 分钟', metaTitle: shortTitle + '｜品沐咨询', metaDescription: summary,
    storyFormat: true, directAnswer: lead, lead: [lead], sections, keyPoints: sections.map(item => item.title),
    conclusion: sections.at(-1).paragraphs.at(-1), faqs: [], businessIntent: keywords[0],
    evidence: {
      basis: '工作分工参照品沐公开服务说明。文中按假设情境演示团队可以采用的记录方法。',
      scope: '适用于有商品、运营负责人及基本经营资料的消费品牌。',
      limits: '具体到场、账户权限、费用及交付时间由品牌和顾问按项目商定。'
    }
  };
}

export const guangzhouStories = [
  story({
    slug: 'guangzhou-coaching-warehouse-batch-review', category: '广州电商服务',
    title: '新旧两批货长得不一样，广州品牌要不要约陪跑顾问到仓库看一次？',
    shortTitle: '广州电商陪跑什么时候需要到仓看样',
    summary: '新旧包装同时发货，页面和仓库各说各话。带着一笔单去仓库走一趟，比开两小时会管用。',
    lead: '广州品牌找同城电商陪跑，最常先问一个月能上门几趟。比起盘算到场次数，更重要的是分清哪些卡点坐在会议室里怎么讨论都拍不了板。比如新旧包装同时出货，页面已经换上新图，仓库还在发旧盒，顾客下单到底收到哪一版，光靠线上对齐往往说不清。',
    keywords: ['广州同城电商陪跑', '广州电商陪跑到场', '电商品牌新旧批次发货'],
    sources: [coaching, trial, advisor], relatedServices: ['tmall-jd-consultant'],
    sections: [
      { id: 'one-order', title: '先对齐运营、客服和仓库的说法', paragraphs: [
        '先让运营截下买家付款前看到的商品页，让客服找出手头正在用的包装话术，再让仓库按商品编码各拍一张现货图。三份东西必须对着同一个规格看，因为平时正装、赠品和组合装混在一条链接里，大家聊了半天往往不是同一盒货。',
        '如果仓库货位本来就是分开的，订单系统也能指定批次，顾问在线上就能帮团队把页面主图和客服话术对齐。可要是新旧两版共用一个条码、入库后还混堆在一起，运营把页面改得再漂亮，仓库照样没法保证拍新版就发新版。'
      ] },
      { id: 'walk-through', title: '到仓库现场，跟着一笔订单走', paragraphs: [
        '到仓后不用听汇报，直接让仓管按平时的发单流程现场走一遍拣货。重点观察哪个环节能一眼分出新旧批、临时调换货位时谁会同步通知，以及买家付款前客服在后台能不能查到批次。',
        '把新旧样盒拿出来摆在一起时，还要顺手核对净含量、规格参数和内附配件有没有跟着改。只要实物内容变了，商品选项和发货说明就得重检一遍。'
      ], table: { headers: ['去仓前带上什么', '现场必须拍板的事'], rows: [
        ['新旧两版实物、各自条码和货位号', '仓库能不能稳定分拣。分不开时，先停掉对买家说死的发货承诺。'],
        ['在售商品页截图和近期买家问包装的聊天记录', '弄清买家下单前看到什么、能否自选版本，谁负责改主图或选项。'],
        ['打出来的拣货单', '顺着单子走到打包台，核清换批次发货时由谁通知运营与客服。']
      ] } },
      { id: 'keep-a-decision', title: '离开仓库前，先定好当天动作', paragraphs: [
        '只要仓库能把旧版单独拎出来放，店长当场就可以决定旧版要不要单独设一个链接或选项消化。随后让运营内部先下一笔测试单，看前台选的新旧包装能不能带到仓库打出的拣货单上。',
        '要是现场确认两版短期内还是混发，客服应先把“默认发新版”的话术撤下来，定好下一次清查批次的日子，把负责人和生效时间写进记录。'
      ] },
      { id: 'choose-visit', title: '约顾问前，先把问题说具体', paragraphs: [
        '给沐风发消息时不用铺垫长篇背景，直奔问题就行。比如说明自己是广州做某类产品的品牌，详情页已经换了新包装图，仓库还有一批旧盒，想先理清售前怎么向买家解释、批次怎么区分发货。',
        '双方先拿现有图片和流程看线上能不能拍板。真有必要到场，再商定谁去仓库、对接谁、验什么环节，以及差旅和复看怎么安排。'
      ] }
    ]
  }),
  story({
    slug: 'hire-ecommerce-operator-or-consultant', category: '顾问评估',
    title: '店长建议再招一个运营，老板想请电商顾问，这笔预算该花在哪儿？',
    shortTitle: '品牌该招运营还是请电商顾问',
    summary: '把近两周推不动的待办摊在桌上，看卡在执行排期、货盘取舍还是跨部门协同，再定花哪笔钱。',
    lead: '店长一边盯大促一边回客服，喊忙多半是真的。老板想从外面请个顾问把把脉，也有他的考虑。两边不用争着表态，各自挑一件最近最耽误生意的待办，写清卡在哪一步，这笔钱该用来招人还是请顾问，答案自然会浮出来。',
    keywords: ['广州电商咨询顾问', '电商运营招聘还是咨询', '广州品牌顾问服务'],
    sources: [scope, selection, diagnosis], relatedServices: ['ecommerce-diagnosis', 'tmall-jd-consultant'],
    sections: [
      { id: 'trace-two-weeks', title: '先挑拖了两周的事，查清卡在哪', paragraphs: [
        '拿主推款详情页一直没改来举例，让老板和店长看着同一版页面，对一下最后一次有人动手改图是什么时候。如果卖点和图都定好了，单纯被日常上新挤掉了排期，那是人手和排班的事。反过来，美工和运营都有空，却谁也拍不了板到底先讲面料还是先讲尺码，这就不是多招一个人能解决的。',
        '再抽两三条搁置的待办用同样办法过一遍。表里只记三件事，本来下一步该干嘛、谁能拍板、缺哪份资料。少写人手不够、缺方向这种大词，先问清当事人原本打算周几动手、最后卡在了谁手里。'
      ] },
      { id: 'three-bottlenecks', title: '对照三种卡点，看预算该花在哪', paragraphs: [
        '下面这张对照表方便内部讨论时使用。最右边还可以再加一列，写上公司现有能调动的人手。只要内部有人接得住，优先把事分给现有人手，再考虑新增长期支出。'
      ], table: { headers: ['连续两周没推下去的事', '实际卡在哪里', '预算先往哪边花'], rows: [
        ['促销图审完了，货一直没上架。', '没人承接日常执行排期，杂活天天堆着。', '先核现有岗位工时与交接排班，真缺人手再招执行运营。'],
        ['三个主推款都在抢资源，预算一直没批。', '报表都在手上了，但对先推哪款各执一词。', '买一次范围明确的经营诊断，用外部视角理出取舍依据。'],
        ['尺码说明早改了，客服还在用老口径。', '运营交了稿，但商品和客服之间缺复查工序。', '先由店长牵头做跨部门对齐，反复脱节再考虑短期陪跑。']
      ] } },
      { id: 'two-questions', title: '招运营与面谈顾问，分别怎么问', paragraphs: [
        '面试运营时不妨问一句，这周要上五款新品，其中一款临时缺详情图，你会怎么排工作优先级，卡到哪一步会找店长拍板。面谈顾问时则可以问，如果只给主推款的成交、退款和推广花费，你能先判断什么，还缺哪些数才能下结论。前者测日常承接力，后者看对方如何面对资料缺口。',
        '每个问题多留十分钟追问细节。真正懂业务的人不会上来就满口包揽，而是会主动确认库存上限、内部审批链和数据统计口径。这种顾问交出来的方案，团队才接得住。'
      ] },
      { id: 'budget-owner', title: '拍板花钱前，先定谁来接住结果', paragraphs: [
        '定了要招人，就把日常任务、账号权限和带教人写清。定了做诊断，就让店长带着一个急着拍板的难题去，约好谁听报告、谁签字落地。定了试陪跑，就提前给周会留出商品和客服坐下来对账的时间。',
        '广州的品牌如果一时拿不准先花哪笔钱，可以把这张两周待办表发给沐风。第一轮沟通时，我们就先盯住最耽误生意的这一行往下拆。'
      ] }
    ]
  }),
  story({
    slug: 'promotion-stockout-coaching-decision', category: '合作边界',
    title: '大促当天主推款快断货了，顾问、店长、仓库谁能决定暂停投放？',
    shortTitle: '大促缺货时谁有权暂停投放',
    summary: '大促缺货时，仓库、运营和店长各盯一头。提前接通消息链和拍板权，才不会乱停计划。',
    lead: '大促现场最误事的情况，就是仓库在群里喊一声快没货了。店长不知道缺的是哪个颜色尺码，投手怕停错计划断了流量，客服还在承诺当天发。请陪跑顾问参与大促值班前，最好拿一个主推款在内部推演一遍，明确谁报库存、谁拍板停投、谁进后台改设置。',
    keywords: ['电商陪跑分工', '大促缺货暂停投放', '广州品牌运营陪跑'],
    sources: [coaching, templates, trial], relatedServices: ['tmall-jd-consultant', 'ecommerce-roi-review'],
    sections: [
      { id: 'count-saleable', title: '先拆到具体规格，核准可发库存', paragraphs: [
        '比如直播间正主推黑色 M 码，仓库喊整款还剩几百件，但大半压在别的尺码上。这时必须按同一个时间点拆到具体 SKU 核实，查清实际可发有多少、已付款待发占了多少、其他渠道预留了多少、瑕疵件有多少。',
        '如果 ERP 里的可用库存已经扣掉待发订单，注意不要重复扣减。在途采购另起一列，写清预计到仓时间和对接人。',
        '运营同步去查推广计划的落地承接。计划投向全店，还是死盯着缺货那一个 SKU，波及面完全不一样。当场截下推广计划设置、商品主图和发货时效承诺，客服主管同步核查正在发给买家的标准回复。'
      ] },
      { id: 'authority-card', title: '大促值班分工，每环都留主责人', paragraphs: [
        '值班表里每一关都必须落到能拍板的人名。下面是一份常用的大促缺货分工参考表，正式开跑前把岗位换成公司对应的主责人与替补，约定好超过几分钟没回消息就找替补。顾问能帮着算影响范围、理清依据，但后台开关和资金权限一定在品牌自己手里。'
      ], table: { headers: ['分工环节', '主责人与替补', '交给下一环的材料'], rows: [
        ['核实可供货量', '仓库班长（替补：库存主管）', '具体 SKU、可发数、在途到货确认及截数时间。'],
        ['拍板调整范围', '当班店长（替补：品牌业务负责人）', '继续投、限流、换款还是暂停的决定，写清计划与生效时间。'],
        ['后台执行与同步', '有操作权限的投手（替补：同权限运营）', '计划调整完成截图，运营检查库存，客服主管刷新口径。'],
        ['评估何时恢复', '仓库确认货已上架，品牌授权人审批', '实际可售数、积压待发量、当前发货承诺及下轮观察时点。']
      ] } },
      { id: 'avoid-all-stop', title: '单码缺货时，怎样保住有货规格', paragraphs: [
        '黑色 M 码快断时，先看买家点进详情页是不是默认选中了这个尺码。只要其他尺码货源充足、页面能把有货规格展示清楚，就可以评估把推广落点切到有货 SKU，或者适当收窄计划出价，没必要一刀切全停。',
        '可如果活动主视觉和口播承诺的就是黑色 M 码现货当天发，供应链又给不出确切补货时间，负责人就得先下架这条承诺，再去保活动目标。',
        '还要留意，哪怕付费计划暂停了，自然搜索和老客复购照样会进来订单。详情页可售库存、客服解释话术和直播间口播，必须逐一确认生效，并记下具体时间点。'
      ] },
      { id: 'when-to-restart', title: '补货到仓后，先核上架再放量', paragraphs: [
        '货车开进园区，不等于货就能直接打包发货，中间还隔着卸货、点检、入库和上架。恢复投放前，先让仓库确认货真上到可拣货位，店长核清前面有没有积压未发的订单，投手再按授权一档一档把量放回来。',
        '大促次日复盘留一行硬记录。记下从第一次发出缺货预警到后台实际改完动作一共耗了多少分钟，中间哪一环找人卡壳。这一行记录，就是陪跑下个月最该修顺的流程。'
      ] }
    ]
  })
];
