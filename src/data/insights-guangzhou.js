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
    summary: '拿店里一款反复被退的裤子，走一遍四周的工作。看谁核版型、谁改页面，以及下次周会究竟查哪批订单。',
    directAnswer: '如果你在广州找电商陪跑，可以把店里连续两次周会都没有解决的一件事交给候选顾问。请对方说清第一周需要谁参加、第二周哪处会改、到月底拿什么判断要不要继续。下面这条裤子的故事是工作示例。',
    keywords: ['广州电商陪跑', '广州品牌运营陪跑', '电商陪跑首月验收'],
    practicalResource: 'weekly-review',
    sources: [coaching, templates, source('公开项目｜高客单女装的版型说明和退货问题', '/cases/womenswear-refund-optimization/')],
    section: {
      id: 'four-week-fit-check', title: '同一条裤子，四次周会分别解决什么？',
      paragraphs: ['假设客服连续收到“腰围合适，胯部紧”的反馈。只给运营派一句“优化尺码表”，他很可能会把原图放大。顾问要先找商品同事确认，这句话究竟指某个尺码标错了、这款裤型本身偏窄，还是客服一直按腰围推荐。三种原因对应三种不同改法。'],
      table: { headers: ['何时', '谁来做', '下次会上把什么拿出来'], rows: [
        ['第一周', '顾问和客服将同款售后原话按尺码归组，商品同事实量样衣。', '一条原话、一份实量记录、尚未证实的原因。'],
        ['第二周', '商品负责人确认适穿条件，运营改对应尺码图，店长核对移动端。', '页面前后版本、上线日和涉及尺码。'],
        ['第三周', '客服主管抽看新会话，检查是否仍只按腰围建议尺码。', '用过的新答复和仍答不清的一例，隐去个人信息。'],
        ['第四周', '店长和顾问按页面变更日分开订单，核对相同原因的售后。', '同批订单数、观察截止日、已完成动作及尚待回看的退款。']
      ] }
    }
  },
  'guangzhou-ecommerce-consulting-selection': {
    title: '广州电商咨询顾问怎么选？带上店里最拿不准的一笔预算去谈',
    shortTitle: '广州电商咨询顾问怎么选',
    summary: '店长拿出推广报表，财务拿出结算单，两个人对加预算意见相反。带着这个分歧面谈，可以看出谁能帮你做判断。',
    directAnswer: '在广州找电商咨询顾问，可以先问一个下周就要决定的问题。比如主推款准备加预算，店长看见推广成交在涨，财务却说这款留不下钱。请顾问在纸上写出两份表各自回答了什么、还差哪个数字、哪一天能给你建议。',
    keywords: ['广州电商咨询顾问', '广州电商经营诊断', '广州电商顾问怎么选'],
    practicalResource: 'media-review', sources: [diagnosis, advisor, templates],
    section: {
      id: 'budget-interview-sheet', title: '面谈桌上放一张纸，记录什么会让顾问改变判断',
      paragraphs: ['举个例子。计划后台把昨晚的成交归给广告，财务看到的却是本周结算，里面还扣了上个月的退货。直接拿两张表相除，双方会一直争下去。先请顾问圈出同一款、同一计划、同一批订单，再追问他愿意依据什么调整原建议。'],
      table: { headers: ['面谈时问', '请对方留下的记录'], rows: [
        ['昨晚的成交是从哪里算起的？', '记推广计划、归因窗口、订单日期，区分计划归因成交与全店新增成交。'],
        ['卖出的货最后留下多少？', '回到原订单批次核退款和结算；再列货品成本、履约及平台费用。资料未齐时先列缺项。'],
        ['什么情况值得试加？', '若同批贡献有余量且库存允许，约定小额测试上限与复看日；若售后窗口未走完，维持现状并补数。'],
        ['谁能结束测试？', '店长记下品牌授权人、停测条件和复看日期。顾问写明哪条新证据会推翻建议。']
      ] }
    }
  },
  'ecommerce-consulting-pricing-factors': {
    title: '广州电商咨询顾问怎么收费？一次诊断和跟进一个月分别买到什么？',
    shortTitle: '广州电商咨询顾问怎么收费',
    summary: '用同一家店、同一款商品比较两份委托。把面谈、交付、修改、复看和到场安排填在一张表上，再向顾问询价。',
    directAnswer: '要问广州电商咨询顾问怎么收费，可以先写下一句需求：“我希望知道这款商品为什么退得多，还是希望有人陪团队把修改做完？”两种委托起点相同，但资料、会议和验收方式不同。以下用同一款商品作询价示意，报价以双方确认的工作范围为准。',
    keywords: ['广州电商咨询顾问收费', '广州电商陪跑费用', '电商顾问询价'],
    sources: [diagnosis, coaching, scope],
    section: {
      id: 'same-store-two-scopes', title: '同一家店，让两位顾问按这张表报价',
      paragraphs: ['假设一款连衣裙持续遇到尺码退货，你需要先定一个预算。把下面的空白条件补齐，再请候选方分别报价。这里的一次和四周用于举例，各方可以按实际工作量另定次数。'],
      table: { headers: ['询价项目', '一次诊断示例', '持续四周示例'], rows: [
        ['沟通与范围', '一次资料沟通，一次结论会，只看这款连衣裙。', '约定每周一次短会，记录跨部门卡点及谁来拍板。'],
        ['拿到的材料', '重点原因、所缺证据、先改哪一处。', '同一份起点判断，另附页面改动记录和每轮反馈。'],
        ['由谁动手', '商品同事核版型，品牌运营排改版。', '顾问逐次提建议，品牌指定商品、运营、客服负责人。'],
        ['到场及额外开支', '先确认照片与资料够不够，需要现场另议。', '逐次列现场目的、地点、交通费用归属与额外审核次数。'],
        ['怎样验收', '结论能指向具体证据，负责人接得到第一项动作。', '按约定日期核对改动与同批售后，未成熟的退款留到下一观察期。']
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
    summary: '同款换了包装，页面已经换图，仓库还在发旧盒。先问清楚是哪一道工序决定顾客最终拿到哪一盒。',
    lead: '广州品牌找同城电商陪跑，很容易先问“一个月能来几次”。有件事更值得先说清：哪一个决定，大家坐在会议室里做不了？以新旧包装同时出货为例，如果各方连顾客会收到哪一版都说不准，这时到仓看一笔订单怎么走，就比开一场进度会有用。',
    keywords: ['广州同城电商陪跑', '广州电商陪跑到场', '电商品牌新旧批次发货'],
    sources: [coaching, trial, advisor], relatedServices: ['tmall-jd-consultant'],
    sections: [
      { id: 'one-order', title: '先让三个人分别描述同一笔订单', paragraphs: [
        '让运营截下买家付款前看到的商品页，让客服找出当时使用的包装说明，让仓库按商品编码各拍一张现货照片。三份资料要对应同一规格。正装、赠品和组合装同框出现，很容易让大家以为讨论的是同一件货。',
        '如果货位已分开，订单也能指定批次，顾问可以在线帮团队把页面图和客服口径对齐。若两版共用一个条码、入库后混放，运营即使改对了图，也无法兑现“下单一定发新版”。'
      ] },
      { id: 'walk-through', title: '值得到场的时候，只跟一笔订单走', paragraphs: [
        '请仓库按平常做法演示一次拣货。顾问在现场要问的是哪个环节第一次能看清批次，临时换货位时谁会知道，客服在付款前能查到什么。带样时把新旧两版同时摆出来，核对净含量、规格或配件有没有一起改变。若内容不同，就要重新检查商品选项和发货说明。'
      ], table: { headers: ['会前带什么', '现场要定下的事'], rows: [
        ['两版实物、各自条码和货位', '仓库能否稳定分拣；不能分时，记录哪种承诺暂时无法履行。'],
        ['当前商品页和一条脱敏询问', '顾客下单前看到什么、能选择什么，谁负责修改图片或选项。'],
        ['一份隐去买家信息的拣货单', '沿着订单找到包装工位，复核换批后谁通知运营、谁同步客服。']
      ] } },
      { id: 'keep-a-decision', title: '离开仓库前，落实一个当天能查的动作', paragraphs: [
        '比如仓库能把旧版单独存放，店长就可以决定旧版是否单列销售，并让运营用一次内部流程演示验证前台选项能否传到拣货单。如果现场只能确认两版仍在混发，客服就先撤掉只发新版的答复，再安排下一次批次复查。请在记录上写下负责人和生效时间。'
      ] },
      { id: 'choose-visit', title: '约见面前，先说清希望解开什么疑问', paragraphs: [
        '给沐风的第一条消息可以很短：“我们在广州做某类产品，页面已经用新盒，仓库还有旧盒，我想确认现在能怎样向买家说明。”先看现有图片和流程能否作判断；若有必要，再商定谁到场、见谁、验什么，以及差旅和后续复看的范围。'
      ] }
    ]
  }),
  story({
    slug: 'hire-ecommerce-operator-or-consultant', category: '顾问评估',
    title: '店长建议再招一个运营，老板想请电商顾问，这笔预算该花在哪儿？',
    shortTitle: '品牌该招运营还是请电商顾问',
    summary: '把最近两周搁置的事摊开。卡在上架、卡在取舍、卡在跨部门配合，需要用的钱和人都不一样。',
    lead: '如果店长一边盯活动一边回客服消息，他说忙，通常是真的。老板想请人从外面看一眼，也有道理。两个人可以先各挑一件最耽误生意的待办，把它停在哪一步写下来。看到具体的那一步，招聘预算和顾问预算就容易讨论了。',
    keywords: ['广州电商咨询顾问', '电商运营招聘还是咨询', '广州品牌顾问服务'],
    sources: [scope, selection, diagnosis], relatedServices: ['ecommerce-diagnosis', 'tmall-jd-consultant'],
    sections: [
      { id: 'trace-two-weeks', title: '从两周前的一条待办问起', paragraphs: [
        '假设店长和老板都提到“主推款详情页一直没改”。请两人看着同一版页面，说出最后一次有人动手的日期。卖点和图片都定了，只是活动上新挤走了排期，是一种情况。大家有时间做图，却没人能决定该先讲面料还是先讲尺码，是另一种。',
        '再抽两三条待办重复一次。表里只写本应发生的下一步、谁可以决定、缺哪份资料。写上“忙”或“缺策略”之前，先让当事人说出本来打算在周几做什么。'
      ] },
      { id: 'three-bottlenecks', title: '三行待办，看出三种用钱方式', paragraphs: [
        '下面是一张讨论用的示例。可以在最右边再加一列，写下品牌内部能调动的人。若现有人选已经能接住，就应先把任务交给他，再讨论长期支出。'
      ], table: { headers: ['连续两周没做完的事', '停在哪里', '先考虑的投入'], rows: [
        ['促销图已审完，商品迟迟没上架。', '排期没人承接，上架工作每天都在累积。', '核实际工时、交接与排班，持续缺人再补执行岗位。'],
        ['三个主推款都要资源，预算一直没批。', '报表齐了，大家对哪个款值得先投意见不同。', '买一次限定范围的经营诊断，要求留下取舍依据。'],
        ['尺码说明改了，客服仍用旧说法。', '运营已交稿，商品与客服之间缺一个复看动作。', '由店长先组织一次复盘；卡点反复出现，再评估短期陪跑。']
      ] } },
      { id: 'two-questions', title: '面试运营和面谈顾问，各带一个问题', paragraphs: [
        '面试运营可以问：“这周要上五款，其中一款临时缺图，你怎样排工作，什么时候请店长决定？”面谈顾问可以问：“如果我只给你主推款的成交、退款和计划花费，你能判断什么，还要补什么？”前者能看出日常承接能力，后者能看出对方怎样处理证据不足。',
        '每个问题都留十分钟让对方追问。愿意确认库存限制、内部审批和数据窗口的人，给出的工作范围通常更容易拿回公司执行。'
      ] },
      { id: 'budget-owner', title: '签约或发岗位前，让一个人接住结果', paragraphs: [
        '决定招聘，给新同事明确日常任务、权限和交接人。决定做诊断，让店长带一个必须做的决策去，约好谁听结论、谁批动作。决定试陪跑，先给周会留出商品和客服都能到的时间。广州的品牌如想先听外部判断，可以带这张两周待办表找沐风，第一轮先讨论最耽误生意的那一行。'
      ] }
    ]
  }),
  story({
    slug: 'promotion-stockout-coaching-decision', category: '合作边界',
    title: '大促当天主推款快断货了，顾问、店长、仓库谁能决定暂停投放？',
    shortTitle: '大促缺货时谁有权暂停投放',
    summary: '仓库看到现货，运营看到订单，店长盯着活动目标。把三个人的信息接起来，才能判断该继续投、调整广告商品，还是暂时收量。',
    lead: '最容易耽误处理的一句话是“仓库说快没货了”。店长不知道缺的是哪个颜色，投手怕停错计划，客服还在答应当天发货。请电商陪跑顾问参加大促之前，先用一个主推款演练一次，写清楚谁报数、谁拍板、谁实际上线修改。',
    keywords: ['电商陪跑分工', '大促缺货暂停投放', '广州品牌运营陪跑'],
    sources: [coaching, templates, trial], relatedServices: ['tmall-jd-consultant', 'ecommerce-roi-review'],
    sections: [
      { id: 'count-saleable', title: '先问缺哪个规格，已经许给了谁', paragraphs: [
        '假设直播还在讲黑色中码，仓库说整款有货，但大部分是其他尺码。先按同一时点和规格核实可发量、已占用订单、其他渠道预留和瑕疵件。系统的“可用库存”若已经扣过订单，就不要再扣一次。采购在途另写预计到仓日和确认人。',
        '运营接着查广告实际指向哪里。广告落在全店和只落在缺货规格，影响范围完全不同。先截下广告、商品页和发货时效，客服同步核对正在使用的答复。'
      ] },
      { id: 'authority-card', title: '值班表要留一个能作决定的名字', paragraphs: [
        '下面是一份模拟授权表。演练时把岗位换成品牌实际授权的人，并约好第一联系人超过约定时间未回应时找谁。顾问可以分析影响、记录依据，能操作账户的人必须由品牌事先明确。'
      ], table: { headers: ['环节', '主责与替补（示例）', '交给下一位的材料'], rows: [
        ['确认供货', '仓库班长，替补为库存主管。', '规格、可发量、在途确认单及数据时点。'],
        ['决定调整范围', '当班店长，替补为品牌指定负责人。', '继续、限量、换款或暂停的决定，涉及广告计划和生效时间。'],
        ['执行并同步', '获授权投手，替补为已获同范围授权的运营。', '实际改动回执；运营核页面，客服主管更新答复。'],
        ['判断能否恢复', '仓库确认到货，品牌授权人批准。', '实际可售量、订单积压、当前承诺和下一次观察时间。']
      ] } },
      { id: 'avoid-all-stop', title: '能否只动受影响的那一部分？', paragraphs: [
        '黑色中码缺货时，先看顾客点进来是否默认选中这一码。若其他规格确有货，页面能够清楚展示选择，就可评估调整广告落点或降低相关计划的投入。若广告承诺的正是当日发货的黑色中码，又没有可靠补货信息，负责人应先处理那条承诺，再谈活动目标。',
        '暂停广告后，店铺自然成交仍可能产生订单。页面库存、客服答复、直播口播要有人逐项复查，记录何时生效。'
      ] },
      { id: 'when-to-restart', title: '恢复前，仓库和投手再对一次表', paragraphs: [
        '货车到园区和货品已经可拣，中间还差收货、质检和上架。让仓库先给可发确认，店长核已积压的订单，投手再按授权逐步恢复。次日周会留一行记录，从第一次预警到实际调整用了多久，哪一个决定曾经找不到人。这一行就是下次陪跑要改的流程。'
      ] }
    ]
  })
];
