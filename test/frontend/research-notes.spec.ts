import { describe, expect, it } from 'vitest'
import { DEFAULT_RESEARCH_NOTES, parseResearchNoteFile } from '@/features/research/default-notes'

describe('Markdown research notes', () => {
  it('loads one note per Markdown file with unique ids', () => {
    expect(DEFAULT_RESEARCH_NOTES).toHaveLength(30)
    expect(new Set(DEFAULT_RESEARCH_NOTES.map((note) => note.id)).size).toBe(30)

    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'dca-us-broad-index-2026-11-21')
    expect(note?.tags).toEqual(['定投', '美股宽基', '长期持有', '市场波动'])
    expect(note?.body).toContain('真正难的从来不是“买什么”，而是“忍住不卖”。')
    expect(note?.body).toContain('![定投美股宽基指数](https://pbs.twimg.com/media/HXoiL7gbMAALzgr?format=jpg&name=large)')
  })

  it('keeps the Nasdaq drawdown note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'nasdaq-20-drawdown-recovery-2026-11-21')
    expect(note?.tags).toEqual(['纳指100', '回撤', '回本', '定投', '熊市'])
    expect(note?.body).toContain('跌20%，需要涨25%才能回本')
    expect(note?.body).toContain('2000年最惨，暴跌82.9%，足足等了15年7个月！')
    expect(note?.body).toContain('![纳指回撤与回本时间](https://pbs.twimg.com/media/HXnVneRbwAEYeWs?format=jpg&name=large)')
    expect(note?.body).not.toContain('x.com')
  })

  it('keeps the US stocks note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'why-us-stocks-2026-11-22')
    expect(note?.tags).toEqual(['美股', '投资选择'])
    expect(note?.body).toContain('为什么要选择美股，这是我见过最好的答案。')
    expect(note?.body).toContain('看着不舒服，但是道理确实正确的。')
    expect(note?.body).toContain('![为什么要选择美股](https://pbs.twimg.com/media/HXsks22aAAArHQy?format=jpg&name=large)')
    expect(note?.body).not.toContain('x.com')
  })

  it('keeps the fund premium post, images and comment summary in one Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'fund-premium-discussion-2026-11-23')
    expect(note?.tags).toEqual(['场内基金', '溢价', '散户', '风险'])
    expect(note?.body).toContain('卧槽尼玛，真特么绝了！溢价46%！！！')
    expect(note?.body).toContain('![场内基金溢价截图 1](https://pbs.twimg.com/media/HXxq8rAaoAAOD68?format=jpg&name=large)')
    expect(note?.body).toContain('![场内基金溢价截图 2](https://pbs.twimg.com/media/HXxftipaUAEPTa3?format=jpg&name=large)')
    expect(note?.body).toContain('## 评论总结')
    expect(note?.body).toContain('溢价从 46% 回到约 40%，仍然很高，风险没有解除。')
    expect(note?.body).not.toContain('## 引用帖子')
    expect(note?.body).not.toContain('\n## 评论\n')
    expect(note?.body).not.toContain('## 主帖')
    expect(note?.body).not.toContain('x.com')
    expect(note?.body).not.toContain('入笔记')
  })

  it('keeps the Nasdaq fee comparison as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'nasdaq-fee-comparison-2026-11-23')
    expect(note?.fundCode).toBe('006479')
    expect(note?.tags).toEqual(['纳指100', 'QQQM', 'QDII', '费率', '复利'])
    expect(note?.body).toContain('QQQM：0.15%')
    expect(note?.body).toContain('广发纳指C：1.20%')
    expect(note?.body).toContain('两者相差约24.55万元。')
    expect(note?.body).toContain('分红预扣税、换汇点差、出入金成本和 QDII 限购')
    expect(note?.body).not.toContain('蓝天云VPN')
    expect(note?.body).not.toContain('x.com')
  })

  it('keeps the Nasdaq channel comparison as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'nasdaq-channel-comparison-2026-11-23')
    expect(note?.tags).toEqual(['纳指100', 'QDII', '南向通', '场内ETF', '合规渠道'])
    expect(note?.body).toContain('几万块小定投 👉 走场外 QDII')
    expect(note?.body).toContain('几十万～300万大资金 👉 走南向通（大湾区）')
    expect(note?.body).toContain('顶着 15%～20% 溢价往里冲')
    expect(note?.body).toContain('#纳指100 #QDII')
    expect(note?.body).not.toContain('x.com')
    expect(note?.body).not.toContain('analytics')
  })

  it('keeps the Hong Kong Nasdaq currency note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'hk-nasdaq-currency-2026-11-24')
    expect(note?.tags).toEqual(['纳指100', '南向通', '币种', '跨境理财', '汇率'])
    expect(note?.body).toContain('港元 +3.39% ｜ 美元 +2.67% ｜ 人民币 -3.73%')
    expect(note?.body).toContain('基金公司内部换汇')
    expect(note?.body).toContain('选 USD 和选 RMB 到底哪个最终到手更多？')
    expect(note?.body).toContain('![币种对比截图 1](https://pbs.twimg.com/media/HX39pWibAAAAZmM?format=jpg&name=large)')
    expect(note?.body).toContain('![币种对比截图 2](https://pbs.twimg.com/media/HX39p3dawAAgU0O?format=jpg&name=large)')
    expect(note?.body).toContain('![币种对比截图 3](https://pbs.twimg.com/media/HX39qToaYAEEhWV?format=jpg&name=large)')
    expect(note?.body).toContain('作者回复“没错”')
    expect(note?.body).not.toContain('x.com')
  })

  it('keeps the Hong Kong S&P 500 currency note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'efunds-hk-sp500-currency-2026-11-25')
    expect(note?.tags).toEqual(['标普500', '易方达香港', '币种', '汇率', '香港基金'])
    expect(note?.body).toContain('港币份额涨 +10.33%、美元涨 +9.40%，人民币份额却只有 +2.71%')
    expect(note?.body).toContain('实际到手是 +2.91% 和 +2.92%')
    expect(note?.body).toContain('底层买的都是同一篮子股票')
    expect(note?.body).toContain('看钱从哪来、回哪去')
    expect(note?.body).toContain('![三种币种份额收益对比](https://pbs.twimg.com/media/HX9hO5kbcAEJO5e?format=jpg&name=large)')
    expect(note?.body).not.toContain('x.com')
    expect(note?.body).not.toContain('analytics')
  })

  it('keeps the dividend ETF comparison as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'dividend-etf-comparison-2026-11-26')
    expect(note?.fundCode).toBe('510880 / 512890 / 515450')
    expect(note?.tags).toEqual(['红利ETF', '510880', '512890', '515450', '高股息'])
    expect(note?.body).toContain('华泰红利ETF（510880）')
    expect(note?.body).toContain('华泰红利低波ETF（512890）')
    expect(note?.body).toContain('南方标普红利低波50ETF（515450）')
    expect(note?.body).toContain('近5年年化 11.19% ｜ 近1年回撤 -10.36%')
    expect(note?.body).toContain('高股息不等于低风险')
    expect(note?.body).toContain('![三只红利ETF对比](https://pbs.twimg.com/media/HX_0zXyboAA2Vds?format=jpg&name=large)')
    expect(note?.body).not.toContain('x.com')
    expect(note?.body).not.toContain('analytics')
  })

  it('keeps the overseas income and CRS note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'overseas-income-crs-2026-11-26')
    expect(note?.tags).toEqual(['美股', 'CRS', '境外所得', '税务', '港卡'])
    expect(note?.body).toContain('没有 CRS 交换，不等于不知道。')
    expect(note?.body).toContain('## 一、美股：香港券商、美国券商、交易所，差在哪')
    expect(note?.body).toContain('## 三、几个流传最广的误解')
    expect(note?.body).toContain('以上是我 2026 年 10 月 25 号整理的')
    expect(note?.body.match(/https:\/\/pbs\.twimg\.com\/media\//g)).toHaveLength(7)
    expect(note?.body).not.toContain('x.com')
    expect(note?.body).not.toContain('analytics')
  })

  it('keeps the USD deposit and FX quota note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'usd-deposit-and-fx-quota-2026-11-27')
    expect(note?.tags).toEqual(['美元理财', '换汇', '5万美元额度', '银行理财', '汇率'])
    expect(note?.body).toContain('2026年度5万美元便利换汇额度即将清零')
    expect(note?.body).toContain('年化在3.2%左右')
    expect(note?.body).toContain('它是非保本，也不保证收益的')
    expect(note?.body).toContain('（我不具备金融执业资格，非投资建议）')
    expect(note?.body).toContain('## 补充')
    expect(note?.body.match(/https:\/\/pbs\.twimg\.com\/media\//g)).toHaveLength(4)
    expect(note?.body).not.toContain('x.com')
  })

  it('keeps the US stock extended hours note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'us-stock-extended-hours-2026-12-07')
    expect(note?.tags).toEqual(['美股', '盘前盘后', '隔夜交易', '流动性', '价差'])
    expect(note?.body).toContain('美股不是只有晚上才能交易')
    expect(note?.body).toContain('盘前盘后的价格，不一定代表真正的市场共识。')
    expect(note?.body).toContain('![美股交易时段与流动性对比](https://pbs.twimg.com/media/HY53MhZaUAAve_b?format=png&name=medium)')
    expect(note?.body).not.toContain('x.com')
  })

  it('keeps the modified DCA note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'modified-dca-2026-12-12')
    expect(note?.tags).toEqual(['定投', '美股宽基', '止盈', '加仓', '再平衡'])
    expect(note?.body).toContain('## 错误的几个说法')
    expect(note?.body).toContain('## 正确的')
    expect(note?.body).toContain('“越跌越加倍”在真正的大熊市里极易弹尽粮绝')
    expect(note?.body).toContain('每年一次“股债比例再平衡”')
    expect(note?.body).toContain('把90%精力花在提高场外赚钱能力和持续投入上')
  })

  it('keeps the Hong Kong account dormancy note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'hk-account-dormancy-2026-12-11')
    expect(note?.tags).toEqual(['香港账户', '港户', '休眠', '冻结', '激活'])
    expect(note?.body).toContain('90%的人都是跟风办理')
    expect(note?.body).toContain('港户长期闲置的话，会被冻结、销户的哦！')
    expect(note?.body).toContain('港户进入休眠之后如何重新激活的方法')
    expect(note?.body).not.toContain('小猫')
    expect(note?.body.match(/https:\/\/pbs\.twimg\.com\/media\//g)).toHaveLength(3)
    expect(note?.body).not.toContain('x.com')
  })

  it('keeps the US stock DCA truth note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'us-stock-dca-truth-2026-12-11')
    expect(note?.tags).toEqual(['美股定投', '定投', '微笑曲线', '再平衡', '宽基'])
    expect(note?.body).toContain('## 错误的几个认识')
    expect(note?.body).toContain('## 正确的')
    expect(note?.body).toContain('真正劝退人的是后期的“钝化效应”')
    expect(note?.body).toContain('画出来的不是微笑曲线，是滑梯曲线')
    expect(note?.body).toContain('用现金和债基接住20%以上的大回撤')
    expect(note?.body).toContain('自动定投防得了懒，防不了手贱。')
    expect(note?.body).toContain('刚好急用钱割在地板上。')
  })

  it('keeps the A-share global assets note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'a-share-global-assets-2026-12-12')
    expect(note?.tags).toEqual(['A股', 'ETF', '标普500', '纳指100', '黄金', '溢价'])
    expect(note?.body).toContain('## 1. 标普500（美股核心底仓）')
    expect(note?.body).toContain('## 6. 黄金（抗通胀压舱石）')
    expect(note?.body).toContain('## 7. 下单前的 4 条防割铁律')
    expect(note?.body).toContain('千万别把 159509（纳指科技）当普通纳指买')
    expect(note?.body).toContain('不占外汇额度、无限购、几乎没场内溢价')
    expect(note?.body).toContain('千万别在起跑线上把利润送给溢价和费率')
  })

  it('keeps the active fund style drift note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'active-fund-style-drift-2026-12-14')
    expect(note?.tags).toEqual(['指数基金', '主动基金', '海外科技', '投资范围', '基金经理'])
    expect(note?.body).toContain('最烦的就是基金经理擅自改变投资方向')
    expect(note?.body).toContain('结果发现里面配置了大量A股和港股')
    expect(note?.body).toContain('但我现在更喜欢投资范围明确的产品')
    expect(note?.body).toContain('基金经理没必要替我决定看好哪个国家')
  })

  it('keeps the high dividend reality note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'high-dividend-reality-2026-12-17')
    expect(note?.tags).toEqual(['高股息', '分红', '收息策略', '复利', '股息税'])
    expect(note?.body).toContain('## 盯着高分红做美梦的')
    expect(note?.body).toContain('## 算清底账才懂的现实')
    expect(note?.body).toContain('异常高的股息率很多是“跌出来的陷阱”')
    expect(note?.body).toContain('除息那天股价会同步扣掉分红金额')
    expect(note?.body).toContain('别为了芝麻点分红丢了增长的大西瓜')
  })

  it('keeps the Southbound Nasdaq fee switch note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'southbound-nasdaq-fee-switch-2026-12-17')
    expect(note?.tags).toEqual(['南向通', '纳指100', '费率', '换仓', '香港基金'])
    expect(note?.body).toContain('华夏纳指100（A类）：全年经常性开支 0.30%')
    expect(note?.body).toContain('易方达香港纳指100（A类）：全年经常性开支 1.50%')
    expect(note?.body).toContain('南方东英纳指100（A类）：全年经常性开支 2.13%')
    expect(note?.body).toContain('怎么做到“零踏空”切换')
    expect(note?.body).toContain('一定要认准 1,000 元起投的【A类累积份额（0.30%）】')
    expect(note?.body.match(/https:\/\/pbs\.twimg\.com\/media\//g)).toHaveLength(2)
    expect(note?.body).not.toContain('x.com')
  })

  it('keeps the Morgan Nasdaq one-yuan limit note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'morgan-nasdaq-limit-one-yuan-2026-12-17')
    expect(note?.fundCode).toBe('019172')
    expect(note?.tags).toEqual(['纳指100', 'QDII', '限购', '摩根', '定投'])
    expect(note?.body).toContain('摩根纳斯达克100指数（QDII）A（019172）')
    expect(note?.body).toContain('每天定投1块钱，一年按250个交易日算，最多投入250元。')
    expect(note?.body).toContain('建议您先实现长寿自由。')
    expect(note?.body.match(/https:\/\/pbs\.twimg\.com\/media\//g)).toHaveLength(2)
    expect(note?.body).not.toContain('x.com')
  })

  it('keeps the ZhongAn VISA card consumption note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'zhongan-visa-card-consumption-2026-12-17')
    expect(note?.tags).toEqual(['众安银行', 'VISA', '微信香港钱包', 'AlipayHK', '货币转换费'])
    expect(note?.body).toContain('## 1、绑定内地支付宝')
    expect(note?.body).toContain('## 3、绑 AlipayHK')
    expect(note?.body).toContain('每月首3,000港币免手续费，超出部分收2.5%')
    expect(note?.body).toContain('未HKID实名年额度25,000港币')
    expect(note?.body).toContain('微信会收取2.5%的手续费')
    expect(note?.body).toContain('![众安VISA卡消费方式对比](https://pbs.twimg.com/media/HZs_Nu6aEAA9tgT?format=jpg&name=large)')
    expect(note?.body).not.toContain('x.com')
  })

  it('keeps the ZhongAn Alipay remittance note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'za-bank-alipay-remittance-2026-12-17')
    expect(note?.tags).toEqual(['众安银行', 'ZA Bank', 'Wise', '支付宝', '跨境汇款'])
    expect(note?.body).toContain('汇 2000 港币居然要扣 170 港币代理行费用')
    expect(note?.body).toContain('走众安内置的 Wise 通道，手续费直接降到 50 多港币')
    expect(note?.body).toContain('右上角才会自动从「SWIFT 全球」变成「Wise 极速」')
    expect(note?.body).toContain('大概 2.5%~3%')
    expect(note?.body.match(/https:\/\/pbs\.twimg\.com\/media\//g)).toHaveLength(2)
    expect(note?.body).not.toContain('x.com')
  })

  it('keeps the A-share US ETF eight-picks note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'a-share-us-etf-eight-2026-11-08')
    expect(note?.tags).toEqual(['A股', '场内ETF', '纳指100', '标普500', '道琼斯', '溢价'])
    expect(note?.body).toContain('国泰纳指100（513100）—— 中国版 QQQ（流动性之王）')
    expect(note?.body).toContain('景顺纳指科技（159509）')
    expect(note?.body).toContain('博时标普500（513500）')
    expect(note?.body).toContain('鹏华道琼斯（513400）')
    expect(note?.body).toContain('底仓拿住 513500，进攻在 159501 / 159696 / 159509 里挑溢价率最低的买')
  })

  it('keeps the Nasdaq crash playbook note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'nasdaq-crash-playbook-2026-11-08')
    expect(note?.tags).toEqual(['纳指', 'VIX', '回调', '财报', '关键信号'])
    expect(note?.body).toContain('过去单日暴跌超6%，总共只出现29次')
    expect(note?.body).toContain('跌完20天之后，80%概率会反弹，60天后平均涨9个点')
    expect(note?.body).toContain('站稳30883，才算行情走强；跌破26630，直接转弱走熊')
    expect(note?.body).toContain('## 11 月下旬三种走势剧本')
    expect(note?.body).toContain('![纳指暴跌与关键信号](https://pbs.twimg.com/media/HWjxZqaaAAAMXRA?format=jpg&name=large)')
    expect(note?.body).not.toContain('x.com')
  })

  it('keeps the Morgan QDII purchase limits note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'morgan-qdii-purchase-limits-2026-12-20')
    expect(note?.tags).toEqual(['QDII', '摩根', '标普500', '纳指100', '限购'])
    expect(note?.body).toContain('12 月 18 日起旗下多只 QDII 基金大面积“关闸”')
    expect(note?.body).toContain('A 类代销渠道被砍到每天限额 1 元')
    expect(note?.body).toContain('一天最多也只能买 100 块')
    expect(note?.body).toContain('![摩根QDII基金限购公告](https://pbs.twimg.com/media/HZ9QzlgagAEHcbA?format=jpg&name=large)')
    expect(note?.body).not.toContain('x.com')
  })

  it('keeps the premium institutional subscription fee note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'premium-institutional-subscription-fee-2026-12-20')
    expect(note?.tags).toEqual(['场内溢价', '机构', '申购费', '易方达', 'QDII'])
    expect(note?.body).toContain('部分机构可以通过基金公司直销按净值申购，没有场内溢价。')
    expect(note?.body).toContain('普通投资者标准费率是1.2%，特定机构仅需0.12%')
    expect(note?.body).toContain('机构买了在里面溢价 20% 以上卖给你')
    expect(note?.body).toContain('![易方达申购费率说明](https://pbs.twimg.com/media/HZ9urQTbUAAYAsN?format=jpg&name=large)')
    expect(note?.body).not.toContain('x.com')
  })

  it('keeps the Nasdaq A vs C class note as a standalone Markdown file', () => {
    const note = DEFAULT_RESEARCH_NOTES.find((item) => item.id === 'nasdaq-a-vs-c-class-2026-12-23')
    expect(note?.tags).toEqual(['纳指', 'A类', 'C类', '销售服务费', '基金费率'])
    expect(note?.body).toContain('A类申购费0.12%，C类每年额外收取0.4%的销售服务费')
    expect(note?.body).toContain('A类最终约672万，C类约625万。')
    expect(note?.body).toContain('差了将近47万元。')
    expect(note?.body).toContain('![A类与C类长期成本对比](https://pbs.twimg.com/media/HaGSkXxagAEIiw3?format=jpg&name=large)')
    expect(note?.body).not.toContain('x.com')
  })

  it('parses frontmatter and keeps the Markdown body intact', () => {
    const note = parseResearchNoteFile(`---
id: sample
title: 示例笔记
fundCode: 270042
tags: 纳指, 限购
createdAt: 2026-11-21T00:00:00+08:00
updatedAt: 2026-11-21T01:00:00+08:00
---

# 示例

正文`)

    expect(note).toEqual({
      id: 'sample',
      title: '示例笔记',
      fundCode: '270042',
      tags: ['纳指', '限购'],
      createdAt: '2026-11-21T00:00:00+08:00',
      updatedAt: '2026-11-21T01:00:00+08:00',
      body: '# 示例\n\n正文',
    })
  })

  it('rejects notes without required frontmatter fields', () => {
    expect(() => parseResearchNoteFile(`---
id: sample
---

正文`)).toThrow('title')
  })
})
