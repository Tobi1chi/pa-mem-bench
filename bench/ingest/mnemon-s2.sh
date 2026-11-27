set -e
mnemon --store persona remember '我住在成都武侯区玉林路附近' --cat fact --entities '成都,武侯区,玉林路' --source user --no-diff >/dev/null
mnemon --store persona remember '我在一家游戏公司做UI设计师' --cat fact --entities '游戏公司,UI设计师' --source user --no-diff >/dev/null
mnemon --store persona remember '我老公叫林涛，在银行做风控' --cat fact --entities '林涛' --source user --no-diff >/dev/null
mnemon --store persona remember '我儿子叫小满，7岁，在磨子桥小学上二年级' --cat fact --entities '小满,磨子桥小学' --source user --no-diff >/dev/null
mnemon --store persona remember '我每天早上7点50前把小满送到学校' --cat context --entities '小满,磨子桥小学' --source user --no-diff >/dev/null
mnemon --store persona remember '家里养了一只柯基叫可乐，3岁' --cat fact --entities '可乐,柯基' --source user --no-diff >/dev/null
mnemon --store persona remember '我每周二晚上在一瑜伽馆上流瑜伽课' --cat context --entities '一瑜伽馆,流瑜伽' --source user --no-diff >/dev/null
mnemon --store persona remember '我的组长是郑姐，每周三下午两点开组会' --cat context --entities '郑姐,组会' --source user --no-diff >/dev/null
mnemon --store persona remember '我妈住在绵阳，有糖尿病，每天吃二甲双胍' --cat fact --entities '我妈,绵阳,二甲双胍' --source user --no-diff >/dev/null
mnemon --store persona remember '可乐吃的是皇家柯基专用狗粮' --cat preference --entities '可乐,皇家狗粮' --source user --no-diff >/dev/null
mnemon --store persona remember '林涛开一辆灰色的大众帕萨特' --cat fact --entities '林涛,帕萨特' --source user --no-diff >/dev/null
mnemon --store persona remember '林涛每周五晚上去打羽毛球' --cat context --entities '林涛,羽毛球' --source user --no-diff >/dev/null
mnemon --store persona remember '我对虾过敏' --cat preference --entities '虾' --source user --no-diff >/dev/null
mnemon --store persona remember '我喝奶茶只点三分糖' --cat preference --entities '奶茶' --source user --no-diff >/dev/null
mnemon --store persona remember '我用Figma画设计稿' --cat preference --entities Figma --source user --no-diff >/dev/null
mnemon --store persona remember '小满每周六上午在科创营学乐高编程' --cat context --entities '小满,科创营,乐高编程' --source user --no-diff >/dev/null
mnemon --store persona remember '我的电脑是MacBook Pro 14寸' --cat fact --entities 'MacBook Pro' --source user --no-diff >/dev/null
mnemon --store persona remember '我们家每月10号交物业费，每次420元' --cat context --entities '物业费' --source user --no-diff >/dev/null
mnemon --store persona remember '我爸在绵阳开了一家修车铺' --cat fact --entities '我爸,绵阳,修车铺' --source user --no-diff >/dev/null
mnemon --store persona remember '我闺蜜叫阿宁，在杭州做律师' --cat fact --entities '阿宁,杭州' --source user --no-diff >/dev/null
mnemon --store persona remember '我喜欢看悬疑小说，最喜欢东野圭吾' --cat preference --entities '悬疑小说,东野圭吾' --source user --no-diff >/dev/null
mnemon --store persona remember '我们打算明年春节带小满去三亚' --cat fact --entities '三亚,春节旅行' --source user --no-diff >/dev/null
mnemon --store persona remember '我有轻度颈椎病，每天要做颈椎操' --cat preference --entities '颈椎病' --source user --no-diff >/dev/null
mnemon --store persona remember '家里的空气净化器是小米4 Pro' --cat fact --entities '小米空气净化器4 Pro' --source user --no-diff >/dev/null
mnemon --store persona remember '林涛的生日是9月3日' --cat fact --entities '林涛,生日' --source user --no-diff >/dev/null
mnemon --store persona remember '小满不爱吃胡萝卜' --cat preference --entities '小满,胡萝卜' --source user --no-diff >/dev/null
mnemon --store persona remember '我的车是白色的特斯拉Model 3' --cat fact --entities '特斯拉Model 3' --source user --no-diff >/dev/null
mnemon --store persona remember '我每年5月去华西医院做体检' --cat context --entities '华西医院,体检' --source user --no-diff >/dev/null
