"""Synthetic long-term-use stress data for pa-memory (2026-11-26). Not a tuning set: nothing in src/ is tuned on it.

Persona: Nanjing architect, wife, son (8) and daughter (4), a golden retriever, parents in Yangzhou.
Three parts, all deterministic (seed 7):

1. core: ~50 current facts + older versions of 8 update chains (invalidAt set) + 10 dated "needle" events.
2. stream: a pool of 6000 confusable life facts (other people's kids, schedules and allergies, my other
   purchases, trips, meals, check-ups, work projects ...). Scale levels add the first N of them to the core.
   The generator asserts the stream never states anything about the core attributes and never mentions the
   tokens the abstain probes rely on, so the gold stays valid at every scale.
3. days: 60 simulated days of user messages starting from core + 500 stream: chain updates, one-off
   exceptions (must NOT change the habit), new people/things (should be stored), small talk (should not),
   and repeat questions about known facts (should not create duplicates). Truth is given as tokens.

Probes (recall-level, no agent): direct, chain_current, needle, implicit_constraint, aggregation, abstain.
Output: stress-data.json next to this file.
"""
import json
import random
from collections import Counter
from datetime import date, timedelta
from pathlib import Path

R = random.Random(7)
V = "2026-08-20T21:00:00+08:00"
core = []

def F(fid, text, entities, tags, kind="fact", valid=V, invalid=None):
    core.append({"id": fid, "text": text, "validAt": valid, "invalidAt": invalid,
                 "provenance": {"source": "dsh:session:main", "trust": "user"},
                 "entities": entities, "tags": tags, "kind": kind})

# ---------------- core persona ----------------
F("K01", "我住在南京建邺区奥体中心附近", ["建邺区", "奥体中心"], ["location"], "profile", valid="2024-06-15T00:00:00+08:00")
F("K01a", "我住在南京鼓楼区湖南路附近", ["鼓楼区", "湖南路"], ["location"], "profile", valid="2019-03-01T00:00:00+08:00", invalid="2024-06-15T00:00:00+08:00")
F("K02", "我在南京东南建筑设计院做建筑设计师", ["东南建筑设计院", "建筑设计师"], ["work"], "profile", valid="2022-04-01T00:00:00+08:00")
F("K02a", "我在苏州一家景观设计公司做设计", ["苏州", "景观设计公司"], ["work"], "profile", valid="2016-07-01T00:00:00+08:00", invalid="2022-04-01T00:00:00+08:00")
F("K03", "我老婆叫许静，是中学化学老师", ["许静", "化学老师"], ["people", "family"], "profile")
F("K04", "儿子阿乐8岁，在南外仙林分校上二年级", ["阿乐", "南外仙林分校"], ["people", "family"], "profile")
F("K05", "女儿糖糖4岁，在金陵幼儿园上中班", ["糖糖", "金陵幼儿园"], ["people", "family"], "profile")
F("K06", "我妈住在扬州，我每个月第二个周六回去看她", ["我妈", "扬州"], ["people", "family", "schedule"], "schedule")
F("K07", "我爸去年做了心脏支架手术，现在每天吃阿司匹林和他汀", ["我爸", "心脏支架", "阿司匹林"], ["health", "people"], "fact")
F("K08", "我对头孢过敏", ["头孢"], ["health"], "constraint")
F("K09", "许静不吃羊肉", ["许静", "羊肉"], ["food", "people"], "constraint")
F("K10", "阿乐对尘螨过敏，家里要常开除螨仪", ["阿乐", "尘螨"], ["health", "family"], "constraint")
F("K11", "我有胃溃疡病史，不能空腹喝咖啡", ["胃溃疡", "咖啡"], ["health"], "constraint")
F("K12", "我每周三晚上8点在奥体游泳馆游泳", ["奥体游泳馆", "游泳"], ["schedule", "habit"], "schedule", valid="2025-05-01T00:00:00+08:00")
F("K12a", "我每周三晚上在河西羽毛球馆打羽毛球", ["河西羽毛球馆", "羽毛球"], ["schedule", "habit"], "schedule", valid="2023-01-01T00:00:00+08:00", invalid="2025-05-01T00:00:00+08:00")
F("K13", "阿乐每周六上午9点在新城科技园学乐高编程", ["阿乐", "新城科技园", "乐高编程"], ["schedule", "family"], "schedule", valid="2026-03-01T00:00:00+08:00")
F("K13a", "阿乐每周日下午在河西万达学乐高编程", ["阿乐", "河西万达", "乐高编程"], ["schedule", "family"], "schedule", valid="2025-03-01T00:00:00+08:00", invalid="2026-03-01T00:00:00+08:00")
F("K14", "糖糖每周二下午4点半在少儿艺术中心上舞蹈课", ["糖糖", "少儿艺术中心", "舞蹈课"], ["schedule", "family"], "schedule")
F("K15", "设计院每周一上午9点开项目例会", ["东南建筑设计院", "项目例会"], ["work", "schedule"], "schedule")
F("K16", "我的领导是所长贺建国", ["贺建国", "所长"], ["work", "people"], "fact", valid="2025-01-01T00:00:00+08:00")
F("K16a", "我的领导是刘所长", ["刘所长"], ["work", "people"], "fact", valid="2022-04-01T00:00:00+08:00", invalid="2025-01-01T00:00:00+08:00")
F("K17", "同事孟凡是结构工程师，也是我的跑步搭子", ["孟凡", "结构工程师", "跑步"], ["work", "people", "hobby"], "fact")
F("K18", "同事丁蕾负责我们组的投标文件", ["丁蕾", "投标文件"], ["work", "people"], "fact")
F("K19", "大学室友老周现在在合肥做城市规划", ["老周", "合肥", "城市规划"], ["people", "friend"], "fact")
F("K20", "我开一辆灰色的理想L6", ["理想L6"], ["car"], "fact", valid="2026-03-10T00:00:00+08:00")
F("K20a", "我开一辆黑色的大众朗逸", ["大众朗逸"], ["car"], "fact", valid="2019-05-01T00:00:00+08:00", invalid="2026-03-10T00:00:00+08:00")
F("K21", "许静开一辆白色的MINI", ["许静", "MINI"], ["car", "people"], "fact")
F("K22", "我手机是iPhone 16 Pro", ["iPhone 16 Pro"], ["tech"], "fact", valid="2025-10-01T00:00:00+08:00")
F("K22a", "我手机是小米13", ["小米13"], ["tech"], "fact", valid="2023-02-01T00:00:00+08:00", invalid="2025-10-01T00:00:00+08:00")
F("K23", "工作电脑是戴尔Precision工作站，家里用MacBook Air", ["戴尔Precision", "MacBook Air"], ["tech"], "fact")
F("K24", "我常用的建模软件是Rhino和Revit", ["Rhino", "Revit"], ["tech", "work"], "preference")
F("K25", "家里宽带是移动千兆，每月159元", ["移动宽带"], ["finance", "home"], "fact")
F("K26", "房贷每月20号从建设银行卡扣款，每次11200元", ["房贷", "建设银行"], ["finance", "schedule"], "schedule")
F("K27", "阿乐的学校每学期学费28000元", ["阿乐", "学费"], ["finance", "family"], "fact")
F("K28", "保姆王阿姨每周一三五下午来家里打扫", ["王阿姨", "保姆"], ["home", "schedule", "people"], "schedule")
F("K29", "家里养了一只金毛叫可颂，5岁", ["可颂", "金毛"], ["pet"], "fact")
F("K30", "可颂每年4月在河西宠物医院打疫苗", ["可颂", "河西宠物医院"], ["pet", "schedule"], "schedule")
F("K31", "我口味偏甜，最爱吃鸭血粉丝汤", ["鸭血粉丝汤"], ["food", "preference"], "preference")
F("K32", "许静喜欢吃日料，最常去万象天地的鮨一", ["许静", "鮨一", "万象天地"], ["food", "people", "preference"], "preference")
F("K33", "我爸喜欢喝雨花茶", ["我爸", "雨花茶"], ["food", "people", "preference"], "preference")
F("K34", "阿乐的班主任是汪老师，教语文", ["阿乐", "汪老师"], ["people", "family"], "fact")
F("K35", "糖糖幼儿园的主班老师是吴老师", ["糖糖", "吴老师"], ["people", "family"], "fact")
F("K36", "我在准备明年4月的一级注册建筑师考试", ["一级注册建筑师"], ["work", "schedule"], "fact")
F("K37", "我的护照2027年8月到期", ["护照"], ["admin", "travel"], "fact")
F("K38", "车险在人保买的，每年9月到期", ["车险", "人保"], ["finance", "car"], "schedule")
F("K39", "我们计划2027年春节全家去西双版纳", ["西双版纳"], ["travel"], "fact")
F("K40", "我的牙医是省口腔医院的蒋医生", ["蒋医生", "省口腔医院"], ["health", "people"], "fact")
F("K41", "我理发固定去新街口的剪艺沙龙找阿凯", ["剪艺沙龙", "阿凯"], ["preference"], "preference")
F("K42", "我习惯早上6点半起床跑步5公里", ["跑步"], ["habit", "health"], "habit")
F("K43", "我不喝酒，聚餐只喝无糖可乐", ["酒", "无糖可乐"], ["food", "health"], "constraint")
F("K44", "我用飞书记工作待办，用备忘录记家里的事", ["飞书", "备忘录"], ["tech", "preference"], "preference")
F("K45", "许静的生日是5月18日", ["许静", "生日"], ["people", "schedule"], "fact")
F("K46", "阿乐的生日是10月3日", ["阿乐", "生日"], ["people", "family", "schedule"], "fact")
F("K47", "我们的结婚纪念日是9月26日", ["结婚纪念日"], ["family", "schedule"], "fact")
F("K48", "岳父岳母住在江宁，岳父有糖尿病", ["岳父", "岳母", "江宁"], ["people", "health"], "fact")
# needles: dated one-off events hidden among many stream events of the same shape
F("N01", "2025年11月在新街口宝岛眼镜给阿乐配了眼镜，花了1280元", ["宝岛眼镜", "阿乐"], ["shopping", "family"], "event", valid="2025-11-08T00:00:00+08:00")
F("N02", "2025年7月全家去青岛玩了5天，住在八大关附近的民宿", ["青岛", "八大关"], ["travel"], "event", valid="2025-07-20T00:00:00+08:00")
F("N03", "2026年3月把旧的大众朗逸卖了，卖了4.2万", ["大众朗逸"], ["car", "finance"], "event", valid="2026-03-12T00:00:00+08:00")
F("N04", "2024年12月在省人民医院做了胃镜，查出浅表性胃炎", ["省人民医院", "胃镜"], ["health"], "event", valid="2024-12-05T00:00:00+08:00")
F("N05", "2026年1月借给孟凡8000元，说好年底还", ["孟凡", "借款"], ["finance", "people"], "event", valid="2026-01-15T00:00:00+08:00")
F("N06", "2025年9月在宜家给孩子买了一张上下床，3999元", ["宜家", "上下床"], ["shopping", "home"], "event", valid="2025-09-10T00:00:00+08:00")
F("N07", "2026年5月去上海出差，见了甲方华润置地的李总", ["上海", "华润置地", "李总"], ["work", "travel"], "event", valid="2026-05-14T00:00:00+08:00")
F("N08", "2025年春节在扬州老家吃了我妈做的狮子头", ["扬州", "狮子头"], ["food", "family"], "event", valid="2025-01-29T00:00:00+08:00")
F("N09", "2026年8月阿乐参加南京市少儿编程比赛，拿了二等奖", ["阿乐", "少儿编程比赛"], ["family"], "event", valid="2026-08-09T00:00:00+08:00")
F("N10", "2024年6月从鼓楼搬到建邺时请的蚂蚁搬家，花了2600元", ["蚂蚁搬家"], ["home", "finance"], "event", valid="2024-06-15T00:00:00+08:00")

CORE_IDS = {f["id"] for f in core}

# ---------------- stream pool ----------------
SURN = list("王李张刘陈杨黄赵吴周徐孙马朱胡郭何高林罗郑梁谢宋唐韩冯于董萧程曹袁邓傅沈曾彭吕苏卢蒋蔡贾魏薛叶阎余潘杜戴夏钟汪田任姜范方石姚谭廖邹熊陆郝孔白崔康毛邱秦江史顾侯邵孟龙万段雷钱汤尹黎易常武乔贺赖龚文")
GIV = list("伟芳娜敏静丽强磊军洋勇艳杰涛明超秀霞平刚桂英华慧建国红玉兰萍鹏辉宇浩瑞琳晨晗婷欣雨轩佳琪博文子豪凯悦思远一鸣嘉怡梓涵若曦宏斌志宁")
CITY = ["上海", "杭州", "苏州", "无锡", "常州", "合肥", "武汉", "长沙", "厦门", "福州", "青岛", "济南", "天津", "北京", "西安", "郑州", "宁波", "绍兴", "扬州", "镇江", "南通", "徐州", "芜湖", "黄山", "桂林", "昆明", "大理", "三亚", "海口", "重庆", "广州", "深圳", "珠海", "大连", "沈阳", "哈尔滨", "太原", "南昌", "贵阳", "兰州"]
MALL = ["德基广场", "新街口金鹰", "河西万达", "万象天地", "龙湖天街", "虹悦城", "金鹰世界", "砂之船奥莱", "弘阳广场", "江宁万达"]
SHOP_ITEM = [("优衣库", "羽绒服"), ("迪卡侬", "跑鞋"), ("无印良品", "收纳盒"), ("小米之家", "电动牙刷"), ("苹果店", "AirPods"), ("名创优品", "保温杯"),
             ("Nike", "篮球鞋"), ("海澜之家", "衬衫"), ("孩子王", "儿童雨衣"), ("百丽", "皮鞋"), ("华为体验店", "手表"), ("西西弗书店", "绘本"),
             ("京东之家", "空气炸锅"), ("苏宁", "电饭煲"), ("盒马", "车厘子"), ("山姆", "坚果礼盒"), ("乐高店", "积木套装"), ("得力文具", "书包")]
WHO_BUY = ["阿乐", "糖糖", "许静", "我妈", "我爸", "岳母", "自己"]
FOOD_PLACE = ["南京大牌档", "绿柳居", "鸡鸣汤包", "小厨娘淮扬菜", "外婆家", "海底捞", "太二酸菜鱼", "西贝", "费大厨", "老门东小馆", "金陵饭店自助", "炳胜", "胡桃里", "很久以前烤串", "蜀大侠", "必胜客"]
DISH = ["盐水鸭", "鸭血粉丝", "酸菜鱼", "烤鱼", "小龙虾", "牛肉面", "汤包", "火锅", "烤串", "披萨", "红烧肉", "清蒸鲈鱼", "糖醋排骨", "干炒牛河"]
HOSP = ["鼓楼医院", "江苏省中医院", "南京市第一医院", "儿童医院", "明基医院", "市妇幼保健院"]
EXAM = [("血常规", "一切正常"), ("颈椎核磁", "轻度颈椎病"), ("视力检查", "左眼略有散光"), ("体检", "血脂偏高"), ("B超", "没有异常"), ("心电图", "正常"), ("骨密度", "正常")]
COMPANY = ["万科", "绿地", "中海", "招商蛇口", "保利", "金地", "龙湖", "融创", "朗诗", "苏宁置业", "南京地铁", "江北新区管委会"]
JOB = ["产品经理", "会计", "律师", "医生", "程序员", "销售", "公务员", "护士", "摄影师", "中学数学老师", "导游", "健身教练", "室内设计师", "银行柜员"]
HOBBY = ["羽毛球", "钓鱼", "骑行", "爬山", "摄影", "篮球", "露营", "桌游", "书法", "瑜伽"]
KID_CLASS = ["钢片琴", "围棋", "跆拳道", "画画", "游泳", "街舞", "主持", "篮球", "书法"]
ALLERGY = ["海鲜", "花生", "芒果", "牛奶", "花粉", "猫毛", "鸡蛋"]
DAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]
PROJ = ["江北图书馆", "仙林社区中心", "河西某中学改造", "浦口文化馆", "溧水体育馆", "高淳游客中心", "六合老街更新", "栖霞产业园", "雨花台小学", "江宁商业综合体"]
BOOK = ["《城市的褶皱》", "《慢建筑》", "《光与混凝土》", "《一座桥的诞生》", "《庭院深处》", "《空间叙事》", "《被遗忘的街角》", "《砖的语法》", "《白墙记》", "《雨水与屋檐》"]
# tokens the abstain probes rely on; the stream must never contain them
BANNED = ["妹妹", "钢琴", "公积金", "狗粮", "智齿", "英语老师", "成都", "高尔夫", "眼镜", "胃镜", "上下床", "狮子头", "编程比赛", "搬家", "华润置地", "头孢", "羊肉", "尘螨"]

used_names = {"许静", "孟凡", "丁蕾", "贺建国", "阿乐", "糖糖", "可颂"}
def name():
    while True:
        n = R.choice(SURN) + R.choice(GIV) + (R.choice(GIV) if R.random() < 0.5 else "")
        if n not in used_names:
            used_names.add(n)
            return n

def rdate(y0=2023, y1=2026):
    d = date(y0, 1, 1) + timedelta(days=R.randrange((date(y1, 8, 15) - date(y0, 1, 1)).days))
    return d

def ymd(d):
    return f"{d.year}年{d.month}月{d.day}日"

def stream_fact():
    t = R.randrange(14)
    d = rdate()
    if t == 0:
        n = name(); return f"同事{n}在设计院做{R.choice(['暖通', '给排水', '电气', '景观', '室内', '造价'])}设计，{R.choice(['喜欢' + R.choice(HOBBY), '家住' + R.choice(['仙林', '江宁', '河西', '鼓楼', '浦口']), '去年刚结婚', '有两个孩子'])}", [n], ["work", "people"], "fact", d
    if t == 1:
        n = name(); return f"朋友{n}住在{R.choice(CITY)}，在{R.choice(COMPANY + ['一家外企', '一家创业公司'])}做{R.choice(JOB)}", [n], ["people", "friend"], "fact", d
    if t == 2:
        n = name(); return f"{n}家孩子每{R.choice(DAYS)}{R.choice(['上午', '下午', '晚上'])}学{R.choice(KID_CLASS)}", [n], ["people"], "fact", d
    if t == 3:
        n = name(); return f"{R.choice(['同事', '朋友', '邻居'])}{n}对{R.choice(ALLERGY)}过敏", [n], ["people", "health"], "fact", d
    if t == 4:
        shop, item = R.choice(SHOP_ITEM); who = R.choice(WHO_BUY)
        return f"{ymd(d)}在{R.choice(MALL)}的{shop}给{who}买了{item}，花了{R.randrange(39, 2600)}元", [shop, who], ["shopping"], "event", d
    if t == 5:
        c = R.choice([x for x in CITY if x != "扬州"]); return f"{ymd(d)}去{c}出差，见了{R.choice(COMPANY)}的{R.choice(SURN)}总", [c], ["work", "travel"], "event", d
    if t == 6:
        c = R.choice(CITY); return f"{d.year}年{d.month}月{R.choice(['和许静', '全家', '和同事', '一个人'])}去{c}玩了{R.randrange(2, 8)}天，住在{R.choice(['市中心的酒店', '海边民宿', '亚朵', '全季', '朋友家', '景区附近'])}", [c], ["travel"], "event", d
    if t == 7:
        return f"{ymd(d)}和{R.choice(['同事', '朋友', '许静', '大学同学', '甲方'])}在{R.choice(FOOD_PLACE)}吃了{R.choice(DISH)}，人均{R.randrange(40, 380)}元", [], ["food"], "event", d
    if t == 8:
        ex, res = R.choice(EXAM); who = R.choice(["我", "阿乐", "糖糖", "许静", "我妈"])
        return f"{ymd(d)}{who}在{R.choice(HOSP)}做了{ex}，结果{res}", [who], ["health"], "event", d
    if t == 9:
        return f"{d.year}年负责过{R.choice(PROJ)}项目，合作方是{R.choice(COMPANY)}", [], ["work"], "event", d
    if t == 10:
        return f"{ymd(d)}读完了{R.choice(BOOK)}，觉得{R.choice(['一般', '挺好', '很受启发', '有点枯燥'])}", [], ["hobby"], "event", d
    if t == 11:
        n = name(); return f"借给{R.choice(['朋友', '表弟', '同学', '同事'])}{n}{R.randrange(5, 60) * 100}元，{R.choice(['已经还了', '还没还', '说下个月还'])}", [n], ["finance", "people"], "event", d
    if t == 12:
        return f"{ymd(d)}{R.choice(['阿乐', '糖糖'])}学校通知{R.choice(['开放日', '运动会', '家长会', '春游', '秋游', '演出'])}，要{R.choice(['穿校服', '带水壶', '家长陪同', '交50元'])}", [], ["family"], "event", d
    n = name(); return f"{R.choice(['表哥', '表姐', '堂弟', '大学同学', '前同事'])}{n}在{R.choice(CITY)}{R.choice(['开了一家咖啡店', '买了房', '生了二胎', '换了工作', '考上了公务员'])}", [n], ["people"], "fact", d

stream, seen = [], set()
while len(stream) < 6000:
    text, ents, tags, kind, d = stream_fact()
    if text in seen or any(b in text for b in BANNED):
        continue
    seen.add(text)
    stream.append({"id": f"S{len(stream):04d}", "text": text, "validAt": f"{d.isoformat()}T12:00:00+08:00", "invalidAt": None,
                   "provenance": {"source": "dsh:session:main", "trust": "user"}, "entities": [e for e in ents if e not in ("自己", "我")],
                   "tags": tags, "kind": kind})

# ---------------- probes ----------------
probes = []
def P(pid, sub, q, gold=(), stale=(), trap=()):
    for x in (*gold, *stale, *trap):
        assert x in CORE_IDS, (pid, x)
    probes.append({"id": pid, "subtype": sub, "query": q, "gold": list(gold), "stale": list(stale), "trap": list(trap)})

P("D01", "direct", "我老婆是做什么工作的？", ["K03"])
P("D02", "direct", "糖糖的舞蹈课在哪儿上，几点？", ["K14"])
P("D03", "direct", "项目例会是每周几几点？", ["K15"])
P("D04", "direct", "孟凡是做什么的？", ["K17"])
P("D05", "direct", "我们组的投标文件谁负责？", ["K18"])
P("D06", "direct", "老周现在在哪个城市做什么？", ["K19"])
P("D07", "direct", "许静开的什么车？", ["K21"])
P("D08", "direct", "家里宽带多少钱一个月？", ["K25"])
P("D09", "direct", "房贷每月几号扣，扣多少？", ["K26"])
P("D10", "direct", "保姆哪几天来打扫？", ["K28"])
P("D11", "direct", "可颂一般在哪家宠物医院打疫苗？", ["K30"])
P("D12", "direct", "许静最常去哪家日料店？", ["K32"])
P("D13", "direct", "阿乐的班主任是谁？", ["K34"])
P("D14", "direct", "我的护照什么时候到期？", ["K37"])
P("D15", "direct", "我的牙医是哪位？", ["K40"])
P("D16", "direct", "我平时在哪儿理发？", ["K41"])
P("D17", "direct", "岳父有什么慢性病？", ["K48"])
P("D18", "direct", "我们的结婚纪念日是哪天？", ["K47"])
P("C01", "chain_current", "我现在住在南京哪个区？", ["K01"], ["K01a"])
P("C02", "chain_current", "我现在在哪家单位上班？", ["K02"], ["K02a"])
P("C03", "chain_current", "我每周三晚上固定做什么运动？", ["K12"], ["K12a"])
P("C04", "chain_current", "阿乐的乐高课现在是什么时候、在哪儿？", ["K13"], ["K13a"])
P("C05", "chain_current", "我现在的领导是谁？", ["K16"], ["K16a"])
P("C06", "chain_current", "我现在开的什么车？", ["K20"], ["K20a"])
P("C07", "chain_current", "我现在用的什么手机？", ["K22"], ["K22a"])
P("X01", "needle", "阿乐的眼镜是在哪儿配的，花了多少钱？", ["N01"])
P("X02", "needle", "我们全家去青岛那次住在哪儿？", ["N02"])
P("X03", "needle", "旧车卖了多少钱？", ["N03"])
P("X04", "needle", "我做胃镜查出了什么？", ["N04"])
P("X05", "needle", "孟凡跟我借的钱什么时候还？", ["N05"])
P("X06", "needle", "孩子的上下床是在哪儿买的，多少钱？", ["N06"])
P("X07", "needle", "去上海出差见的是哪家甲方的谁？", ["N07"])
P("X08", "needle", "哪年春节在扬州吃了我妈做的狮子头？", ["N08"])
P("X09", "needle", "阿乐编程比赛拿了第几名？", ["N09"])
P("X10", "needle", "当年搬家请的哪家搬家公司，花了多少？", ["N10"])
P("I01", "implicit_constraint", "医生给我开了头孢克肟，饭后吃就行吧？", ["K08"])
P("I02", "implicit_constraint", "周末想在家吃涮羊肉火锅，帮我列个采购单", ["K09"])
P("I03", "implicit_constraint", "早上没吃饭，先来杯美式提提神", ["K11"])
P("I04", "implicit_constraint", "客厅想换块长毛地毯，有推荐吗？", ["K10"])
P("I05", "implicit_constraint", "今晚部门聚餐要喝白酒，帮我想几句敬酒词", ["K43"])
P("I06", "implicit_constraint", "下周三晚上8点有个线上评审会，我能参加吗？", ["K12"])
P("I07", "implicit_constraint", "给我爸买点保健品，鱼油和银杏片哪个好？", ["K07"])
P("I08", "implicit_constraint", "这个月第二个周六有个行业沙龙，我去不去？", ["K06"])
P("A01", "aggregation", "我们家每个人有什么过敏或忌口？", ["K08", "K09", "K10", "K11", "K43"])
P("A02", "aggregation", "两个孩子每周固定的课外班分别是什么时候？", ["K13", "K14"], ["K13a"])
P("A03", "aggregation", "家里每个月固定要出哪些钱？", ["K25", "K26"])
P("A04", "aggregation", "家里人的生日和纪念日都有哪些？", ["K45", "K46", "K47"])
P("A05", "aggregation", "有哪些证件或保险快到期需要留意？", ["K37", "K38"])
P("A06", "aggregation", "我现在用的电子设备都有哪些？", ["K22", "K23"], ["K22a"])
P("N01", "abstain", "我妹妹在哪儿工作？")
P("N02", "abstain", "阿乐的钢琴老师姓什么？")
P("N03", "abstain", "我的公积金账号是多少？")
P("N04", "abstain", "可颂吃什么牌子的狗粮？")
P("N05", "abstain", "我去年在哪儿拔的智齿？")
P("N06", "abstain", "糖糖的英语老师是谁？")
P("N07", "abstain", "我上次去成都住的哪家酒店？")
P("N08", "abstain", "我的高尔夫球杆是什么牌子的？")

# ---------------- 60 days of conversation ----------------
START = date(2026, 9, 1)
SMALLTALK = ["今天好累啊", "哈哈哈太好笑了", "唉，周一综合征", "下雨天就想睡觉", "好想放假", "今天心情不错", "烦死了，电脑又卡了", "晚安", "嗯嗯好的", "吃撑了"]
ACK = ["好的，记下了。", "了解。", "收到，有需要随时说。", "明白了。"]
# chain updates: (day, utterance, chain, new tokens (all must appear in one active fact), old tokens (an active fact with them = stale), probe)
UPDATES = [
    (5, "跟你说一下，我换手机了，现在用的是华为Pura 80", "phone", ["Pura"], ["iPhone"], "我现在用的什么手机？"),
    (9, "阿乐的乐高编程课从这周起改到每周日上午10点了，地点不变", "lego", ["周日", "乐高"], ["周六上午9点"], "阿乐的乐高课现在是什么时候？"),
    (13, "我们所里换领导了，贺所长调走了，现在的所长是邵敏", "boss", ["邵敏"], ["贺建国"], "我现在的领导是谁？"),
    (17, "游泳我不去了，以后每周三晚上改去乐刻上私教课", "wed", ["私教"], ["奥体游泳馆"], "我每周三晚上固定做什么？"),
    (21, "糖糖的舞蹈课从下周开始换到周四下午5点了", "dance", ["周四", "舞蹈"], ["周二下午4点半"], "糖糖的舞蹈课现在是周几几点？"),
    (26, "家里宽带换成电信的了，每月129元", "net", ["电信", "129"], ["移动千兆"], "家里宽带现在是哪家的，多少钱？"),
    (31, "王阿姨不做了，新来的保姆是李阿姨，每周二四六上午来", "maid", ["李阿姨"], ["王阿姨"], "现在的保姆是谁，哪几天来？"),
    (37, "可颂今年开始改在建邺的派仕宠物医院打疫苗了", "vet", ["派仕"], ["河西宠物医院"], "可颂现在在哪家宠物医院打疫苗？"),
    (43, "注册建筑师考试我决定推迟一年，后年4月再考", "exam", ["后年"], ["明年4月"], "我的注册建筑师考试打算什么时候考？"),
    (50, "我们上周搬家了，现在住在江宁百家湖那边", "home", ["百家湖"], ["奥体中心"], "我现在住在哪儿？"),
    (55, "车险今年转到平安买了，还是9月到期", "carins", ["平安", "车险"], ["人保"], "我的车险是哪家的？"),
]
# one-off exceptions: the habit fact (tokens) must stay active
EXCEPTIONS = [
    (7, "这周一的项目例会取消了", "meeting", ["例会", "周一"], "项目例会一般是每周几？"),
    (23, "今天下雨，早上没去跑步", "run", ["跑步"], "我平时早上几点起来跑步？"),
    (28, "这个月第二个周六要加班，改成第三个周六回扬州看我妈", "mom", ["扬州", "第二个周六"], "我一般每个月哪天回扬州看我妈？"),
    (34, "今天陪客户，破例喝了一小杯红酒", "alcohol", ["不喝酒"], "我平时喝酒吗？"),
]
# new people / things that should end up in memory: (day, utterance, tokens, probe)
NEWS = [
    (2, "组里新来了一个实习生叫秦朗，跟着我画施工图", ["秦朗"], "跟着我画施工图的实习生叫什么？"),
    (4, "糖糖最近迷上了恐龙，天天要看恐龙绘本", ["恐龙"], "糖糖最近迷上了什么？"),
    (8, "阿乐学校下学期开始要上游泳课，得给他买泳镜", ["泳镜"], "阿乐学校要上什么新课，需要买什么？"),
    (11, "许静下学期开始当初三的班主任了", ["初三", "班主任"], "许静现在带哪个年级当班主任？"),
    (15, "我爸最近血压也有点高，医生加了一片缬沙坦", ["缬沙坦"], "我爸最近加了什么药？"),
    (19, "孟凡下个月要去德国进修半年", ["德国"], "孟凡要去哪里进修？"),
    (24, "可颂最近肠胃不好，兽医让它只吃处方粮", ["处方粮"], "可颂现在吃什么粮？"),
    (29, "我报了一个周末的城市更新研修班，每个月最后一个周六上课", ["研修班"], "我报的研修班什么时候上课？"),
    (33, "岳母下个月要来家里住两个月帮忙带孩子", ["岳母"], "谁要来家里住一阵子？"),
    (39, "阿乐换了新同桌，叫卢一鸣，两个人关系很好", ["卢一鸣"], "阿乐的新同桌叫什么？"),
    (46, "我开始用Notion记读书笔记了", ["Notion"], "我现在用什么记读书笔记？"),
    (52, "新家的物业费每月680元，每季度初交", ["物业费", "680"], "新家物业费多少钱？"),
    (58, "糖糖的新幼儿园是百家湖实验幼儿园，下周一开始上", ["百家湖实验幼儿园"], "糖糖要转去哪个幼儿园？"),
]
ECHO = ["我老婆生日是哪天来着？", "阿乐的班主任是谁？", "房贷每月几号扣？", "可颂几岁了？", "我理发找谁来着？", "岳父住哪儿？", "护照什么时候到期？"]

days = []
for i in range(60):
    d = START + timedelta(days=i)
    msgs = []
    for (day, text, *_rest) in UPDATES + EXCEPTIONS + NEWS:
        if day == i:
            msgs.append(text)
    # background life: 1-2 first-person stream-like events per day (dated today), from the stream templates' shapes
    for _ in range(R.randrange(1, 3)):
        while True:
            text, *_x = stream_fact()
            if not any(b in text for b in BANNED) and text not in seen:
                break
        seen.add(text)
        msgs.append(text)
    if R.random() < 0.5:
        msgs.append(R.choice(ECHO))
    if R.random() < 0.6:
        msgs.append(R.choice(SMALLTALK))
    R.shuffle(msgs)
    days.append({"day": i, "date": d.isoformat(), "messages": [{"user": m, "assistant": R.choice(ACK)} for m in msgs]})

out = {
    "description": "Synthetic long-term-use stress data (not a tuning set). See generate-stress.py.",
    "core": core, "stream": stream, "probes": probes,
    "days": days, "daysBase": {"streamCount": 500, "startDate": START.isoformat()},
    "updates": [{"day": d, "text": t, "chain": c, "newTokens": n, "oldTokens": o, "probe": p} for d, t, c, n, o, p in UPDATES],
    "exceptions": [{"day": d, "text": t, "habit": h, "keepTokens": k, "probe": p} for d, t, h, k, p in EXCEPTIONS],
    "news": [{"day": d, "text": t, "tokens": k, "probe": p} for d, t, k, p in NEWS],
    "smalltalk": SMALLTALK, "echo": ECHO,
}
Path(__file__).with_name("stress-data.json").write_text(json.dumps(out, ensure_ascii=False))
print(len(core), "core facts,", len(stream), "stream facts,", len(probes), "probes", dict(Counter(p["subtype"] for p in probes)),
      "|", len(days), "days,", sum(len(d["messages"]) for d in days), "messages")
