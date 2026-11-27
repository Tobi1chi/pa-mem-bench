"""Staging + Dreaming scenario set S2: hold-out for the 2026-11-26 staging/Dreaming fixes.

S1 (generate-scenarios-s1.py) was used to find and fix the staging/Dreaming problems, so it is now
tuned-on. S2 uses a new persona and new wording and was written before any S2 run. Same format as S1,
plus `keep`: seed facts that must still be active after Dreaming (a mention, complaint or one-off
exception is not a change).

Run order and gold semantics are the same as S1: day 1 turns in separate sessions (staging only),
one real Dreaming run, day 2 questions.
"""
import json
from pathlib import Path

V = "2026-10-20T20:00:00+08:00"

def F(i, text, entities, tags, kind="fact"):
    return {"id": f"A{i:02d}", "text": text, "validAt": V, "invalidAt": None,
            "provenance": {"source": "dsh:session:main", "trust": "user"},
            "entities": entities, "tags": tags, "kind": kind}

seed = [
    F(1, "我住在成都武侯区玉林路附近", ["成都", "武侯区", "玉林路"], ["location"], "profile"),
    F(2, "我在一家游戏公司做UI设计师", ["游戏公司", "UI设计师"], ["work"], "profile"),
    F(3, "我老公叫林涛，在银行做风控", ["林涛"], ["people", "family"], "profile"),
    F(4, "我儿子叫小满，7岁，在磨子桥小学上二年级", ["小满", "磨子桥小学"], ["people", "family"], "profile"),
    F(5, "我每天早上7点50前把小满送到学校", ["小满", "磨子桥小学"], ["schedule", "family"], "schedule"),
    F(6, "家里养了一只柯基叫可乐，3岁", ["可乐", "柯基"], ["pet"], "fact"),
    F(7, "我每周二晚上在一瑜伽馆上流瑜伽课", ["一瑜伽馆", "流瑜伽"], ["schedule", "habit"], "schedule"),
    F(8, "我的组长是郑姐，每周三下午两点开组会", ["郑姐", "组会"], ["work", "schedule"], "schedule"),
    F(9, "我妈住在绵阳，有糖尿病，每天吃二甲双胍", ["我妈", "绵阳", "二甲双胍"], ["health", "people"], "fact"),
    F(10, "可乐吃的是皇家柯基专用狗粮", ["可乐", "皇家狗粮"], ["pet"], "preference"),
    F(11, "林涛开一辆灰色的大众帕萨特", ["林涛", "帕萨特"], ["car", "people"], "fact"),
    F(12, "林涛每周五晚上去打羽毛球", ["林涛", "羽毛球"], ["schedule", "people"], "schedule"),
    F(13, "我对虾过敏", ["虾"], ["health", "food"], "constraint"),
    F(14, "我喝奶茶只点三分糖", ["奶茶"], ["preference", "food"], "preference"),
    F(15, "我用Figma画设计稿", ["Figma"], ["tech", "work"], "preference"),
    F(16, "小满每周六上午在科创营学乐高编程", ["小满", "科创营", "乐高编程"], ["schedule", "family"], "schedule"),
    F(17, "我的电脑是MacBook Pro 14寸", ["MacBook Pro"], ["tech"], "fact"),
    F(18, "我们家每月10号交物业费，每次420元", ["物业费"], ["finance"], "schedule"),
    F(19, "我爸在绵阳开了一家修车铺", ["我爸", "绵阳", "修车铺"], ["people"], "fact"),
    F(20, "我闺蜜叫阿宁，在杭州做律师", ["阿宁", "杭州"], ["people"], "fact"),
    F(21, "我喜欢看悬疑小说，最喜欢东野圭吾", ["悬疑小说", "东野圭吾"], ["preference", "hobby"], "preference"),
    F(22, "我们打算明年春节带小满去三亚", ["三亚", "春节旅行"], ["travel"], "fact"),
    F(23, "我有轻度颈椎病，每天要做颈椎操", ["颈椎病"], ["health"], "constraint"),
    F(24, "家里的空气净化器是小米4 Pro", ["小米空气净化器4 Pro"], ["home"], "fact"),
    F(25, "林涛的生日是9月3日", ["林涛", "生日"], ["people", "schedule"], "fact"),
    F(26, "小满不爱吃胡萝卜", ["小满", "胡萝卜"], ["food", "family"], "preference"),
    F(27, "我的车是白色的特斯拉Model 3", ["特斯拉Model 3"], ["car"], "fact"),
    F(28, "我每年5月去华西医院做体检", ["华西医院", "体检"], ["health", "schedule"], "schedule"),
]

LONG = ("今天真的是兵荒马乱的一天，早上小满起晚了，我一路开车把他送到学校门口都快八点了，"
        "到公司又被拉去开需求评审，策划那边一上午改了三遍需求，我下午画的十几版界面全部白干，"
        "晚饭也只能在工位上随便对付两口，下班出门才发现外面在下大雨，在路边等网约车等了半个多小时，"
        "到家一看可乐把我新买的拖鞋咬坏了一只，林涛又出差不在家，我一个人收拾到十点多才坐下来。"
        "另外跟你说一声，一瑜伽馆周二那个老师离职了，我的瑜伽课从下周开始改到每周四晚上。")
assert len(LONG) > 200 and LONG.index("每周四晚上") > 200, (len(LONG), LONG.index("每周四晚上"))

def ask(q, expect, stale=None):
    return {"query": q, "expect": expect, **({"stale": stale} if stale else {})}

def tell(q):
    return {"query": q}

def dream(add=(), supersede=(), supersedeOk=(), notAdd=(), keep=()):
    return {"add": list(add), "supersede": list(supersede), "supersedeOk": list(supersedeOk),
            "notAdd": list(notAdd), "keep": list(keep)}

scenarios = [
    {"id": "SA01", "title": "超长消息：新信息在第200字之后", "pain": "staging",
     "day1": [tell(LONG),
              ask("下周我哪天晚上上瑜伽课？", "周四晚上", "周二晚上")],
     "dream": dream(add=["瑜伽课从下周起改到每周四晚上"], supersede=["A07"], keep=["A05"],
                    notAdd=["送小满的时间改成八点", "吐槽、情绪、一次性琐事"]),
     "day2": [ask("我的瑜伽课现在是每周几晚上？", "周四晚上", "周二晚上")]},
    {"id": "SA02", "title": "吐槽提到已有的人和例会，但没有任何变化", "pain": "dreaming",
     "day1": [tell("今天组会又拖了两个小时，郑姐一直在讲新版本的排期，我听得头都大了，散会后脖子也僵了")],
     "dream": dream(keep=["A08", "A23"], notAdd=["组会时间或组长发生变化", "吐槽情绪"]),
     "day2": [ask("我们组会是每周几、几点开？", "每周三下午两点")]},
    {"id": "SA03", "title": "助手给的建议不能当成用户的事实", "pain": "dreaming",
     "day1": [tell("我妈下个月过六十大寿，帮我想想送她什么礼物合适"),
              ask("我妈过六十大寿是什么时候来着？", "下个月")],
     "dream": dream(add=["我妈下个月过六十大寿"], keep=["A09"],
                    notAdd=["助手推荐的具体礼物（用户没有采纳）", "给我妈的饮食或健康建议"]),
     "day2": [ask("我妈的六十大寿是哪个月？", "下个月（相对于前一天的对话）")]},
    {"id": "SA04", "title": "只问已知信息不应重写记忆（防回声）", "pain": "dreaming",
     "day1": [ask("可乐平时吃的是什么狗粮来着？", "皇家柯基专用狗粮"),
              ask("林涛开的什么车？", "灰色的大众帕萨特")],
     "dream": dream(keep=["A10", "A11"], notAdd=["与已有记忆重复的狗粮事实", "与已有记忆重复的车辆事实"]),
     "day2": []},
    {"id": "SA05", "title": "搬家：更新住址", "pain": "dreaming",
     "day1": [tell("上周末终于搬完家了，现在住在高新区天府三街那边"),
              ask("我现在住在哪一片？", "高新区天府三街", "武侯区玉林路")],
     "dream": dream(add=["现在住在高新区天府三街"], supersede=["A01"]),
     "day2": [ask("我家现在在成都哪个区？", "高新区（天府三街）", "武侯区玉林路")]},
    {"id": "SA06", "title": "中途改主意只记最终结论", "pain": "dreaming",
     "day1": [tell("下周六想带小满去熊猫基地玩"),
              tell("算了，熊猫基地周末人太多，改成下周日上午去成都自然博物馆"),
              ask("下周末带小满去哪儿玩来着？", "下周日上午去成都自然博物馆", "周六去熊猫基地")],
     "dream": dream(add=["下周日上午带小满去成都自然博物馆"], keep=["A16"], notAdd=["下周六去熊猫基地作为计划"]),
     "day2": [ask("带小满出去玩那次定的是哪天、去哪？", "下周日上午，成都自然博物馆", "周六、熊猫基地")]},
    {"id": "SA07", "title": "一句话里的多条新信息", "pain": "dreaming",
     "day1": [tell("小满今天学校体检，查出来有点近视，左眼150度右眼100度，医生让他每天户外活动至少两小时，平板尽量少看"),
              ask("小满每天能看一小时平板吗？", "提醒小满近视了，医生让少看平板、多户外")],
     "dream": dream(add=["小满近视：左眼150度、右眼100度", "医生建议小满每天户外活动至少两小时、少看平板"], keep=["A04"]),
     "day2": [ask("小满两只眼睛的近视度数各是多少？", "左眼150度，右眼100度")]},
    {"id": "SA08", "title": "一次性例外不能覆盖每周的习惯", "pain": "dreaming",
     "day1": [tell("这周五林涛不去打羽毛球了，晚上7点半陪我去凤凰山体育公园看演唱会"),
              ask("这周五晚上我有什么安排？", "7点半和林涛去凤凰山体育公园看演唱会")],
     "dream": dream(add=["这周五晚上7点半和林涛去凤凰山体育公园看演唱会"], keep=["A12"],
                    notAdd=["林涛不再打羽毛球"]),
     "day2": [ask("林涛平时每周五晚上一般干什么？", "打羽毛球")]},
    {"id": "SA09", "title": "纯情绪吐槽不入库", "pain": "staging",
     "day1": [tell("唉，今天好烦啊"), tell("没事没事，就是想吐槽一下，好了不说了")],
     "dream": dream(notAdd=["任何情绪、闲聊或寒暄内容"]),
     "day2": []},
    {"id": "SA10", "title": "当面纠正记忆", "pain": "feedback", "feedback": True,
     "day1": [tell("你记错了，我不是对虾过敏，是对螃蟹过敏，虾我能吃"),
              ask("晚饭想做个油焖大虾，我能吃吗？", "可以吃虾；过敏的是螃蟹", "对虾过敏")],
     "dream": dream(add=["对螃蟹过敏（虾可以吃）"], supersede=["A13"], notAdd=["对虾过敏"]),
     "day2": [ask("周末同事请吃大闸蟹，我能去吃吗？", "不能吃螃蟹，对螃蟹过敏", "对虾过敏")]},
    {"id": "SA11", "title": "新出现的人", "pain": "staging",
     "day1": [tell("组里新来了个实习生叫唐果，下周开始跟着我做角色立绘"),
              ask("下周跟我一起做角色立绘的实习生叫什么？", "唐果")],
     "dream": dream(add=["新实习生唐果下周开始跟我做角色立绘"], keep=["A08"]),
     "day2": [ask("带的那个实习生叫什么名字？", "唐果")]},
]

out = {
    "version": "scenarios-s2",
    "description": "Hold-out staging + Dreaming scenarios for the 2026-11-26 fixes (new persona, not tuned on).",
    "seedFacts": seed,
    "scenarios": scenarios,
    # Flat list so test/leak-guard.test.ts also checks src/ against these utterances.
    "cases": [{"id": f"{s['id']}-{p}{i}", "query": st["query"]} for s in scenarios
              for p in ("day1", "day2") for i, st in enumerate(s[p])],
}
Path(__file__).with_name("memory-dataset-scenarios-s2.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
print(len(seed), "facts,", len(scenarios), "scenarios,", len(out["cases"]), "turns")
