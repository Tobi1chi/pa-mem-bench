set -e
mnemon --store persona remember '我乳糖不耐受，喝奶茶咖啡都要换成燕麦奶' --cat preference --entities '乳糖不耐受,燕麦奶,饮食偏好' --source user --no-diff >/dev/null
mnemon --store persona remember '我不吃内脏，毛肚鸭肠黄喉都不碰' --cat preference --entities '内脏,毛肚,鸭肠,饮食偏好' --source user --no-diff >/dev/null
mnemon --store persona remember '我现在住在成都高新区天府三街附近' --cat fact --entities '成都,高新区,天府三街,住址' --source user --no-diff >/dev/null
mnemon --store persona remember '我之前住在重庆渝中区解放碑附近' --cat fact --entities '重庆,渝中区,解放碑,住址' --source user --no-diff >/dev/null
mnemon --store persona remember '我在一家游戏公司做 Unity 客户端主程' --cat fact --entities '游戏公司,Unity,工作' --source user --no-diff >/dev/null
mnemon --store persona remember '女朋友叫小雨，在川大华西医院当护士，经常上夜班' --cat fact --entities '小雨,女朋友,华西医院,护士' --source user --no-diff >/dev/null
mnemon --store persona remember '小雨的生日是3月14号' --cat fact --entities '小雨,生日' --source user --no-diff >/dev/null
mnemon --store persona remember '我养了一只三岁的柯基，叫土豆' --cat fact --entities '柯基,土豆,宠物' --source user --no-diff >/dev/null
mnemon --store persona remember '土豆吃皇家小型犬狗粮，对鸡肉过敏，零食不能带鸡肉' --cat preference --entities '土豆,皇家狗粮,鸡肉过敏' --source user --no-diff >/dev/null
mnemon --store persona remember '我每周四晚上8点在玉林路的泥巴工作室上陶艺课' --cat context --entities '陶艺课,玉林路,泥巴工作室' --source user --no-diff >/dev/null
mnemon --store persona remember '我有一辆崔克 Domane 公路车，周末骑行用' --cat fact --entities '崔克Domane,公路车,骑行' --source user --no-diff >/dev/null
mnemon --store persona remember '周末常去青城山后山骑行爬坡' --cat preference --entities '青城山,骑行' --source user --no-diff >/dev/null
mnemon --store persona remember '我的电脑是联想拯救者 Y9000P，32G 内存' --cat fact --entities '联想拯救者Y9000P,电脑' --source user --no-diff >/dev/null
mnemon --store persona remember '家里软路由是 OpenWrt，跑在一台 J4125 小主机上' --cat fact --entities 'OpenWrt,J4125,软路由' --source user --no-diff >/dev/null
mnemon --store persona remember '我的个人博客部署在 Hetzner 的 CX22 上，用 Caddy 做反代' --cat fact --entities 'Hetzner,CX22,Caddy,博客' --source user --no-diff >/dev/null
mnemon --store persona remember '写 C# 我习惯用 Rider，不用 Visual Studio' --cat preference --entities 'Rider,C#,编辑器' --source user --no-diff >/dev/null
mnemon --store persona remember '我们组的 git 提交信息规范是英文、小写开头、不加句号' --cat preference --entities '提交信息,编码规范' --source user --no-diff >/dev/null
mnemon --store persona remember '每月15号还房贷，每期5200' --cat context --entities '房贷,还款日' --source user --no-diff >/dev/null
mnemon --store persona remember '浦发银行信用卡账单日是每月8号' --cat fact --entities '浦发信用卡,账单日' --source user --no-diff >/dev/null
mnemon --store persona remember '订阅了 Spotify 家庭版和 Netflix 标准版' --cat fact --entities 'Spotify,Netflix,订阅' --source user --no-diff >/dev/null
mnemon --store persona remember 'iCloud 用的是 2T 套餐，每月68块' --cat fact --entities 'iCloud,订阅' --source user --no-diff >/dev/null
mnemon --store persona remember '我有轻度腰椎间盘突出，医生让我每坐一小时起来活动一下' --cat preference --entities '腰椎间盘突出,久坐' --source user --no-diff >/dev/null
mnemon --store persona remember '我晚上一点前睡不着，早上九点以后才起得来，别给我排早上的事' --cat preference --entities '作息' --source user --no-diff >/dev/null
mnemon --store persona remember '平时喝茶，最爱蒙顶甘露，基本不喝咖啡' --cat preference --entities '蒙顶甘露,茶,饮品偏好' --source user --no-diff >/dev/null
mnemon --store persona remember '听歌最喜欢后摇，尤其是惘闻乐队' --cat preference --entities '后摇,惘闻,音乐偏好' --source user --no-diff >/dev/null
mnemon --store persona remember '帮我写邮件或文案时不要用感叹号和表情符号' --cat preference --entities '文案风格' --source user --no-diff >/dev/null
mnemon --store persona remember '大学同学老蒋在武汉做硬件创业' --cat fact --entities '老蒋,武汉,大学同学' --source user --no-diff >/dev/null
mnemon --store persona remember '表哥周凯在西安开了一家火锅店' --cat fact --entities '周凯,表哥,西安,火锅店' --source user --no-diff >/dev/null
mnemon --store persona remember '爸妈住在绵阳，爸爸有二型糖尿病' --cat fact --entities '爸妈,绵阳,糖尿病' --source user --no-diff >/dev/null
mnemon --store persona remember '我妈喜欢种多肉，阳台上有几十盆' --cat fact --entities '妈妈,多肉' --source user --no-diff >/dev/null
mnemon --store persona remember '我的港澳通行证明年4月到期' --cat context --entities '港澳通行证' --source user --no-diff >/dev/null
mnemon --store persona remember '今年年假还剩6天，打算春节后用' --cat fact --entities '年假' --source user --no-diff >/dev/null
mnemon --store persona remember '计划明年5月去大理骑行环洱海' --cat context --entities '大理,洱海,旅行计划' --source user --no-diff >/dev/null
mnemon --store persona remember '在学日语，报了明年7月的 N2 考试' --cat context --entities '日语,N2' --source user --no-diff >/dev/null
mnemon --store persona remember '我现在用的手机是小米14，电池有点不行了' --cat fact --entities '小米14,手机' --source user --no-diff >/dev/null
mnemon --store persona remember '耳机用的是森海塞尔 Momentum 4' --cat fact --entities '森海塞尔Momentum4,耳机' --source user --no-diff >/dev/null
mnemon --store persona remember '相机是理光 GR3，主要拿来扫街' --cat fact --entities '理光GR3,相机,扫街' --source user --no-diff >/dev/null
mnemon --store persona remember '每周一三五早上在小区游泳馆游一小时' --cat preference --entities '游泳,游泳馆' --source user --no-diff >/dev/null
mnemon --store persona remember '我的车是2019款蓝色大众高尔夫' --cat fact --entities '大众高尔夫,车' --source user --no-diff >/dev/null
mnemon --store persona remember '车险在平安买的，每年10月续保' --cat context --entities '车险,平安保险' --source user --no-diff >/dev/null
mnemon --store persona remember '我在做的项目代号叫青鸾，是一款二次元卡牌手游，计划明年Q2上线' --cat fact --entities '青鸾,卡牌手游,项目' --source user --no-diff >/dev/null
mnemon --store persona remember '青鸾的制作人是老郑，周报每周五下午交给他' --cat context --entities '老郑,周报,青鸾' --source user --no-diff >/dev/null
mnemon --store persona remember '我们组站会定在上午11点' --cat fact --entities '站会' --source user --no-diff >/dev/null
mnemon --store persona remember '我对猫毛过敏，去有猫的朋友家要提前吃氯雷他定' --cat preference --entities '猫毛过敏,氯雷他定' --source user --no-diff >/dev/null
mnemon --store persona remember '在家做饭基本用空气炸锅，不用明火煎炸' --cat preference --entities '空气炸锅,做饭' --source user --no-diff >/dev/null
mnemon --store persona remember '小雨不吃辣，跟她吃饭要选清淡的' --cat preference --entities '小雨,不吃辣' --source user --no-diff >/dev/null
mnemon --store persona remember '我和小雨的纪念日是10月2号' --cat fact --entities '纪念日,小雨' --source user --no-diff >/dev/null
mnemon --store persona remember '土豆每年6月打疫苗，去的是高新区的瑞派宠物医院' --cat context --entities '土豆,疫苗,瑞派宠物医院' --source user --no-diff >/dev/null
mnemon --store persona remember '密码管理用 Bitwarden，自建的 Vaultwarden 跑在软路由那台小主机上' --cat fact --entities 'Bitwarden,Vaultwarden,密码管理' --source user --no-diff >/dev/null
mnemon --store persona remember '我之前用的手机是一加9' --cat fact --entities '一加9,手机' --source user --no-diff >/dev/null
mnemon --store persona remember '我之前的陶艺课在周二晚上' --cat context --entities '陶艺课' --source user --no-diff >/dev/null
mnemon --store persona remember '我的博客以前部署在 Vercel 上' --cat fact --entities 'Vercel,博客' --source user --no-diff >/dev/null
mnemon --store persona remember '冬天特别怕冷，羽绒服买 XL 码' --cat preference --entities '羽绒服,尺码' --source user --no-diff >/dev/null
mnemon --store persona remember '每月15号给爸妈转2000生活费' --cat context --entities '生活费,爸妈' --source user --no-diff >/dev/null
