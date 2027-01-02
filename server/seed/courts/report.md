# 免费公共网球场（2027-01-02：区政府官方名单 × OpenStreetMap 位置）

- 区政府官网写明免费的球场 68 处，对上 OSM 位置的 40 处（A 档，会导入、进后台待审核）；没对上 18 处（不导入，见下）
- 另有区政府只写「公共球场」的 10 处（B 档，导入、费用留空）
- OSM 里另有 165 处像公共场、但区政府没写明免费（线索，不导入）；4294 处排除
- 和上次比：导入名单新增 2、消失 0

## HAN 的 4 个例子
- Carlson Reserve：A 档 · Carlson Avenue Reserve Tennis Court · 2 片 · 区政府官网写明免费 / 公共使用、https://www.monash.vic.gov.au/Things-to-Do/Parks-Recreation/Carlson-Reserve、check:high
- Braybrook Park：B 档 · Braybrook Park Tennis Courts · 2 片 · 区政府写明公共球场（没写免费，费用留空）、https://maribyrnong.vic.gov.au/files/assets/public/v/3/community-services-documents/sports-and-recreation/active-maribyrnong-guide.pdf、manual:2026-12-23、check:high
- Springlake Village Park：A 档 · Springlake Village Park Tennis Court · 1 片 · 区政府官网写明免费 / 公共使用、https://www.melton.vic.gov.au/Out-n-About/Leisure-Sport-Recreation/Parks-and-Trails/Parks-Recreation/Springlake-Village-Park、check:mid
- Maidstone：L 档 · Maidstone Park Tennis Courts · 2 片 · 在公园里、OSM 线索（区政府没写明免费，不导入）

## 准确率（自动核验）
- 答案集里核对过的导入点 48 个，其中真是免费公共场 48 个：**准确率 100.0%**（门槛 95%、至少核对 30 个）
- 答案集里的免费公共场 52 处，导入名单找到 48 处：查全率 92.3%
- 结论：**过门槛，可以出导入迁移**

## 会导入：区政府确认 + OSM 位置
| 区 | 官方名字 | OSM 名字 | 片 | 预约 | 位置 | 区政府页面 |
|---|---|---|---|---|---|---|
| KNOX | Chandella Reserve | Chandella Reserve Tennis Courts | 2 | 不用约 | -37.861295, 145.253052 | https://www.knox.vic.gov.au/our-services/sports-parks-playgrounds-and-reserves/sports-and-leisure/recreation-and-sporting-facilities-knox/tennis-courts |
| KNOX | H.V. Jones Reserve | H.V. Jones Park Tennis Court | 1 | 不用约 | -37.889902, 145.271352 | https://www.knox.vic.gov.au/our-services/sports-parks-playgrounds-and-reserves/sports-and-leisure/recreation-and-sporting-facilities-knox/tennis-courts |
| KNOX | Otway Park Reserve | Otway Street Reserve Tennis Court | 1 | 不用约 | -37.893873, 145.249302 | https://www.knox.vic.gov.au/our-services/sports-parks-playgrounds-and-reserves/sports-and-leisure/recreation-and-sporting-facilities-knox/tennis-courts |
| KNOX | Lakesfield Reserve | Lakesfield Reserve Tennis Court | 1 | 不用约 | -37.913085, 145.278718 | https://www.knox.vic.gov.au/our-services/sports-parks-playgrounds-and-reserves/sports-and-leisure/recreation-and-sporting-facilities-knox/tennis-courts |
| KNOX | Liberty Avenue Reserve | Liberty Avenue Reserve Tennis Court | 1 | 不用约 | -37.931184, 145.242246 | https://www.knox.vic.gov.au/our-services/sports-parks-playgrounds-and-reserves/sports-and-leisure/recreation-and-sporting-facilities-knox/tennis-courts |
| KNOX | Park Ridge Reserve | Park Ridge Reserve Tennis Courts | 2 | 不用约 | -37.915905, 145.265605 | https://www.knox.vic.gov.au/our-services/sports-parks-playgrounds-and-reserves/sports-and-leisure/recreation-and-sporting-facilities-knox/tennis-courts |
| KNOX | Benedikt Reserve | Benedikt Reserve Tennis Court | 1 | 不用约 | -37.892565, 145.236308 | https://www.knox.vic.gov.au/our-services/sports-parks-playgrounds-and-reserves/sports-and-leisure/recreation-and-sporting-facilities-knox/tennis-courts |
| KNOX | Talaskia Reserve | Talaskia Reserve Tennis Court | 1 | 不用约 | -37.897658, 145.314226 | https://www.knox.vic.gov.au/our-services/sports-parks-playgrounds-and-reserves/sports-and-leisure/recreation-and-sporting-facilities-knox/tennis-courts |
| KNOX | Flamingo Reserve | Flamingo Reserve Tennis Courts | 2 | 不用约 | -37.868606, 145.22286 | https://www.knox.vic.gov.au/our-services/sports-parks-playgrounds-and-reserves/sports-and-leisure/recreation-and-sporting-facilities-knox/tennis-courts |
| HOBSONS BAY | Altona Green | Altona Green Park Tennis Court | 1 | 不用约 | -37.887394, 144.78349 | https://www.hobsonsbay.vic.gov.au/Community/Sport-and-recreation/How-to-book-a-tennis-court |
| HOBSONS BAY | Donald McLean Reserve | Donald McLean Reserve Tennis Courts | 2 | 不用约 | -37.827389, 144.885459 | https://www.hobsonsbay.vic.gov.au/Community/Sport-and-recreation/How-to-book-a-tennis-court |
| MANNINGHAM | Sheahans Reserve | Sheahans Road Reserve Tennis Court | 1 | 不用约 | -37.759601, 145.093457 | https://www.manningham.vic.gov.au/arts-venues-and-recreation/places-and-spaces/find-recreation-facility-or-leisure-centre |
| MANNINGHAM | Koonung Park | Koonung Reserve Tennis Courts | 2 | 要在区政府系统免费预约 | -37.778207, 145.088719 | https://www.manningham.vic.gov.au/parks/koonung-park |
| MELTON | Springlake | Springlake Village Park Tennis Court | 1 | 不用约 | -37.752528, 144.736858 | https://www.melton.vic.gov.au/Out-n-About/Leisure-Sport-Recreation/Parks-and-Trails/Parks-Recreation/Springlake-Village-Park |
| MONASH | Carlson Reserve | Carlson Avenue Reserve Tennis Court | 2 | 不用约 | -37.904538, 145.124033 | https://www.monash.vic.gov.au/Things-to-Do/Parks-Recreation/Carlson-Reserve |
| WHITTLESEA | Epping Recreation Reserve | Epping Recreation Reserve Tennis Courts | 2 | 不用约 | -37.638814, 145.025887 | https://whittlesea.vic.gov.au/Things-to-see-and-do/Sports-and-leisure/Sports-facilities/Tennis-courts-for-public-use |
| WHITTLESEA | Tuttle Recreation Reserve | Tuttle Recreation Reserve Tennis Courts | 2 | 不用约 | -37.591335, 145.03282 | https://whittlesea.vic.gov.au/Things-to-see-and-do/Sports-and-leisure/Sports-facilities/Tennis-courts-for-public-use |
| WYNDHAM | Alcock Road Reserve | Alcock Road Reserve（5、6 号场免费） | 2 | 要在区政府系统免费预约 | -37.828659, 144.720143 | https://www.wyndham.vic.gov.au/node/10795 |
| WYNDHAM | Cambridge Reserve | Cambridge Reserve（3、4 号场免费） | 2 | 要在区政府系统免费预约 | -37.871116, 144.675021 | https://www.wyndham.vic.gov.au/node/10795 |
| WYNDHAM | Jamieson Way Reserve | Jamieson Way Reserve Tennis Court | 1 | 要在区政府系统免费预约 | -37.896617, 144.748536 | https://www.wyndham.vic.gov.au/node/10795 |
| WYNDHAM | Wootten Road Reserve | Wootten Road Reserve（7–9 号场免费） | 3 | 要在区政府系统免费预约 | -37.857631, 144.659606 | https://www.wyndham.vic.gov.au/node/10795 |
| WYNDHAM | Williams Landing Boulevard Reserve | Williams Landing Boulevard Reserve（5、6 号场免费） | 2 | 要在区政府系统免费预约 | -37.861504, 144.749063 | https://www.wyndham.vic.gov.au/node/10795 |
| WYNDHAM | Seasons Park | Seasons Park Tennis Courts | 2 | 不用约 | -37.843518, 144.693114 | https://www.wyndham.vic.gov.au/node/10795 |
| WYNDHAM | Oaktree Avenue | Oaktree Avenue Park Tennis Court | 1 | 不用约 | -37.88712, 144.619438 | https://www.wyndham.vic.gov.au/node/10795 |
| WYNDHAM | Price Reserve | Price Reserve Tennis Courts | 2 | 不用约 | -37.973706, 144.691102 | https://www.wyndham.vic.gov.au/node/10795 |
| HUME | Seth Raistrick Reserve | Seth Raistrick Reserve Tennis Courts | 2 | 不用约 | -37.677047, 144.956871 | https://www.hume.vic.gov.au/Things-to-do/Leisure-and-Open-Space/Sport-and-Recreation/Public-Recreation-Facilities |
| HUME | Centennial Park Drive Reserve | Centennial Park Drive Reserve Tennis Court | 1 | 不用约 | -37.582915, 144.918092 | https://www.hume.vic.gov.au/Things-to-do/Leisure-and-Open-Space/Sport-and-Recreation/Public-Recreation-Facilities |
| HUME | Greenway Reserve | The Greenway Reserve Tennis Court | 1 | 不用约 | -37.607852, 144.915813 | https://www.hume.vic.gov.au/Things-to-do/Leisure-and-Open-Space/Sport-and-Recreation/Public-Recreation-Facilities |
| HUME | Greenvale Reserve | Greenvale Drive Reserve Tennis Court | 1 | 不用约 | -37.641685, 144.896373 | https://www.hume.vic.gov.au/Things-to-do/Leisure-and-Open-Space/Sport-and-Recreation/Public-Recreation-Facilities |
| HUME | Annadale Estate Reserve | Annadale Community Park Tennis Court | 1 | 不用约 | -37.538134, 144.897601 | https://www.hume.vic.gov.au/Things-to-do/Leisure-and-Open-Space/Sport-and-Recreation/Public-Recreation-Facilities |
| MAROONDAH | Glen Park | Glen Park Tennis Court | 1 | 不用约 | -37.834458, 145.274697 | https://maroondah.vic.gov.au/Explore/Parks-and-playgrounds/Parks-and-Facilities/Glen-Park |
| MAROONDAH | Canterbury Gardens | Canterbury Gardens Tennis Court | 2 | 不用约 | -37.830775, 145.293493 | https://www.maroondah.vic.gov.au/files/assets/public/v/1/documents/about-council/strategies-and-plans/maroondah-tennis-strategy-endorsed-march-2023.pdf |
| MAROONDAH | Yarrunga Reserve | Yarrunga Reserve Tennis Court | 2 | 不用约 | -37.774529, 145.270672 | https://www.maroondah.vic.gov.au/files/assets/public/v/1/documents/about-council/strategies-and-plans/maroondah-tennis-strategy-endorsed-march-2023.pdf |
| MAROONDAH | Belmont Park | Belmont Park Tennis Court | 1 | 不用约 | -37.81454, 145.282344 | https://www.maroondah.vic.gov.au/files/assets/public/v/1/documents/about-council/strategies-and-plans/maroondah-tennis-strategy-endorsed-march-2023.pdf |
| MONASH | Mount Waverley Reserve | Mount Waverley Reserve Tennis Court | 1 | 不用约 | -37.871942, 145.136242 | https://www.monash.vic.gov.au/files/assets/public/v/1/edms/things-to-do/sport-recreation/active-recreation-opportunities-strategy.pdf |
| HOBSONS BAY | JK Grant Reserve | J.K Grant Reserve Tennis Courts | 2 | 不用约 | -37.862718, 144.827076 | https://www.hobsonsbay.vic.gov.au/files/assets/public/v/5/documents/community/sports-and-recreation/policies-and-strategies/tennis-needs-assessment-final-report.pdf |
| HOBSONS BAY | Bruce Comben Reserve | Bruce Comben Reserve Tennis Court | 1 | 不用约 | -37.873387, 144.766054 | https://www.hobsonsbay.vic.gov.au/files/assets/public/v/5/documents/community/sports-and-recreation/policies-and-strategies/tennis-needs-assessment-final-report.pdf |
| HOBSONS BAY | HD Graham Reserve | H. D. Graham Reserve Tennis Courts | 2 | 不用约 | -37.876903, 144.795124 | https://www.hobsonsbay.vic.gov.au/files/assets/public/v/5/documents/community/sports-and-recreation/policies-and-strategies/tennis-needs-assessment-final-report.pdf |
| HOBSONS BAY | Homestead Run Reserve | Homestead Run Reserve Tennis Courts | 2 | 不用约 | -37.88591, 144.758391 | https://www.hobsonsbay.vic.gov.au/files/assets/public/v/5/documents/community/sports-and-recreation/policies-and-strategies/tennis-needs-assessment-final-report.pdf |
| MARIBYRNONG | Braybrook Park Public Tennis Courts | Braybrook Park Tennis Courts | 2 | 不用约 | -37.786358, 144.856483 | https://maribyrnong.vic.gov.au/files/assets/public/v/3/community-services-documents/sports-and-recreation/active-maribyrnong-guide.pdf |
| MARIBYRNONG | Cruikshank Park Tennis Courts | Cruickshank Park Tennis Courts | 3 | 不用约 | -37.81802, 144.87588 | https://maribyrnong.vic.gov.au/files/assets/public/v/3/community-services-documents/sports-and-recreation/active-maribyrnong-guide.pdf |
| MARIBYRNONG | Yarraville Oval Tennis Courts | Yarraville Oval Tennis Courts | 2 | 不用约 | -37.815511, 144.883245 | https://maribyrnong.vic.gov.au/files/assets/public/v/3/community-services-documents/sports-and-recreation/active-maribyrnong-guide.pdf |
| MARIBYRNONG | Henry Turner South Reserve Public Tennis Courts | Henry Turner South Reserve Public Tennis Courts | 1 | 不用约 | -37.792097, 144.900605 | https://maribyrnong.vic.gov.au/files/assets/public/v/3/community-services-documents/sports-and-recreation/active-maribyrnong-guide.pdf |
| MARIBYRNONG | Johnson Reserve Tennis Courts | Johnson Reserve Public Tennis Courts (2) | 3 | 不用约 | -37.792336, 144.87547 | https://maribyrnong.vic.gov.au/files/assets/public/v/3/community-services-documents/sports-and-recreation/active-maribyrnong-guide.pdf |
| MELTON | Banchory Ave Tennis Courts | Banchory Ave Tennis Courts | 1 | 不用约 | -37.688307, 144.748722 | https://www.melton.vic.gov.au/Out-n-About/Leisure-Sport-Recreation/Sport-and-Recreation/Tennis-Courts |
| MELTON | Taylors Hill Tennis Courts (North Terrace Reserve) | Taylors Hill Tennis Courts (North Terrace Reserve) | 1 | 不用约 | -37.71997, 144.741681 | https://www.melton.vic.gov.au/Out-n-About/Leisure-Sport-Recreation/Sport-and-Recreation/Tennis-Courts |
| MERRI-BEK | Elms Court Reserve | Elms Court Reserve Tennis Court | 1 | 不用约 | -37.705602, 144.892187 | https://www.merri-bek.vic.gov.au/exploring-merri-bek/parks-and-gardens/find-a-park/elms-court-reserve/ |
| GREATER DANDENONG | Fotheringham Reserve Tennis Courts | Fotheringham Reserve Tennis Courts | 2 | 不用约 | -37.972188, 145.195564 | https://greaterdandenong.vic.gov.au/_flysystem/filerepo/A3746075 |
| GREATER DANDENONG | George Andrews Reserve Tennis Courts | George Andrews Reserve Tennis Courts | 2 | 不用约 | -38.001451, 145.212745 | https://greaterdandenong.vic.gov.au/_flysystem/filerepo/A3746075 |
| MORNINGTON PENINSULA | Stringer Road Reserve | Stringer Road Reserve Tennis Court | 2 | 不用约 | -38.361568, 144.76505 | https://www.mornpen.vic.gov.au/Things-to-do/Parks-and-reserves/Stringer-Road-Reserve |

## 交叉验证（每处几个独立来源对得上）
高 = 区政府 + OSM + Vicmap 三个来源都在 80 米内、州政府分区是公园；中 = 区政府 + 一个位置来源；卫星图审核时人工看
| 区 | 名字 | 档 | OSM | Vicmap | 分区 | 把握 |
|---|---|---|---|---|---|---|
| MANNINGHAM | Koonung Reserve Tennis Courts | A | ✓ | ✓ | 公园 | 高 |
| MARIBYRNONG | Johnson Reserve Public Tennis Courts (2) | B | ✓ | ✓ | 公园 | 高 |
| KNOX | Benedikt Reserve Tennis Court | A | ✓ | — | 公园 | 中 |
| WHITTLESEA | Epping Recreation Reserve Tennis Courts | A | ✓ | ✓ | 公园 | 高 |
| HOBSONS BAY | Homestead Run Reserve Tennis Courts | A | ✓ | ✓ | 公园 | 高 |
| HOBSONS BAY | Donald McLean Reserve Tennis Courts | A | ✓ | ✓ | 公园 | 高 |
| HUME | Seth Raistrick Reserve Tennis Courts | A | ✓ | ✓ | 公园 | 高 |
| HUME | The Greenway Reserve Tennis Court | A | ✓ | ✓ | 待人工 | 中 |
| KNOX | H.V. Jones Park Tennis Court | A | ✓ | ✓ | 公园 | 高 |
| WYNDHAM | Alcock Road Reserve（5、6 号场免费） | A | ✓ | ✓ | 待人工 | 中 |
| GREATER DANDENONG | George Andrews Reserve Tennis Courts | A | ✓ | ✓ | 公园 | 高 |
| MAROONDAH | Glen Park Tennis Court | A | ✓ | ✓ | 公园 | 高 |
| HUME | Greenvale Drive Reserve Tennis Court | A | ✓ | ✓ | 公园 | 高 |
| WYNDHAM | Williams Landing Boulevard Reserve（5、6 号场免费） | A | ✓ | ✓ | 待人工 | 中 |
| KNOX | Chandella Reserve Tennis Courts | A | ✓ | — | 公园 | 中 |
| MORNINGTON PENINSULA | Stringer Road Reserve Tennis Court | B | ✓ | ✓ | 公园 | 高 |
| WYNDHAM | Seasons Park Tennis Courts | A | ✓ | ✓ | 公园 | 高 |
| WYNDHAM | Oaktree Avenue Park Tennis Court | A | ✓ | ✓ | 待人工 | 中 |
| WYNDHAM | Cambridge Reserve（3、4 号场免费） | A | ✓ | ✓ | 待人工 | 中 |
| MAROONDAH | Canterbury Gardens Tennis Court | A | ✓ | ✓ | 公园 | 高 |
| HOBSONS BAY | J.K Grant Reserve Tennis Courts | A | ✓ | ✓ | 公园 | 高 |
| KNOX | Otway Street Reserve Tennis Court | A | ✓ | ✓ | 待人工 | 中 |
| KNOX | Flamingo Reserve Tennis Courts | A | ✓ | ✓ | 公园 | 高 |
| MONASH | Mount Waverley Reserve Tennis Court | A | ✓ | — | 公园 | 中 |
| MAROONDAH | Belmont Park Tennis Court | A | ✓ | ✓ | 公园 | 高 |
| MANNINGHAM | Sheahans Road Reserve Tennis Court | B | ✓ | ✓ | 公园 | 高 |
| KNOX | Park Ridge Reserve Tennis Courts | A | ✓ | ✓ | 公园 | 高 |
| KNOX | Talaskia Reserve Tennis Court | A | ✓ | ✓ | 公园 | 高 |
| MAROONDAH | Yarrunga Reserve Tennis Court | A | ✓ | ✓ | 待人工 | 中 |
| KNOX | Lakesfield Reserve Tennis Court | A | ✓ | ✓ | 公园 | 高 |
| MONASH | Carlson Avenue Reserve Tennis Court | A | ✓ | ✓ | 公园 | 高 |
| WYNDHAM | Price Reserve Tennis Courts | A | ✓ | ✓ | 公园 | 高 |
| HOBSONS BAY | Altona Green Park Tennis Court | A | ✓ | ✓ | 公园 | 高 |
| HOBSONS BAY | H. D. Graham Reserve Tennis Courts | A | ✓ | ✓ | 公园 | 高 |
| MARIBYRNONG | Cruickshank Park Tennis Courts | B | ✓ | ✓ | 公园 | 高 |
| MELTON | Springlake Village Park Tennis Court | A | ✓ | ✓ | 待人工 | 中 |
| KNOX | Liberty Avenue Reserve Tennis Court | A | ✓ | ✓ | 公园 | 高 |
| HUME | Centennial Park Drive Reserve Tennis Court | A | ✓ | — | 待人工 | 中 |
| HUME | Annadale Community Park Tennis Court | A | ✓ | — | 待人工 | 中 |
| MARIBYRNONG | Braybrook Park Tennis Courts | B | ✓ | ✓ | 公园 | 高 |
| WHITTLESEA | Tuttle Recreation Reserve Tennis Courts | A | — | ✓ | 公园 | 中 |
| WYNDHAM | Jamieson Way Reserve Tennis Court | A | ✓ | ✓ | 公园 | 高 |
| WYNDHAM | Wootten Road Reserve（7–9 号场免费） | A | ✓ | ✓ | 公园 | 高 |
| HOBSONS BAY | Bruce Comben Reserve Tennis Court | A | ✓ | ✓ | 公园 | 高 |
| MARIBYRNONG | Yarraville Oval Tennis Courts | B | ✓ | ✓ | 公园 | 高 |
| MARIBYRNONG | Henry Turner South Reserve Public Tennis Courts | B | — | ✓ | 公园 | 中 |
| MELTON | Banchory Ave Tennis Courts | B | — | ✓ | 待人工 | 中 |
| MELTON | Taylors Hill Tennis Courts (North Terrace Reserve) | B | ✓ | ✓ | 待人工 | 中 |
| MERRI-BEK | Elms Court Reserve Tennis Court | B | — | ✓ | 公园 | 中 |
| GREATER DANDENONG | Fotheringham Reserve Tennis Courts | A | ✓ | ✓ | 公园 | 高 |

## 区政府有、这次没导入
- KNOX · Boronia Park：OSM 和 Vicmap 里都没找到（要人工补位置）
- WHITTLESEA · Prism Park：OSM 和 Vicmap 里都没找到（要人工补位置）
- WYNDHAM · Holyoake Parade Reserve：OSM 和 Vicmap 里都没找到（要人工补位置）
- WYNDHAM · Polly Parade Reserve：OSM 和 Vicmap 里都没找到（要人工补位置）
- WYNDHAM · Saltwater Reserve：要人工（区政府页面这处没写 free（只算「公共」，B 档））
- WYNDHAM · Webster St Reserve：OSM 和 Vicmap 里都没找到（要人工补位置）
- WYNDHAM · Spindrift Way Park：OSM 和 Vicmap 里都没找到（要人工补位置）
- HUME · Malcolm Creek South：OSM 和 Vicmap 里都没找到（要人工补位置）
- HUME · Treehouse Park：OSM 和 Vicmap 里都没找到（要人工补位置）
- HUME · Swallow Street：OSM 和 Vicmap 里都没找到（要人工补位置）
- HUME · Normanby Drive Reserve：OSM 和 Vicmap 里都没找到（要人工补位置）
- HUME · Tullamarine Tennis Courts (Derby Street)：州政府分区是学校 / 商业
- DAREBIN · Merrilands Reserve：OSM 和 Vicmap 里都没找到（要人工补位置）
- MELTON · Brookside Tennis Courts：要人工（OSM 有 5 片、公园里有体育俱乐部，区政府没写几片是公共的——等人工核对再导）
- MELTON · Eynesbury Tennis Courts：同一区里对上不止一处，不猜
- MELTON · Arnolds Creek Tennis Courts：要人工（OSM 有 4 片、公园里有体育俱乐部，区政府没写几片是公共的——等人工核对再导）
- MELTON · Sugargum Drive Tennis Courts：OSM 和 Vicmap 里都没找到（要人工补位置）
- MORNINGTON PENINSULA · Portsea Recreation Reserve：OSM 里找到的是俱乐部 / 私人 / 收费 / 已收录的

## C 档排除原因
- 不在公园里：3832
- 标了不对外：2271
- 5 片以上、没标公开：325
- 在学校里：306
- 80 米内是已收录球场：218
- 80 米内有俱乐部：119
- 在俱乐部里：98
- 在私人场所里：47
- 离墨尔本市中心超过 70 公里：36
- 名字是俱乐部：35
- 区政府写明已拆 / 停用 / 收费（排除名单）：6
- 在体育中心里：5
- 在公园里：4
- 是练习墙：3
- 标了收费：3

## OSM 线索（不导入，以后区政府确认了再说）
| 档 | 名字 | 片 | 费用 / 预约 / 灯 / 地面 | 位置 | 来源 |
|---|---|---|---|---|---|
| L | Montrose Terrace | 3 |  /  /  / clay | -37.803236, 145.353642 | osm:node/12308482011 |
| L | Box Hill Gardens Tennis Court | 1 |  /  / yes / hard | -37.815542, 145.121263 | osm:relation/17478404 |
| L | （无名） | 3 |  /  /  /  | -37.83326, 145.056762 | osm:way/1000816018 |
| L | Berwick Springs Parkland Tennis Court | 1 |  /  /  /  | -38.069253, 145.326572 | osm:way/1002576167 |
| L | Chelsworth Park Tennis Courts | 2 |  /  / yes / syn | -37.775107, 145.049972 | osm:way/1003501536 |
| L | Brooklyn Reserve Tennis Courts | 4 |  /  /  /  | -37.822439, 144.846396 | osm:way/1005876720 |
| L | （无名） | 2 |  /  /  /  | -37.815563, 144.883243 | osm:way/1009149574 |
| L | （无名） | 4 |  /  /  /  | -37.691487, 144.876721 | osm:way/1015920036 |
| L | （无名） | 1 |  /  /  /  | -37.902528, 145.130687 | osm:way/102411517 |
| L | Middlefield Drive Reserve Tennis Court | 1 |  /  /  /  | -37.802196, 145.150478 | osm:way/1024415996 |
| L | Eastern Freeway Linear Reserve Tennis Court | 1 |  /  /  /  | -37.799098, 145.143239 | osm:way/1024415997 |
| L | （无名） | 1 |  /  /  /  | -38.163216, 145.15219 | osm:way/1028579482 |
| L | Werribee Park Tennis Court | 1 |  /  /  / clay | -37.932495, 144.671464 | osm:way/1037927441 |
| L | Gillies Court Tennis Courts | 2 |  /  / no / clay | -37.945364, 145.047025 | osm:way/1038199862 |
| L | Le Page Park Tennis Courts | 3 |  /  /  /  | -37.958017, 145.072082 | osm:way/1039569840 |
| L | Queens Park Tennis Court | 1 |  /  /  /  | -37.653483, 145.521456 | osm:way/104223520 |
| L | Queens Park Tennis Court | 1 |  /  /  /  | -37.653774, 145.522114 | osm:way/104223547 |
| L | Woori Yallock Reserve Tennis Court | 1 |  /  /  /  | -37.783024, 145.533443 | osm:way/1044097106 |
| L | Maidstone Park Tennis Courts | 2 |  /  /  /  | -37.788445, 144.875776 | osm:way/1053985990 |
| L | （无名） | 1 |  /  /  /  | -38.390049, 145.148996 | osm:way/1055128010 |
| L | Somers Koala Reserve Tennis Court | 1 |  /  /  /  | -38.390744, 145.153217 | osm:way/1055128082 |
| L | Graham Myers Memorial Reserve Tennis Courts | 4 |  /  /  /  | -38.339592, 145.169155 | osm:way/1055709017 |
| L | Drummond Reserve Tennis Court | 1 |  /  /  / hard | -37.653931, 144.890234 | osm:way/1058424519 |
| L | Kinglake Memorial Reserve Tennis Courts | 4 |  /  /  / hard | -37.508134, 145.316471 | osm:way/1063430858 |
| L | Hurstbridge Memorial Park Tennis Courts | 4 |  /  /  / hard | -37.641452, 145.188752 | osm:way/1063430898 |
| L | Halley Supple Reserve Tennis Courts | 2 |  /  / yes / syn | -37.729305, 145.381433 | osm:way/1063430908 |
| L | Diggers Rest Recreation Reserve Tennis Courts | 4 |  /  /  / hard | -37.619926, 144.707208 | osm:way/1063460218 |
| L | Golden Sun Moth Park Tennis Courts | 2 |  /  /  /  | -37.57382, 144.914661 | osm:way/1066884624 |
| L | Errington Reserve Tennis Courts | 3 |  /  /  /  | -37.746295, 144.803214 | osm:way/1068721993 |
| L | Mullum Mullum Creek Linear Park Tennis Courts | 3 |  /  /  /  | -37.786494, 145.196762 | osm:way/1075827926 |
| L | Mullum Drive Reserve Tennis Court | 1 |  /  /  /  | -37.779892, 145.188908 | osm:way/1075828012 |
| L | （无名） | 1 |  /  /  /  | -38.055519, 145.481814 | osm:way/1078263135 |
| L | Huskisson Recreation Reserve Tennis Courts | 4 |  /  /  /  | -37.663591, 145.007485 | osm:way/1087723021 |
| L | （无名） | 4 |  /  /  /  | -37.834799, 144.979327 | osm:way/1089014219 |
| L | A.E. Cracknell Recreation Reserve Tennis Courts | 2 |  /  /  /  | -37.643515, 145.240394 | osm:way/1108448636 |
| L | Albert Reserve Tennis Courts | 2 |  /  /  /  | -37.845826, 144.978468 | osm:way/1114900368 |
| L | （无名） | 2 |  /  /  /  | -37.593866, 144.907329 | osm:way/1116237315 |
| L | （无名） | 1 |  /  /  /  | -37.676889, 145.122597 | osm:way/1123063185 |
| L | （无名） | 1 |  /  /  /  | -37.677246, 145.122359 | osm:way/1123063188 |
| L | Maryknoll Reserve Tennis Courts | 2 |  /  /  /  | -38.037108, 145.603982 | osm:way/1148122795 |
| L | Candlebark Park Tennis Court | 1 |  /  /  /  | -37.747522, 145.140494 | osm:way/1149353130 |
| L | Balliang East Tennis Courts | 1 |  /  /  /  | -37.794413, 144.413588 | osm:way/1153454186 |
| L | （无名） | 1 |  /  /  /  | -37.526346, 144.914061 | osm:way/1175506563 |
| L | Whatmough Park Tennis Courts | 2 |  /  /  /  | -37.700727, 145.104166 | osm:way/1182815925 |
| L | （无名） | 1 |  /  /  /  | -37.962689, 144.706801 | osm:way/1184433849 |
| L | Drysdale Recreation Reserve Tennis Court | 1 |  /  /  /  | -38.174834, 144.559912 | osm:way/1190281968 |
| L | Gruyere Recreation Reserve Tennis Court | 1 |  /  /  /  | -37.731732, 145.445261 | osm:way/1204367963 |
| L | Warringine Park Tennis Court | 1 |  /  /  /  | -38.327279, 145.17994 | osm:way/1207732968 |
| L | （无名） | 1 |  /  /  /  | -37.789478, 145.211471 | osm:way/1222461973 |
| L | （无名） | 1 |  /  /  /  | -37.62945, 145.08652 | osm:way/1230845269 |
| L | （无名） | 4 |  /  /  /  | -37.925636, 145.039006 | osm:way/1234992777 |
| L | Melbourne Park Tennis Courts | 3 |  /  /  /  | -37.821915, 144.981186 | osm:way/1239949236 |
| L | Toolern Vale Recreation Reserve Tennis Court | 1 |  /  /  / hard | -37.608028, 144.596004 | osm:way/124018282 |
| L | （无名） | 1 |  /  /  /  | -37.84676, 145.110887 | osm:way/1245231899 |
| L | Fritsch Holzer Park Tennis Courts | 3 |  /  /  /  | -37.828831, 145.052296 | osm:way/1253472442 |
| L | Lyndal Reserve Tennis Courts | 3 |  /  /  /  | -37.75505, 145.176626 | osm:way/1259570851 |
| L | Norm Talintyre Reserve Tennis Court | 1 |  /  /  / hard | -37.798764, 144.812638 | osm:way/1261574880 |
| L | Melbourne Park Tennis Court | 1 |  /  /  /  | -37.820209, 144.978207 | osm:way/126844350 |
| L | Melbourne Park Tennis Court | 1 |  /  /  /  | -37.820727, 144.976992 | osm:way/126844352 |
| L | Truganina Progress Association Sports Ground Tennis Court | 1 |  /  /  /  | -37.82317, 144.721585 | osm:way/1273004122 |
| L | Mentone Racecourse Reserve Tennis Court | 1 |  /  / no / hard | -37.979231, 145.078744 | osm:way/1295264185 |
| L | Hothlyn Reserve Tennis Court | 1 |  /  /  / hard | -37.610155, 144.935455 | osm:way/1304776404 |
| L | Stratford Close Reserve Tennis Court | 1 |  /  /  /  | -38.237053, 145.170811 | osm:way/1311648877 |
| L | Barry J Powell Reserve Tennis Courts | 2 |  /  /  /  | -37.954011, 145.196091 | osm:way/1312411021 |
| L | （无名） | 1 |  /  / no / clay | -37.809345, 145.06211 | osm:way/1331861714 |
| L | Sandhurst Tennis Courts | 3 |  /  /  /  | -38.078992, 145.20966 | osm:way/1356299848 |
| L | （无名） | 4 |  /  /  /  | -37.873216, 144.766109 | osm:way/1357702750 |
| L | （无名） | 2 |  /  /  /  | -37.885423, 144.751137 | osm:way/1364927230 |
| L | （无名） | 3 |  /  /  /  | -37.756067, 145.072413 | osm:way/138525206 |
| L | Vern Wright Reserve Tennis Court | 1 |  /  /  /  | -38.373909, 144.870672 | osm:way/142440370 |
| L | Hays Paddock Tennis Court | 1 |  /  / no /  | -37.791318, 145.057303 | osm:way/1429431500 |
| L | Crib Point Recreation Reserve Tennis Court | 1 |  /  /  /  | -38.360063, 145.205245 | osm:way/143518069 |
| L | Kalkallo Recreation Reserve Tennis Courts | 4 |  /  /  /  | -37.531606, 144.960973 | osm:way/1466184050 |
| L | Bacchus Marsh Racecourse and Recreation Reserve Tennis Court | 1 |  /  /  /  | -37.696653, 144.40758 | osm:way/1469351735 |
| L | David MacFarian Reserve Tennis Court | 1 |  /  /  /  | -38.33823, 144.736056 | osm:way/147611483 |
| L | Koonung Reserve Tennis Court | 1 |  /  /  /  | -37.809598, 145.151082 | osm:way/150989449 |
| L | （无名） | 1 |  /  /  /  | -37.696174, 145.179004 | osm:way/1531807352 |
| L | （无名） | 1 |  /  /  /  | -37.694631, 145.178714 | osm:way/1531807353 |
| L | （无名） | 1 |  /  /  /  | -37.697975, 145.159811 | osm:way/1531812620 |
| L | Brighton Coastal Reserve Tennis Court | 1 |  /  /  /  | -37.90486, 144.984591 | osm:way/1531889544 |
| L | Keilor Park Recreational Reserve and Botanic Gardens Tennis | 4 |  /  /  /  | -37.715547, 144.855857 | osm:way/1532141162 |
| L | （无名） | 1 |  /  /  /  | -38.408953, 144.858366 | osm:way/1534180101 |
| L | Bayles Recreation Reserve Tennis Courts | 2 |  /  /  /  | -38.178552, 145.571745 | osm:way/1539067175 |
| L | （无名） | 1 |  /  /  /  | -37.801707, 145.295216 | osm:way/1545116991 |
| L | Skye Reserve Tennis Court | 1 |  /  /  /  | -38.119918, 145.218394 | osm:way/155269365 |
| L | Debneys Park Tennis Courts | 2 |  /  /  /  | -37.785568, 144.938032 | osm:way/1559082635 |
| L | Montgomery Reserve Tennis Courts | 2 |  /  /  /  | -37.756384, 144.931653 | osm:way/1559937414 |
| L | Bradshaw Reserve Tennis Courts | 2 |  /  / no / hard | -37.752526, 144.893883 | osm:way/1587309865 |
| L | E. W. Jackson Reserve Tennis Court | 1 |  /  /  /  | -37.850314, 144.887725 | osm:way/169561474 |
| L | The Grange Reserve Tennis Courts | 2 |  /  / no / hard | -37.945509, 145.134086 | osm:way/179139661 |
| L | Balwyn Community Centre Reserve Tennis Court | 1 |  /  / no / clay | -37.81406, 145.088651 | osm:way/179749481 |
| L | Tuckey Track Reserve Tennis Court | 1 |  /  /  /  | -38.350015, 144.751783 | osm:way/183137293 |
| L | （无名） | 1 |  /  /  /  | -37.824269, 145.068174 | osm:way/208046909 |
| L | （无名） | 1 |  /  /  / hard | -37.810934, 145.011424 | osm:way/217704123 |
| L | （无名） | 1 |  /  /  /  | -37.754099, 145.686859 | osm:way/219201162 |
| L | Healesville Showgrounds and Sporting Complex Tennis Court | 1 |  /  /  /  | -37.670224, 145.538116 | osm:way/220078723 |
| L | Yarra Junction Reserve Tennis Court | 1 |  /  /  /  | -37.78031, 145.611725 | osm:way/220086121 |
| L | Walker Park Tennis Court | 1 |  /  /  /  | -37.817187, 145.183968 | osm:way/229660063 |
| L | Errington Reserve Tennis Courts | 4 |  /  /  /  | -37.745372, 144.804173 | osm:way/230573771 |
| L | W.K. Larkins Reserve Tennis Court | 1 |  /  /  /  | -37.730964, 144.987067 | osm:way/240806278 |
| L | Kalorama Memorial Reserve Tennis Court | 1 |  /  /  /  | -37.817108, 145.380239 | osm:way/242805563 |
| L | Winchester Avenue Reserve Tennis Court | 1 |  /  /  /  | -37.643431, 145.044058 | osm:way/246313006 |
| L | Nunawading Reserve Tennis Court | 1 |  /  /  /  | -37.820077, 145.173355 | osm:way/251425402 |
| L | （无名） | 1 |  /  /  /  | -38.01299, 145.512222 | osm:way/251872332 |
| L | Charlesworth Park Tennis Courts | 3 |  /  /  /  | -37.851601, 145.179609 | osm:way/251905105 |
| L | Hansen Reserve Tennis Courts | 2 |  /  /  /  | -37.723443, 144.876049 | osm:way/265593675 |
| L | （无名） | 1 |  /  /  /  | -37.695803, 144.975683 | osm:way/267201683 |
| L | McDonell Park Tennis Courts | 2 |  /  / yes / syn | -37.769731, 145.013618 | osm:way/27530760 |
| L | Strathewen Reserve Tennis Court | 1 |  /  /  /  | -37.533359, 145.268056 | osm:way/280417234 |
| L | Kurunjang Recreation Reserve Tennis Court | 1 |  /  /  /  | -37.673993, 144.584722 | osm:way/288397236 |
| L | Arnolds Creek Recreation Reserve Tennis Courts | 4 |  /  /  /  | -37.668097, 144.545767 | osm:way/292182436 |
| L | （无名） | 2 |  /  /  /  | -37.483634, 144.749168 | osm:way/300926121 |
| L | Cruden Farm Tennis Court | 1 |  /  /  /  | -38.157079, 145.17907 | osm:way/321724236 |
| L | Gracedale Park Tennis Courts | 1 |  /  /  /  | -37.821502, 145.262365 | osm:way/323216964 |
| L | Nar Nar Goon Recreation Reserve Tennis Courts | 3 |  /  /  /  | -38.08309, 145.572487 | osm:way/332219372 |
| L | David MacFarian Reserve Tennis Courts | 2 |  /  /  /  | -38.33814, 144.738003 | osm:way/354418517 |
| L | （无名） | 2 |  /  /  /  | -37.937157, 145.490196 | osm:way/372560339 |
| L | Gordons Road Reserve Tennis Courts | 2 |  /  /  /  | -37.630589, 145.079109 | osm:way/437901779 |
| L | Melton Recreation Reserve Tennis Courts | 2 |  /  /  /  | -37.685164, 144.588517 | osm:way/447624151 |
| L | Parkwood Green Reserve Tennis Courts | 3 |  /  /  /  | -37.698499, 144.746192 | osm:way/45976143 |
| L | Caulfield Park Tennis Court | 1 |  /  /  /  | -37.870678, 145.030875 | osm:way/46655976 |
| L | Maddingley Park Tennis Court | 1 |  /  /  /  | -37.684794, 144.436845 | osm:way/495977548 |
| L | （无名） | 4 |  /  /  /  | -37.896524, 144.748476 | osm:way/503287279 |
| L | Greaves Road Reserve Tennis Court | 1 |  /  /  /  | -38.058025, 145.315078 | osm:way/51792740 |
| L | French Island Recreational Reserve Tennis Court | 1 |  /  /  /  | -38.382624, 145.296352 | osm:way/541997487 |
| L | Milgate Park Tennis Court | 1 |  /  /  /  | -37.776719, 145.170423 | osm:way/54356934 |
| L | Little River Reserve Tennis Courts | 2 |  /  /  /  | -37.96222, 144.496862 | osm:way/556979228 |
| L | （无名） | 3 |  /  /  / hard | -37.65856, 144.440506 | osm:way/560599769 |
| L | Blackwood Drive Recreation Reserve Tennis Court | 1 |  /  /  /  | -37.692435, 144.573245 | osm:way/560602015 |
| L | West Melton Recreation Reserve Tennis Court | 1 |  /  /  /  | -37.68234, 144.56385 | osm:way/561655653 |
| L | West Melton Recreation Reserve Tennis Court | 1 |  /  /  /  | -37.681791, 144.564235 | osm:way/561655654 |
| L | Dennis Reserve Tennis Court | 1 |  /  /  /  | -37.859205, 144.895235 | osm:way/56629154 |
| L | Jolong Park Tennis Court | 1 |  /  /  /  | -38.045509, 145.151529 | osm:way/579228215 |
| L | Mentone Grammar School Keysborough Playing Fields Tennis Cou | 3 |  /  /  /  | -37.998864, 145.141975 | osm:way/588155306 |
| L | Glen Huntly Park Tennis Court | 1 |  /  / yes / clay | -37.884682, 145.038839 | osm:way/60429953 |
| L | Civic Reserve Tennis Courts | 4 |  /  /  /  | -38.236342, 145.054061 | osm:way/611798944 |
| L | Surrey Park Tennis Court | 1 |  /  / yes / syn | -37.827134, 145.117192 | osm:way/61860298 |
| L | Wandin East Recreation Reserve Tennis Court | 1 |  /  /  /  | -37.815152, 145.458078 | osm:way/636433240 |
| L | Ryan's Reserve Tennis Courts | 2 |  /  / yes / hard | -37.82726, 145.00985 | osm:way/663066427 |
| L | （无名） | 1 |  /  /  /  | -38.109913, 145.33594 | osm:way/694435727 |
| L | Barwon Heads Community Park Tennis Court | 1 |  /  /  /  | -38.274044, 144.49079 | osm:way/70258943 |
| L | Fitzwilliam Reserve Tennis Court | 1 |  /  /  /  | -38.11498, 145.332355 | osm:way/738882562 |
| L | Beveridge Recreation Reserve Tennis Courts | 2 |  /  /  /  | -37.475021, 144.979932 | osm:way/741167349 |
| L | Greens Tennis Court | 1 |  /  /  /  | -37.993795, 145.15831 | osm:way/808623448 |
| L | Botanica Springs Park Tennis Court | 1 |  /  /  /  | -37.696848, 144.549381 | osm:way/825804824 |
| L | （无名） | 4 |  /  /  /  | -38.271966, 144.657993 | osm:way/868215375 |
| L | Packer Park Tennis Court | 1 |  /  / no / hard | -37.900449, 145.060256 | osm:way/883987894 |
| L | Riddells Creek Recreation Reserve Tennis Court | 1 |  /  /  /  | -37.461848, 144.68224 | osm:way/914413041 |
| L | Narre Warren East Football & Cricket Ground Tennis Court | 1 |  /  /  /  | -37.964079, 145.362306 | osm:way/93287896 |
| L | Wathaurong Reserve Tennis Courts | 3 |  /  /  /  | -38.169106, 144.574053 | osm:way/942495898 |
| L | Wathaurong Reserve Tennis Courts | 3 |  /  /  /  | -38.1686, 144.5745 | osm:way/942495901 |
| L | （无名） | 2 |  /  /  /  | -37.792527, 144.545692 | osm:way/946742867 |
| L | Melton South Recreation Reserve Tennis Courts | 4 |  /  /  / hard | -37.70771, 144.576166 | osm:way/949920806 |
| L | Dalton Reserve Tennis Courts | 3 |  /  /  /  | -38.002157, 145.342585 | osm:way/953083232 |
| L | （无名） | 1 |  /  /  /  | -37.563716, 144.735638 | osm:way/954603988 |
| L | Esplanade Park Tennis Court | 1 |  /  /  /  | -37.719987, 144.741681 | osm:way/962234724 |
| L | Colman Park Tennis Court | 1 |  /  /  /  | -37.767005, 145.239039 | osm:way/982381534 |
| L | Delamere Drive Reserve Tennis Court | 1 |  /  /  /  | -37.759396, 145.304387 | osm:way/983085502 |
| L | Sugar Gum Reserve Tennis Court | 1 |  /  /  /  | -37.697618, 144.735527 | osm:way/986326726 |
| L | Stony Hill Creek Linear Reserve Tennis Court | 1 |  /  /  /  | -37.693364, 144.735845 | osm:way/986326730 |
| L | （无名） | 1 |  /  /  /  | -38.050724, 145.289622 | osm:way/98839937 |
| L | （无名） | 1 |  /  /  /  | -38.051124, 145.288639 | osm:way/98839954 |
| L | Fawkner Park Tennis Court | 1 |  /  /  /  | -37.840557, 144.97854 | osm:way/991043307 |
| L | Arch Brown Reserve Tennis Court | 1 |  /  /  /  | -38.026677, 145.356112 | osm:way/997369537 |
| L | Cameron Way Reserve Tennis Courts | 2 |  /  /  /  | -38.206113, 145.083287 | osm:way/998090166 |

位置信息 © OpenStreetMap contributors（ODbL）、Vicmap Features of Interest © State of Victoria（CC BY 4.0）；规划分区 © State of Victoria（CC BY 4.0）；免费与否以各区政府官网为准。
