# 免费公共网球场候选（2026-12-22，OpenStreetMap）

- 场地聚成 4500 个点：A 档 2、B 档 83（过了用地核验，会导入、进后台待审核），待人工 96（不导入），C 档 4319（排除）
- 和上次比：新增 0、消失 0

## HAN 的 4 个例子
- Carlson Reserve：M 档 · Carlson Avenue Reserve Tennis Court · 1 片 · 在公园里、州政府分区是乡村或其他（待人工）
- Braybrook Park：B 档 · Braybrook Park Tennis Courts · 2 片 · 在公园里、州政府分区是公园用地
- Springlake Village Park：M 档 · Springlake Village Park Tennis Court · 1 片 · 在公园里、州政府分区是住宅区（待人工）
- Maidstone：M 档 · Maidstone Park Tennis Courts · 2 片 · 在公园里、州政府分区是住宅区（待人工）

## 准确率（自动核验）
- 还没有答案集（server/seed/courts/truth.json），**不出导入迁移**

## 待人工的原因（不导入）
- 在公园里：90
- 州政府分区是住宅区（待人工）：52
- 州政府分区是乡村或其他（待人工）：30
- 州政府分区是新区或其他公共用地（待人工）：14
- OSM 标了免费 / 公开：6

## C 档排除原因
- 不在公园里：3827
- 标了不对外：2271
- 5 片以上、没标公开：327
- 在学校里：311
- 80 米内是已收录球场：220
- 80 米内有俱乐部：125
- 在俱乐部里：99
- 在私人场所里：49
- 离墨尔本市中心超过 70 公里：36
- 名字是俱乐部：35
- 在公园里：20
- 不在墨尔本都市区 31 个区政府里：14
- 州政府分区是商业 / 工业 / 特殊用途：7
- 在体育中心里：5
- 是练习墙：3
- 标了收费：3
- OSM 标了免费 / 公开：1

## A / B 档清单
| 档 | 名字 | 片 | 费用 / 预约 / 灯 / 地面 | 位置 | 来源 |
|---|---|---|---|---|---|
| B | Montrose Terrace · PPRZ | 3 |  /  /  / clay | -37.803236, 145.353642 | osm:node/12308482011 |
| B | Box Hill Gardens Tennis Court · PPRZ | 1 |  /  / yes / hard | -37.815542, 145.121263 | osm:relation/17478404 |
| B | Chelsworth Park Tennis Courts · PPRZ | 2 |  /  / yes / syn | -37.775107, 145.049972 | osm:way/1003501536 |
| B | Brooklyn Reserve Tennis Courts · PPRZ | 4 |  /  /  /  | -37.822439, 144.846396 | osm:way/1005876720 |
| B | （无名） · PPRZ | 2 |  /  /  /  | -37.815563, 144.883243 | osm:way/1009149574 |
| B | Middlefield Drive Reserve Tennis Court · PPRZ | 1 |  /  /  /  | -37.802196, 145.150478 | osm:way/1024415996 |
| B | Le Page Park Tennis Courts · PPRZ | 3 |  /  /  /  | -37.958017, 145.072082 | osm:way/1039569840 |
| B | Queens Park Tennis Court · PPRZ | 1 |  /  /  /  | -37.653483, 145.521456 | osm:way/104223520 |
| B | Queens Park Tennis Court · PPRZ | 1 |  /  /  /  | -37.653774, 145.522114 | osm:way/104223547 |
| B | Woori Yallock Reserve Tennis Court · PUZ6 | 1 |  /  /  /  | -37.783024, 145.533443 | osm:way/1044097106 |
| B | Johnson Reserve Public Tennis Courts (2) · PPRZ | 3 |  /  /  /  | -37.792336, 144.87547 | osm:way/1053985949 |
| B | Graham Myers Memorial Reserve Tennis Courts · PPRZ | 4 |  /  /  /  | -38.339592, 145.169155 | osm:way/1055709017 |
| B | Hurstbridge Memorial Park Tennis Courts · PPRZ | 4 |  /  /  / hard | -37.641452, 145.188752 | osm:way/1063430898 |
| B | Diggers Rest Recreation Reserve Tennis Courts · PPRZ | 4 |  /  /  / hard | -37.619926, 144.707208 | osm:way/1063460218 |
| A | Benedikt Reserve Tennis Court · PPRZ | 1 |  /  /  / hard | -37.892565, 145.236308 | osm:way/1067822068 |
| B | Errington Reserve Tennis Courts · PPRZ | 3 |  /  /  /  | -37.746295, 144.803214 | osm:way/1068721993 |
| B | Huskisson Recreation Reserve Tennis Courts · PPRZ | 4 |  /  /  /  | -37.663591, 145.007485 | osm:way/1087723021 |
| B | A.E. Cracknell Recreation Reserve Tennis Courts · PUZ6 | 2 |  /  /  /  | -37.643515, 145.240394 | osm:way/1108448636 |
| B | Albert Reserve Tennis Courts · PPRZ | 2 |  /  /  /  | -37.845826, 144.978468 | osm:way/1114900368 |
| B | Donald McLean Reserve Tennis Courts · PPRZ | 3 |  /  /  /  | -37.827389, 144.885459 | osm:way/1157352720 |
| B | （无名） · PPRZ | 2 |  /  /  /  | -37.700727, 145.104166 | osm:way/1182815925 |
| B | Melbourne Park Tennis Courts · PPRZ | 3 |  /  /  /  | -37.821915, 144.981186 | osm:way/1239949236 |
| B | Norm Talintyre Reserve Tennis Court · PPRZ | 1 |  /  /  / hard | -37.798764, 144.812638 | osm:way/1261574880 |
| B | Melbourne Park Tennis Court · PPRZ | 1 |  /  /  /  | -37.820209, 144.978207 | osm:way/126844350 |
| B | Melbourne Park Tennis Court · PPRZ | 1 |  /  /  /  | -37.820727, 144.976992 | osm:way/126844352 |
| B | Barry J Powell Reserve Tennis Courts · PPRZ | 2 |  /  /  /  | -37.954011, 145.196091 | osm:way/1312411021 |
| B | Glen Park Tennis Court · PPRZ | 1 |  /  / no / syn | -37.834458, 145.274697 | osm:way/1323567894 |
| B | （无名） · PPRZ | 4 |  /  /  /  | -37.873216, 144.766109 | osm:way/1357702750 |
| B | Stringer Road Reserve Tennis Court · PPRZ | 1 |  /  /  /  | -38.361568, 144.76505 | osm:way/139240647 |
| B | Vern Wright Reserve Tennis Court · PPRZ | 1 |  /  /  /  | -38.373909, 144.870672 | osm:way/142440370 |
| B | David MacFarian Reserve Tennis Court · PPRZ | 1 |  /  /  /  | -38.33823, 144.736056 | osm:way/147611483 |
| B | Canterbury Gardens Tennis Court · PPRZ | 1 |  /  /  / syn | -37.830775, 145.293493 | osm:way/1509455104 |
| B | Koonung Reserve Tennis Court · PPRZ | 1 |  /  /  /  | -37.809598, 145.151082 | osm:way/150989449 |
| B | J.K Grant Reserve Tennis Courts · PUZ6 | 2 |  /  /  /  | -37.862718, 144.827076 | osm:way/1512059842 |
| B | Keilor Park Recreational Reserve and Botanic Gardens Tennis · PPRZ | 4 |  /  /  /  | -37.715547, 144.855857 | osm:way/1532141162 |
| B | Bayles Recreation Reserve Tennis Courts · PPRZ | 2 |  /  /  /  | -38.178552, 145.571745 | osm:way/1539067175 |
| B | Skye Reserve Tennis Court · PPRZ | 1 |  /  /  /  | -38.119918, 145.218394 | osm:way/155269365 |
| B | Debneys Park Tennis Courts · PPRZ | 2 |  /  /  /  | -37.785568, 144.938032 | osm:way/1559082635 |
| B | E. W. Jackson Reserve Tennis Court · PPRZ | 1 |  /  /  /  | -37.850314, 144.887725 | osm:way/169561474 |
| B | The Grange Reserve Tennis Courts · PPRZ | 2 |  /  / no / hard | -37.945509, 145.134086 | osm:way/179139661 |
| B | Balwyn Community Centre Reserve Tennis Court · PUZ6 | 1 |  /  / no / clay | -37.81406, 145.088651 | osm:way/179749481 |
| B | Tuckey Track Reserve Tennis Court · PPRZ | 1 |  /  /  /  | -38.350015, 144.751783 | osm:way/183137293 |
| B | Healesville Showgrounds and Sporting Complex Tennis Court · PUZ6 | 1 |  /  /  /  | -37.670224, 145.538116 | osm:way/220078723 |
| B | Yarra Junction Reserve Tennis Court · PUZ6 | 1 |  /  /  /  | -37.78031, 145.611725 | osm:way/220086121 |
| B | Walker Park Tennis Court · PPRZ | 1 |  /  /  /  | -37.817187, 145.183968 | osm:way/229660063 |
| B | Errington Reserve Tennis Courts · PPRZ | 4 |  /  /  /  | -37.745372, 144.804173 | osm:way/230573771 |
| B | W.K. Larkins Reserve Tennis Court · PPRZ | 1 |  /  /  /  | -37.730964, 144.987067 | osm:way/240806278 |
| B | Kalorama Memorial Reserve Tennis Court · PPRZ | 1 |  /  /  /  | -37.817108, 145.380239 | osm:way/242805563 |
| B | Nunawading Reserve Tennis Court · PUZ6 | 1 |  /  /  /  | -37.820077, 145.173355 | osm:way/251425402 |
| B | （无名） · PPRZ | 1 |  /  /  /  | -38.01299, 145.512222 | osm:way/251872332 |
| B | Charlesworth Park Tennis Courts · PPRZ | 3 |  /  /  /  | -37.851601, 145.179609 | osm:way/251905105 |
| B | Hansen Reserve Tennis Courts · PPRZ | 2 |  /  /  /  | -37.723443, 144.876049 | osm:way/265593675 |
| B | （无名） · PPRZ | 1 |  /  /  /  | -37.695803, 144.975683 | osm:way/267201683 |
| B | Kingston Heath Reserve Tennis Court · PPRZ | 1 |  /  /  /  | -37.967828, 145.090103 | osm:way/270264978 |
| B | McDonell Park Tennis Courts · PPRZ | 2 |  /  / yes / syn | -37.769731, 145.013618 | osm:way/27530760 |
| B | Hughes Park Tennis Court · PPRZ | 1 |  /  /  /  | -37.766959, 145.299068 | osm:way/279487568 |
| B | Hughes Park Tennis Court · PPRZ | 1 |  /  /  /  | -37.767156, 145.299736 | osm:way/279487570 |
| B | Strathewen Reserve Tennis Court · PCRZ | 1 |  /  /  /  | -37.533359, 145.268056 | osm:way/280417234 |
| B | Gracedale Park Tennis Courts · PPRZ | 1 |  /  /  /  | -37.821502, 145.262365 | osm:way/323216964 |
| B | Nar Nar Goon Recreation Reserve Tennis Courts · PPRZ | 3 |  /  /  /  | -38.08309, 145.572487 | osm:way/332219372 |
| B | David MacFarian Reserve Tennis Courts · PPRZ | 2 |  /  /  /  | -38.33814, 144.738003 | osm:way/354418517 |
| B | （无名） · PUZ6 | 2 |  /  /  /  | -37.937157, 145.490196 | osm:way/372560339 |
| B | Belmont Park Tennis Court · PPRZ | 1 |  /  /  /  | -37.81454, 145.282344 | osm:way/377574054 |
| B | Park Ridge Reserve Tennis Courts · PPRZ | 2 |  /  /  / hard | -37.915905, 145.265605 | osm:way/414532214 |
| B | Melton Recreation Reserve Tennis Courts · PPRZ | 2 |  /  /  /  | -37.685164, 144.588517 | osm:way/447624151 |
| B | Caulfield Park Tennis Court · PPRZ | 1 |  /  /  /  | -37.870678, 145.030875 | osm:way/46655976 |
| A | Price Reserve Tennis Courts · PPRZ | 2 | free /  /  /  | -37.973706, 144.691102 | osm:way/480772688 |
| B | Altona Green Park Tennis Court · PPRZ | 1 |  /  /  / hard | -37.887394, 144.78349 | osm:way/483574818 |
| B | H. D. Graham Reserve Tennis Courts · PPRZ | 2 |  /  /  /  | -37.876903, 144.795124 | osm:way/487091246 |
| B | Cruickshank Park Tennis Courts · PPRZ | 3 |  /  /  / hard | -37.81802, 144.87588 | osm:way/488809471 |
| B | （无名） · PUZ6 | 4 |  /  /  /  | -37.896524, 144.748476 | osm:way/503287279 |
| B | Little River Reserve Tennis Courts · PPRZ | 2 |  /  /  /  | -37.96222, 144.496862 | osm:way/556979228 |
| B | Blackwood Drive Recreation Reserve Tennis Court · PPRZ | 1 |  /  /  /  | -37.692435, 144.573245 | osm:way/560602015 |
| B | West Melton Recreation Reserve Tennis Court · PPRZ | 1 |  /  /  /  | -37.68234, 144.56385 | osm:way/561655653 |
| B | West Melton Recreation Reserve Tennis Court · PPRZ | 1 |  /  /  /  | -37.681791, 144.564235 | osm:way/561655654 |
| B | Dennis Reserve Tennis Court · PPRZ | 1 |  /  /  /  | -37.859205, 144.895235 | osm:way/56629154 |
| B | Glen Huntly Park Tennis Court · PPRZ | 1 |  /  / yes / clay | -37.884682, 145.038839 | osm:way/60429953 |
| B | Surrey Park Tennis Court · PPRZ | 1 |  /  / yes / syn | -37.827134, 145.117192 | osm:way/61860298 |
| B | Wandin East Recreation Reserve Tennis Court · PPRZ | 1 |  /  /  /  | -37.815152, 145.458078 | osm:way/636433240 |
| B | Narre Warren East Football & Cricket Ground Tennis Court · PPRZ | 1 |  /  /  /  | -37.964079, 145.362306 | osm:way/93287896 |
| B | Melton South Recreation Reserve Tennis Courts · PPRZ | 4 |  /  /  / hard | -37.70771, 144.576166 | osm:way/949920806 |
| B | Dalton Reserve Tennis Courts · PPRZ | 3 |  /  /  /  | -38.002157, 145.342585 | osm:way/953083232 |
| B | Braybrook Park Tennis Courts · PPRZ | 2 |  /  /  /  | -37.786358, 144.856483 | osm:way/976552821 |
| B | Colman Park Tennis Court · PPRZ | 1 |  /  /  /  | -37.767005, 145.239039 | osm:way/982381534 |
| B | Arch Brown Reserve Tennis Court · PPRZ | 1 |  /  /  /  | -38.026677, 145.356112 | osm:way/997369537 |

## 待人工清单（不导入）
| 档 | 名字 | 片 | 费用 / 预约 / 灯 / 地面 | 位置 | 来源 |
|---|---|---|---|---|---|
| M | （无名） · TRZ2 | 3 |  /  /  /  | -37.83326, 145.056762 | osm:way/1000816018 | 州政府分区是乡村或其他（待人工）
| M | Berwick Springs Parkland Tennis Court · TRZ2 | 1 |  /  /  /  | -38.069253, 145.326572 | osm:way/1002576167 | 州政府分区是乡村或其他（待人工）
| M | Eastern Freeway Linear Reserve Tennis Court · GRZ3 | 1 |  /  /  /  | -37.799098, 145.143239 | osm:way/1024415997 | 州政府分区是住宅区（待人工）
| M | （无名） · R1Z | 1 |  /  /  /  | -38.163216, 145.15219 | osm:way/1028579482 | 州政府分区是乡村或其他（待人工）
| M | Gillies Court Tennis Courts · NRZ7 | 2 |  /  / no / clay | -37.945364, 145.047025 | osm:way/1038199862 | 州政府分区是住宅区（待人工）
| M | Doreen Recreation Reserve Tennis Courts · GRZ1 | 2 |  /  /  /  | -37.604398, 145.137992 | osm:way/1042239558 | 州政府分区是住宅区（待人工）
| M | Maidstone Park Tennis Courts · GRZ1 | 2 |  /  /  /  | -37.788445, 144.875776 | osm:way/1053985990 | 州政府分区是住宅区（待人工）
| M | （无名） · GRZ1 | 1 |  /  /  /  | -38.390049, 145.148996 | osm:way/1055128010 | 州政府分区是住宅区（待人工）
| M | Somers Koala Reserve Tennis Court · GRZ1 | 1 |  /  /  /  | -38.390744, 145.153217 | osm:way/1055128082 | 州政府分区是住宅区（待人工）
| M | Drummond Reserve Tennis Court · GRZ1 | 1 |  /  /  / hard | -37.653931, 144.890234 | osm:way/1058424519 | 州政府分区是住宅区（待人工）
| M | Halley Supple Reserve Tennis Courts · TRZ2 | 2 |  /  / yes / syn | -37.729305, 145.381433 | osm:way/1063430908 | 州政府分区是乡村或其他（待人工）
| M | Golden Sun Moth Park Tennis Courts · CDZ1 | 2 |  /  /  /  | -37.57382, 144.914661 | osm:way/1066884624 | 州政府分区是新区或其他公共用地（待人工）
| M | Mullum Mullum Creek Linear Park Tennis Courts · LDRZ | 3 |  /  /  /  | -37.786494, 145.196762 | osm:way/1075827926 | 州政府分区是住宅区（待人工）
| M | Mullum Drive Reserve Tennis Court · LDRZ | 1 |  /  /  /  | -37.779892, 145.188908 | osm:way/1075828012 | 州政府分区是住宅区（待人工）
| M | （无名） · GRZ1 | 1 |  /  /  /  | -38.055519, 145.481814 | osm:way/1078263135 | 州政府分区是住宅区（待人工）
| M | （无名） · TRZ2 | 4 |  /  /  /  | -37.834799, 144.979327 | osm:way/1089014219 | 州政府分区是乡村或其他（待人工）
| M | Epping Recreation Reserve Tennis Courts · TRZ2 | 2 |  /  /  /  | -37.638814, 145.025887 | osm:way/1097513700 | 州政府分区是乡村或其他（待人工）
| M | Homestead Run Reserve Tennis Courts · NRZ5 | 2 |  /  /  / hard | -37.88591, 144.758391 | osm:way/1103976617 | 州政府分区是住宅区（待人工）
| M | （无名） · CDZ1 | 2 |  /  /  /  | -37.593866, 144.907329 | osm:way/1116237315 | 州政府分区是新区或其他公共用地（待人工）
| M | （无名） · NRZ1 | 1 |  /  /  /  | -37.676889, 145.122597 | osm:way/1123063185 | 州政府分区是住宅区（待人工）
| M | （无名） · NRZ1 | 1 |  /  /  /  | -37.677246, 145.122359 | osm:way/1123063188 | 州政府分区是住宅区（待人工）
| M | Maryknoll Reserve Tennis Courts · GWZ1 | 2 |  /  /  /  | -38.037108, 145.603982 | osm:way/1148122795 | 州政府分区是乡村或其他（待人工）
| M | Candlebark Park Tennis Court · LDRZ | 1 |  /  /  /  | -37.747522, 145.140494 | osm:way/1149353130 | 州政府分区是住宅区（待人工）
| M | （无名） · UGZ4 | 1 |  /  /  /  | -37.526346, 144.914061 | osm:way/1175506563 | 州政府分区是新区或其他公共用地（待人工）
| M | Gruyere Recreation Reserve Tennis Court · TRZ2 | 1 |  /  /  /  | -37.731732, 145.445261 | osm:way/1204367963 | 州政府分区是乡村或其他（待人工）
| M | Warringine Park Tennis Court · TRZ2 | 1 |  /  /  /  | -38.327279, 145.17994 | osm:way/1207732968 | 州政府分区是乡村或其他（待人工）
| M | （无名） · LDRZ | 1 |  /  /  /  | -37.789478, 145.211471 | osm:way/1222461973 | 州政府分区是住宅区（待人工）
| M | The Greenway Reserve Tennis Court · CDZ1 | 1 |  /  /  /  | -37.607852, 144.915813 | osm:way/1224687656 | 州政府分区是新区或其他公共用地（待人工）
| M | （无名） · GRZ1 | 1 |  /  /  /  | -37.62945, 145.08652 | osm:way/1230845269 | 州政府分区是住宅区（待人工）
| M | （无名） · NRZ1 | 4 |  /  /  /  | -37.925636, 145.039006 | osm:way/1234992777 | 州政府分区是住宅区（待人工）
| M | Toolern Vale Recreation Reserve Tennis Court · GWZ | 1 |  /  /  / hard | -37.608028, 144.596004 | osm:way/124018282 | 州政府分区是乡村或其他（待人工）
| M | （无名） · PRZ1 | 1 |  /  /  /  | -37.84676, 145.110887 | osm:way/1245231899 | 州政府分区是乡村或其他（待人工）
| M | Fritsch Holzer Park Tennis Courts · TRZ2 | 3 |  /  /  /  | -37.828831, 145.052296 | osm:way/1253472442 | 州政府分区是乡村或其他（待人工）
| M | Lyndal Reserve Tennis Courts · GRZ3 | 3 |  /  /  /  | -37.75505, 145.176626 | osm:way/1259570851 | 州政府分区是住宅区（待人工）
| M | Truganina Progress Association Sports Ground Tennis Court · UGZ10 | 1 |  /  /  /  | -37.82317, 144.721585 | osm:way/1273004122 | 州政府分区是新区或其他公共用地（待人工）
| M | Mentone Racecourse Reserve Tennis Court · NRZ7 | 1 |  /  / no / hard | -37.979231, 145.078744 | osm:way/1295264185 | 州政府分区是住宅区（待人工）
| M | （无名） · TRZ2 | 2 |  /  /  /  | -38.001451, 145.212745 | osm:way/1304754401 | 州政府分区是乡村或其他（待人工）
| M | Hothlyn Reserve Tennis Court · GRZ1 | 1 |  /  /  / hard | -37.610155, 144.935455 | osm:way/1304776404 | 州政府分区是住宅区（待人工）
| M | Stratford Close Reserve Tennis Court · TRZ2 | 1 |  /  /  /  | -38.237053, 145.170811 | osm:way/1311648877 | 州政府分区是乡村或其他（待人工）
| M | （无名） · TRZ2 | 1 |  /  / no / clay | -37.809345, 145.06211 | osm:way/1331861714 | 州政府分区是乡村或其他（待人工）
| M | Greenvale Drive Reserve Tennis Court · GRZ1 | 1 | free /  /  /  | -37.641685, 144.896373 | osm:way/1341977280 | 州政府分区是住宅区（待人工）
| M | Sandhurst Tennis Courts · CDZ1 | 3 |  /  /  /  | -38.078992, 145.20966 | osm:way/1356299848 | 州政府分区是新区或其他公共用地（待人工）
| M | （无名） · GRZ1 | 2 |  /  /  /  | -37.885423, 144.751137 | osm:way/1364927230 | 州政府分区是住宅区（待人工）
| M | Chandella Reserve Tennis Courts · TRZ2 | 2 |  /  /  /  | -37.861295, 145.253052 | osm:way/1384823142 | 州政府分区是乡村或其他（待人工）
| M | （无名） · ACZ2 | 3 |  /  /  /  | -37.756067, 145.072413 | osm:way/138525206 | 州政府分区是新区或其他公共用地（待人工）
| M | Seasons Park Tennis Courts · GRZ1 | 2 |  /  /  /  | -37.843518, 144.693114 | osm:way/1427253494 | 州政府分区是住宅区（待人工）
| M | Hays Paddock Tennis Court · TRZ2 | 1 |  /  / no /  | -37.791318, 145.057303 | osm:way/1429431500 | 州政府分区是乡村或其他（待人工）
| M | Crib Point Recreation Reserve Tennis Court · GRZ1 | 1 |  /  /  /  | -38.360063, 145.205245 | osm:way/143518069 | 州政府分区是住宅区（待人工）
| M | Kalkallo Recreation Reserve Tennis Courts · UGZ5 | 4 |  /  /  /  | -37.531606, 144.960973 | osm:way/1466184050 | 州政府分区是新区或其他公共用地（待人工）
| M | Oaktree Avenue Park Tennis Court · UFZ | 1 |  /  /  /  | -37.88712, 144.619438 | osm:way/148784795 | 州政府分区是新区或其他公共用地（待人工）
| M | （无名） · NRZ1 | 1 |  /  /  /  | -37.696174, 145.179004 | osm:way/1531807352 | 州政府分区是住宅区（待人工）
| M | （无名） · LDRZ | 1 |  /  /  /  | -37.694631, 145.178714 | osm:way/1531807353 | 州政府分区是住宅区（待人工）
| M | （无名） · GRZ1 | 1 |  /  /  /  | -37.697975, 145.159811 | osm:way/1531812620 | 州政府分区是住宅区（待人工）
| M | Brighton Coastal Reserve Tennis Court · NRZ3 | 1 |  /  /  /  | -37.90486, 144.984591 | osm:way/1531889544 | 州政府分区是住宅区（待人工）
| M | （无名） · CDZ1 | 1 |  /  /  /  | -38.408953, 144.858366 | osm:way/1534180101 | 州政府分区是新区或其他公共用地（待人工）
| M | （无名） · GRZ1 | 1 |  /  /  /  | -37.801707, 145.295216 | osm:way/1545116991 | 州政府分区是住宅区（待人工）
| M | Montgomery Reserve Tennis Courts · R1Z | 2 |  /  /  /  | -37.756384, 144.931653 | osm:way/1559937414 | 州政府分区是乡村或其他（待人工）
| M | Bradshaw Reserve Tennis Courts · R1Z | 2 |  /  / no / hard | -37.752526, 144.893883 | osm:way/1587309865 | 州政府分区是乡村或其他（待人工）
| M | （无名） · TRZ2 | 1 |  /  /  /  | -37.824269, 145.068174 | osm:way/208046909 | 州政府分区是乡村或其他（待人工）
| M | Winchester Avenue Reserve Tennis Court · GRZ5 | 1 |  /  /  /  | -37.643431, 145.044058 | osm:way/246313006 | 州政府分区是住宅区（待人工）
| M | Otway Street Reserve Tennis Court · TRZ2 | 1 |  /  /  / hard | -37.893873, 145.249302 | osm:way/27727511 | 州政府分区是乡村或其他（待人工）
| M | Flamingo Reserve Tennis Courts · NRZ4 | 2 |  /  /  /  | -37.868606, 145.22286 | osm:way/28594622 | 州政府分区是住宅区（待人工）
| M | Kurunjang Recreation Reserve Tennis Court · GRZ1 | 1 |  /  /  /  | -37.673993, 144.584722 | osm:way/288397236 | 州政府分区是住宅区（待人工）
| M | Arnolds Creek Recreation Reserve Tennis Courts · GRZ1 | 4 |  /  /  /  | -37.668097, 144.545767 | osm:way/292182436 | 州政府分区是住宅区（待人工）
| M | Cruden Farm Tennis Court · RCZ2 | 1 |  /  /  /  | -38.157079, 145.17907 | osm:way/321724236 | 州政府分区是乡村或其他（待人工）
| M | Mount Waverley Reserve Tennis Court · TRZ2 | 1 |  /  /  /  | -37.871942, 145.136242 | osm:way/366105641 | 州政府分区是乡村或其他（待人工）
| M | Sheahans Road Reserve Tennis Court · GRZ1 | 1 |  /  /  /  | -37.759601, 145.093457 | osm:way/402589212 | 州政府分区是住宅区（待人工）
| M | Gordons Road Reserve Tennis Courts · GRZ1 | 2 |  /  /  /  | -37.630589, 145.079109 | osm:way/437901779 | 州政府分区是住宅区（待人工）
| M | Yarrunga Reserve Tennis Court · GRZ1 | 1 |  /  /  /  | -37.774529, 145.270672 | osm:way/444883309 | 州政府分区是住宅区（待人工）
| M | Parkwood Green Reserve Tennis Courts · GRZ1 | 3 |  /  /  /  | -37.698499, 144.746192 | osm:way/45976143 | 州政府分区是住宅区（待人工）
| M | Lakesfield Reserve Tennis Court · NRZ4 | 1 |  /  /  /  | -37.913085, 145.278718 | osm:way/474067284 | 州政府分区是住宅区（待人工）
| M | Carlson Avenue Reserve Tennis Court · TRZ2 | 1 |  /  / no / hard | -37.904538, 145.124033 | osm:way/47654402 | 州政府分区是乡村或其他（待人工）
| M | Greaves Road Reserve Tennis Court · TRZ2 | 1 |  /  /  /  | -38.058025, 145.315078 | osm:way/51792740 | 州政府分区是乡村或其他（待人工）
| M | Charlie Grech Reserve Tennis Court · GRZ1 | 1 |  /  /  /  | -37.655074, 144.89793 | osm:way/531020350 | 州政府分区是住宅区（待人工）
| M | Milgate Park Tennis Court · GRZ3 | 1 |  /  /  /  | -37.776719, 145.170423 | osm:way/54356934 | 州政府分区是住宅区（待人工）
| M | Springlake Village Park Tennis Court · GRZ1 | 1 |  /  /  /  | -37.752528, 144.736858 | osm:way/562583557 | 州政府分区是住宅区（待人工）
| M | Jolong Park Tennis Court · TRZ2 | 1 |  /  /  /  | -38.045509, 145.151529 | osm:way/579228215 | 州政府分区是乡村或其他（待人工）
| M | Civic Reserve Tennis Courts · TRZ2 | 4 |  /  /  /  | -38.236342, 145.054061 | osm:way/611798944 | 州政府分区是乡村或其他（待人工）
| M | Ryan's Reserve Tennis Courts · TRZ2 | 2 |  /  / yes / hard | -37.82726, 145.00985 | osm:way/663066427 | 州政府分区是乡村或其他（待人工）
| M | （无名） · UGZ7 | 1 |  /  /  /  | -38.109913, 145.33594 | osm:way/694435727 | 州政府分区是新区或其他公共用地（待人工）
| M | Fitzwilliam Reserve Tennis Court · UGZ7 | 1 |  /  /  /  | -38.11498, 145.332355 | osm:way/738882562 | 州政府分区是新区或其他公共用地（待人工）
| M | Centennial Park Drive Reserve Tennis Court · CDZ1 | 1 |  /  /  /  | -37.582915, 144.918092 | osm:way/802356291 | 州政府分区是新区或其他公共用地（待人工）
| M | Greens Tennis Court · NRZ1 | 1 |  /  /  /  | -37.993795, 145.15831 | osm:way/808623448 | 州政府分区是住宅区（待人工）
| M | Botanica Springs Park Tennis Court · GRZ1 | 1 |  /  /  /  | -37.696848, 144.549381 | osm:way/825804824 | 州政府分区是住宅区（待人工）
| M | Annadale Community Park Tennis Court · UGZ4 | 1 |  /  /  /  | -37.538134, 144.897601 | osm:way/847019298 | 州政府分区是新区或其他公共用地（待人工）
| M | Packer Park Tennis Court · TRZ2 | 1 |  /  / no / hard | -37.900449, 145.060256 | osm:way/883987894 | 州政府分区是乡村或其他（待人工）
| M | （无名） · MUZ | 2 |  /  /  /  | -37.792527, 144.545692 | osm:way/946742867 | 州政府分区是住宅区（待人工）
| M | （无名） · GRZ1 | 1 |  /  /  /  | -37.563716, 144.735638 | osm:way/954603988 | 州政府分区是住宅区（待人工）
| M | Esplanade Park Tennis Court · GRZ1 | 1 |  /  /  /  | -37.719987, 144.741681 | osm:way/962234724 | 州政府分区是住宅区（待人工）
| M | Delamere Drive Reserve Tennis Court · NRZ1 | 1 |  /  /  /  | -37.759396, 145.304387 | osm:way/983085502 | 州政府分区是住宅区（待人工）
| M | Sugar Gum Reserve Tennis Court · NRZ1 | 1 |  /  /  /  | -37.697618, 144.735527 | osm:way/986326726 | 州政府分区是住宅区（待人工）
| M | Stony Hill Creek Linear Reserve Tennis Court · NRZ1 | 1 |  /  /  /  | -37.693364, 144.735845 | osm:way/986326730 | 州政府分区是住宅区（待人工）
| M | （无名） · GRZ1 | 1 |  /  /  /  | -38.050724, 145.289622 | osm:way/98839937 | 州政府分区是住宅区（待人工）
| M | （无名） · GRZ1 | 1 |  /  /  /  | -38.051124, 145.288639 | osm:way/98839954 | 州政府分区是住宅区（待人工）
| M | Fawkner Park Tennis Court · TRZ2 | 1 |  /  /  /  | -37.840557, 144.97854 | osm:way/991043307 | 州政府分区是乡村或其他（待人工）
| M | Cameron Way Reserve Tennis Courts · GRZ1 | 2 |  /  /  /  | -38.206113, 145.083287 | osm:way/998090166 | 州政府分区是住宅区（待人工）

位置信息 © OpenStreetMap contributors（ODbL）；规划分区 © State of Victoria（CC BY 4.0）。
