import base64, io, math, random, re
from pathlib import Path
from lib import *

META = dict(id=296, slug='ink-new-year', title='新年新气象', lines=['新年新气象', '二〇二七，球场见。'],
            style=['水墨', '节令'], tone='浅色', demo=False,
            concept='把墨尔本画成山水：楼群起伏成峰、云雾穿行、红日升起，大道蜿蜒入城；路旁平台上两个人正在打球。',
            use='元旦 / 新年祝福，朋友圈与小红书')

# 书法标题字形轮廓：Ma Shan Zheng（SIL OFL），只嵌用到的字
GLYPHS = {"新": "M218 241Q218 251 230 241Q232 237 236 234Q243 224 242.5 185.0Q242 146 245 129Q247 118 246.0 112.0Q245 106 238 95Q228 79 213 75Q204 72 199.5 73.5Q195 75 186 84Q168 101 167 148Q167 160 181.5 188.0Q196 216 209 228Q218 237 218 241ZM272 603Q274 606 286.0 605.5Q298 605 307 603Q314 600 328 590Q337 583 339.0 577.5Q341 572 341 553Q341 527 332.5 519.0Q324 511 312 516Q303 519 292.0 532.5Q281 546 280 552Q280 558 275 565Q271 570 269.5 585.0Q268 600 272 603ZM723 762Q733 775 735.5 775.0Q738 775 752.0 766.0Q766 757 780 749Q804 739 796 709Q794 701 789.5 695.5Q785 690 771 683L700 646L625 604Q597 589 577 576Q519 534 523 550Q525 555 521 555Q512 555 519 566Q520 568 523 571Q530 578 548.5 590.5Q567 603 576.0 611.5Q585 620 612.0 643.5Q639 667 656 685Q714 747 723 762ZM312 811Q312 820 317.5 821.5Q323 823 343 818Q360 814 369.0 807.5Q378 801 399 780Q422 758 424 743L427 727L446 729Q464 731 482 735Q494 736 499.0 734.0Q504 732 513 724Q542 700 529 682Q524 673 514.5 673.0Q505 673 505.0 669.5Q505 666 508 666Q512 666 520.0 651.0Q528 636 528 628Q528 615 514.5 595.5Q501 576 465 538Q440 514 449 513Q451 513 454 514Q464 516 520.0 520.0Q576 524 579.5 526.0Q583 528 583 544Q583 553 584.5 556.5Q586 560 592 560Q602 560 611.5 550.5Q621 541 626 526L634 492Q638 478 644.5 475.5Q651 473 667 478Q683 483 696.0 486.5Q709 490 711.5 496.0Q714 502 717.5 510.5Q721 519 718.5 523.5Q716 528 721.5 528.0Q727 528 734 536Q738 544 741.5 543.0Q745 542 768 530Q777 525 788 514Q795 508 800.0 507.0Q805 506 819 508Q838 512 858.5 510.5Q879 509 884 509Q895 508 904.5 488.5Q914 469 910 456Q907 448 895.5 435.0Q884 422 881 422Q878 422 859.5 430.5Q841 439 820 436Q804 432 800.0 429.5Q796 427 794 418Q791 404 789.0 311.5Q787 219 785 200Q780 157 778 70Q777 28 772.5 19.0Q768 10 768 -1Q768 -13 748 -59Q725 -112 723 -112Q721 -112 715 -114Q713 -116 712 -110Q708 -94 709 148Q711 413 707.5 416.5Q704 420 681.5 412.0Q659 404 650 396Q638 386 633 318Q631 295 622.5 262.0Q614 229 608 216Q597 195 564.5 154.0Q532 113 501 81Q479 59 447.0 39.5Q415 20 408 25Q404 30 411 34Q420 42 448.5 81.5Q477 121 477 127Q477 130 483 136Q490 141 488.5 146.0Q487 151 478 151Q468 151 456 165L431 194L419 208L418 192Q417 126 408 88Q397 33 387 33Q383 33 382.5 26.0Q382 19 369.0 1.5Q356 -16 350 -17Q344 -19 338.0 -4.5Q332 10 316.0 24.0Q300 38 300.0 43.0Q300 48 294.5 53.0Q289 58 290 77L291 96L311 104Q332 110 333 112Q338 118 343.5 185.0Q349 252 348 297Q348 301 345.0 301.5Q342 302 331 299Q314 295 306.5 289.5Q299 284 292.0 284.0Q285 284 274.0 274.0Q263 264 252 266Q230 269 215 283Q211 287 213 288Q218 290 217 298Q217 301 222.0 306.0Q227 311 242 318Q261 328 299.0 341.5Q337 355 346 355Q351 355 351.5 370.0Q352 385 358 408Q365 440 360.5 443.5Q356 447 327 434Q300 422 288.5 422.0Q277 422 261.0 414.5Q245 407 228 404Q203 400 176 372Q165 359 148.0 359.0Q131 359 123.5 368.5Q116 378 102.0 386.5Q88 395 88.0 406.5Q88 418 93.0 418.0Q98 418 104 423Q116 434 191 454Q317 485 336 494Q352 500 384.0 533.0Q416 566 425 586Q436 608 446.5 627.0Q457 646 459.5 660.5Q462 675 466.0 679.5Q470 684 464 687Q457 689 401.5 682.5Q346 676 337.0 672.5Q328 669 319.5 669.0Q311 669 305 664Q298 658 279.5 652.0Q261 646 256 648Q249 651 249 665Q249 675 252.0 679.0Q255 683 268 688Q287 695 315 705Q332 710 337.5 713.5Q343 717 341 720Q338 726 332.5 743.5Q327 761 319.5 780.5Q312 800 312 811ZM543 459Q470 466 413 457Q387 452 387 447Q387 445 395 443Q415 437 414 396Q413 375 415.5 372.5Q418 370 432 374Q450 381 474.5 381.5Q499 382 507 375Q520 368 525.0 356.0Q530 344 527 335Q521 316 488 321L459 326Q448 329 433 322Q422 318 420.0 314.5Q418 311 418 299Q418 282 416 268Q414 259 414.5 258.0Q415 257 421.0 262.0Q427 267 430.5 267.0Q434 267 447 261Q462 253 475 253Q488 253 500.0 249.0Q512 245 512 240Q512 235 520 219L527 204L537 224Q546 243 555 298Q574 419 570 429Q568 436 565 446Q564 454 560.5 456.0Q557 458 543 459Z", "年": "M553 744Q562 744 567.0 749.0Q572 754 596.5 753.5Q621 753 645 747Q679 740 685.5 717.5Q692 695 665 682Q655 676 638 682Q622 684 594.0 684.0Q566 684 538.5 680.5Q511 677 511 673Q511 671 528 659Q545 647 555.5 626.0Q566 605 566 584Q566 561 569.5 557.0Q573 553 590 549Q639 536 647.5 531.0Q656 526 656 507Q656 488 647.0 481.5Q638 475 610 475Q579 474 575 472Q567 466 565 385L564 361H590Q794 367 802 371Q812 376 827.0 377.0Q842 378 849 373Q859 368 878 360Q897 354 910.5 344.5Q924 335 924.0 328.0Q924 321 918.0 309.0Q912 297 906 293Q901 288 874.5 289.5Q848 291 842.5 296.5Q837 302 766.0 304.5Q695 307 659 304Q615 300 590 299L564 298L562 212Q560 125 557.0 120.5Q554 116 552.0 57.0Q550 -2 544.5 -22.5Q539 -43 539.0 -55.5Q539 -68 533.0 -72.5Q527 -77 527.0 -82.0Q527 -87 515 -101L504 -114L494 -105Q483 -93 479.5 -49.5Q476 -6 476 157L477 289L450 287Q400 282 323 268Q281 261 260.0 258.0Q239 255 218.5 246.0Q198 237 191.5 237.0Q185 237 165 224Q148 211 138.5 211.5Q129 212 115 225Q103 236 95 240Q79 245 76.0 256.5Q73 268 87 276Q119 290 142 294Q160 297 183.0 304.5Q206 312 245.5 318.0Q285 324 294 328L303 331L301 446Q299 561 303 566Q316 581 349 559Q363 549 365.5 544.5Q368 540 369 523Q370 500 373.5 500.0Q377 500 404.5 509.5Q432 519 454.5 524.0Q477 529 478.0 533.0Q479 537 483.5 592.0Q488 647 493.0 653.0Q498 659 501 667Q503 672 498 672Q494 671 457 662Q436 658 430.0 658.0Q424 658 412 666Q403 670 395.5 677.0Q388 684 385.0 690.0Q382 696 385 697Q400 707 467.5 725.5Q535 744 553 744ZM381 476Q380 485 374 488Q371 489 370.0 455.5Q369 422 371.0 386.5Q373 351 377 347Q382 342 427.0 346.5Q472 351 475.5 353.0Q479 355 479 406V457H469Q458 457 446.5 449.0Q435 441 426 441Q417 441 399.5 455.0Q382 469 381 476ZM328 807Q329 812 332.5 817.5Q336 823 354 821Q369 820 379.0 812.5Q389 805 402 784L414 768L405 752Q397 734 384 718L335 654Q299 606 295.0 606.0Q291 606 278 594Q271 585 248.5 570.0Q226 555 223 555Q221 555 202 543Q166 517 150 520Q147 522 147 524Q147 528 178 563Q202 587 228.0 619.5Q254 652 258 661Q270 687 297 730Q314 756 319.5 769.0Q325 782 328 807Z", "气": "M476 432Q530 439 532.0 441.5Q534 444 542.0 441.5Q550 439 559.5 439.0Q569 439 577 421L585 403L576 372Q568 341 564 329Q558 308 561.0 248.0Q564 188 573 170Q576 163 576 156Q576 151 592.5 127.0Q609 103 620 92Q630 82 650.0 72.0Q670 62 681 55Q693 46 716.5 40.0Q740 34 752 38Q785 43 807 68Q816 78 822.5 94.5Q829 111 845 166Q855 198 861 172Q865 155 865 124Q865 94 866.5 85.0Q868 76 874 69Q897 41 902 10Q904 -2 898.5 -14.5Q893 -27 893 -34Q893 -49 875.5 -69.5Q858 -90 836 -100Q822 -107 812.0 -108.5Q802 -110 777 -110Q738 -110 714 -101Q687 -91 653.5 -72.5Q620 -54 606 -42Q590 -28 580 -23Q564 -12 543 24Q517 68 498 115L487 146Q481 157 479 215Q475 299 494 365Q498 380 493 383Q488 388 465.5 385.5Q443 383 424 377Q404 371 380 367Q355 363 315.0 345.5Q275 328 260 315Q252 309 239 301L212 284Q198 275 185 276Q172 278 168.5 282.0Q165 286 163 301Q160 317 170 327Q178 335 231.5 363.0Q285 391 291 391Q295 391 315 399Q344 412 476 432ZM430 585Q447 588 461.0 594.5Q475 601 494.5 600.5Q514 600 520 593Q528 585 531 562Q532 546 531.0 542.0Q530 538 522 531Q511 522 498 525Q488 527 460.5 521.5Q433 516 418 510Q373 488 358.0 484.5Q343 481 329 490Q317 497 315 511Q312 529 314.0 534.5Q316 540 328 548Q341 557 376.5 570.0Q412 583 430 585ZM508 756Q522 761 526 755Q529 751 539 751Q550 751 561.5 744.0Q573 737 575 729Q577 719 575 697Q574 677 563.5 671.0Q553 665 516 664Q488 663 477.0 661.0Q466 659 447 649Q418 635 411 635Q396 635 375 654Q364 665 363.5 682.0Q363 699 374 705Q388 714 417.5 724.5Q447 735 465 738Q490 743 496.5 748.5Q503 754 508 756ZM302 816Q313 823 343 803Q366 788 371.5 778.0Q377 768 372 755Q367 741 352.0 724.0Q337 707 312 670Q289 639 261.0 609.0Q233 579 214 565Q193 550 136 494Q112 471 104.5 471.0Q97 471 97.0 472.5Q97 474 135.5 526.5Q174 579 193 608L232 668Q252 700 252.0 701.5Q252 703 263.5 722.0Q275 741 282 766Q296 812 302 816Z", "象": "M387 821Q402 826 424 808Q437 796 440.5 796.0Q444 796 444 789Q444 781 454.0 780.5Q464 780 476 786Q490 794 502.0 792.0Q514 790 534 776Q590 741 584 725Q581 717 582 713Q585 705 566.5 694.0Q548 683 528 679Q513 677 502.5 667.5Q492 658 462.5 642.0Q433 626 433 624Q440 623 485.5 623.5Q531 624 585.0 625.5Q639 627 640 629Q644 630 657.5 632.5Q671 635 699.0 621.0Q727 607 734 607Q743 607 752.0 595.0Q761 583 761 572Q761 558 757.0 555.5Q753 553 753.0 547.0Q753 541 740.0 525.5Q727 510 724 510Q719 510 719.0 503.0Q719 496 715 493Q710 491 703.0 474.5Q696 458 696 450Q696 443 684.0 431.5Q672 420 672.0 415.0Q672 410 668.5 410.0Q665 410 658.5 398.5Q652 387 644.5 387.0Q637 387 637.0 379.5Q637 372 631.5 372.0Q626 372 626.0 355.0Q626 338 614.0 326.5Q602 315 592.0 313.0Q582 311 567.0 299.5Q552 288 531.0 275.0Q510 262 510 260Q510 255 547.5 226.5Q585 198 620 176Q648 158 695.5 137.5Q743 117 757 117Q764 117 768.5 111.5Q773 106 788 102Q806 96 836.0 81.0Q866 66 867 60Q870 55 863.0 47.0Q856 39 850 41Q844 43 809.5 29.0Q775 15 769 10Q754 -7 725.5 -4.5Q697 -2 663 18Q636 36 631 36Q626 36 606.0 52.0Q586 68 578 77Q568 90 546.0 107.5Q524 125 504.0 147.0Q484 169 479.5 165.5Q475 162 477.0 120.5Q479 79 475 55L468 12Q464 -3 453.0 -33.0Q442 -63 436 -73Q429 -83 406.0 -99.0Q383 -115 375.0 -115.0Q367 -115 362.5 -106.5Q358 -98 355.5 -95.5Q353 -93 345 -81Q339 -72 322.5 -62.5Q306 -53 298 -53Q294 -53 294.0 -49.5Q294 -46 276.0 -37.5Q258 -29 248.5 -11.5Q239 6 243.5 8.5Q248 11 247 15Q245 25 250 24Q253 23 262 17Q278 5 289.0 1.5Q300 -2 321 -2Q348 -2 364.5 9.0Q381 20 397 51Q404 67 410.5 94.0Q417 121 417.5 138.5Q418 156 412 159Q404 159 357 116Q343 101 296 70L240 32Q178 -11 178 5Q178 8 198 26Q225 53 265.5 97.0Q306 141 316 155Q329 173 333 177Q366 206 373 222Q374 224 372 224Q372 224 370 223Q331 200 273 154Q239 126 200.0 99.5Q161 73 151 72Q138 71 135.0 69.0Q132 67 132 71Q132 75 154.5 97.5Q177 120 206 140Q238 164 261 189L316 246Q362 293 366 279Q368 275 373.0 275.0Q378 275 384.0 263.0Q390 251 388 246Q386 241 392.5 241.0Q399 241 397 251Q393 263 382.0 275.0Q371 287 359.0 292.5Q347 298 341.5 296.5Q336 295 321 280Q311 270 290.5 257.0Q270 244 262 235Q238 213 190 181Q157 160 155 170Q155 182 227 252Q313 335 339 376Q349 391 356 400Q363 405 363.0 406.5Q363 408 358 409Q351 411 325 392L297 374L283 381L267 386V369Q267 356 265.5 354.0Q264 352 256 354Q247 356 239.0 362.5Q231 369 231 374Q231 378 227.0 380.5Q223 383 217.5 399.0Q212 415 207.0 428.5Q202 442 202.0 447.0Q202 452 188 488Q176 516 176.5 528.5Q177 541 191 544Q200 546 205 551Q213 561 335 600Q357 607 368 622Q387 649 417 680Q432 695 446.0 716.5Q460 738 459 743Q458 753 447.0 756.0Q436 759 429.0 752.5Q422 746 417.0 746.0Q412 746 393 726Q336 668 312 658Q300 652 286.5 641.5Q273 631 269.5 631.0Q266 631 245.5 617.0Q225 603 223 603Q216 603 241 636Q244 639 246 641Q260 659 296.5 697.0Q333 735 333.0 738.5Q333 742 343.5 758.5Q354 775 358 789Q366 812 387 821ZM612 577Q600 580 530.0 581.5Q460 583 459 581Q458 579 458.5 553.0Q459 527 460 516Q460 512 469 511Q533 508 533 489Q533 484 538.5 482.0Q544 480 544 463Q544 452 542.0 448.5Q540 445 530 440Q514 432 488 432Q452 434 409 422Q399 419 397.5 417.0Q396 415 400 410Q406 404 406.0 400.5Q406 397 411.0 391.0Q416 385 418.5 373.0Q421 361 411.5 352.5Q402 344 399 344Q388 344 398 338Q402 335 409 333Q419 330 436.0 317.0Q453 304 453 299Q453 283 481 309Q507 331 518 353Q532 379 536.0 385.5Q540 392 546 396Q556 403 565 400Q573 399 574.0 401.5Q575 404 575 424Q574 450 583.5 470.0Q593 490 597.5 494.5Q602 499 602.0 506.0Q602 513 608.0 518.0Q614 523 614.0 532.5Q614 542 620 553Q626 565 624.0 569.5Q622 574 612 577ZM365 552Q367 564 361 564Q353 564 305 547Q270 534 247.5 520.5Q225 507 225 497Q225 488 240 455Q244 448 244.0 445.0Q244 442 247 431Q250 424 251.5 423.5Q253 423 260 429Q267 436 296.5 450.0Q326 464 343 470L357 475L359 508Q363 540 365 552Z"}

S = 2                                   # 2 倍绘制
CW, CH = W * S, H * S
PAPER = (242, 238, 229)
INK, BLUE, WARM = (28, 33, 40), (72, 90, 108), (128, 108, 88)
np = Image = ImageDraw = ImageFilter = rng = None


def _deps():
    """出图时才加载 numpy / Pillow：build.py 列清单会导入全部海报，缺库不能拖垮别人。"""
    global np, Image, ImageDraw, ImageFilter, rng
    import numpy as np
    from PIL import Image, ImageDraw, ImageFilter
    rng = np.random.default_rng(296)


def noise(cell, oct=4):
    """分形值噪声，-1..1。"""
    out, amp, tot = np.zeros((CH, CW), np.float32), 1.0, 0.0
    for _ in range(oct):
        c = max(1, int(cell))
        a = rng.random((CH // c + 3, CW // c + 3)).astype(np.float32)
        im = Image.fromarray(a, 'F').resize(((CW // c + 3) * c, (CH // c + 3) * c), Image.BICUBIC)
        out += amp * (np.asarray(im)[:CH, :CW] - .5) * 2
        tot += amp
        amp *= .55
        cell /= 2.2
    return out / tot


class Painter:
    def __init__(self):
        self.img = np.ones((CH, CW, 3), np.float32) * np.array(PAPER, np.float32)
        self.nx, self.ny = noise(90), noise(90)
        self.fx, self.fy = noise(14, 3), noise(14, 3)
        self.cloud, self.grain = noise(220), noise(5, 2)
        self.yy, self.xx = np.mgrid[0:CH, 0:CW].astype(np.float32)

    def box(self, m, pad):
        bb = m.getbbox()
        if not bb:
            return None
        pad = int(pad * S) + 2
        return (max(0, bb[0] - pad), max(0, bb[1] - pad), min(CW, bb[2] + pad), min(CH, bb[3] + pad))

    def lay(self, mask, col, a, box):
        """正片叠底上墨。mask 0..1。"""
        x0, y0, x1, y1 = box
        m = np.clip(mask * a, 0, 1)[..., None]
        reg = self.img[y0:y1, x0:x1]
        reg *= (1 - m) + (np.array(col, np.float32) / 255) * m

    def wash(self, pts, col, a, rough=26, fine=4, blur=2.0, edge=.5, mott=.45, top=None, bot=None):
        """一遍淡墨：毛边 + 水渍积边 + 浓淡不匀。top/bot=(y0,y1) 在两高度间渐隐。"""
        m = Image.new('L', (CW, CH), 0)
        ImageDraw.Draw(m).polygon([(x * S, y * S) for x, y in pts], fill=255)
        box = self.box(m, rough + fine + (blur + 5) * 3)
        if not box:
            return
        x0, y0, x1, y1 = box
        k = (slice(y0, y1), slice(x0, x1))
        a_ = np.asarray(m)
        ix = np.clip(self.xx[k] + (self.nx[k] * rough + self.fx[k] * fine) * S, 0, CW - 1).astype(np.int32)
        iy = np.clip(self.yy[k] + (self.ny[k] * rough + self.fy[k] * fine) * S, 0, CH - 1).astype(np.int32)
        d = Image.fromarray(a_[iy, ix])
        v = np.asarray(d.filter(ImageFilter.GaussianBlur(blur * S)), np.float32) / 255
        wide = np.asarray(d.filter(ImageFilter.GaussianBlur((blur + 5) * S)), np.float32) / 255
        v = v + edge * np.clip(v - wide, 0, 1) * 1.6
        v *= 1 + mott * self.cloud[k] + .16 * self.grain[k]
        if top:
            v *= np.clip((self.yy[k] / S - top[0]) / (top[1] - top[0]), 0, 1)
        if bot:
            v *= np.clip((bot[1] - self.yy[k] / S) / (bot[1] - bot[0]), 0, 1)
        self.lay(np.clip(v, 0, 1), col, a, box)

    def mask(self, fn, blur):
        m = Image.new('L', (CW, CH), 0)
        fn(ImageDraw.Draw(m), S)
        box = self.box(m, blur * 3 + 2)
        if not box:
            return None, None
        v = np.asarray(m.crop(box).filter(ImageFilter.GaussianBlur(blur * S)), np.float32) / 255
        return v, box

    def strokes(self, fn, col, a, blur=.5, dry=0.0):
        """fn(draw, S) 在蒙版上画线；dry>0 时按纸纹抠出飞白。"""
        v, box = self.mask(fn, blur)
        if box is None:
            return
        g = self.grain[box[1]:box[3], box[0]:box[2]]
        v = v * (1 + .2 * g)
        if dry:
            v = v * np.clip(1 - dry * np.clip(g * 2.4 + .3, 0, 1), 0, 1)
        self.lay(np.clip(v, 0, 1), col, a, box)


def bez(p0, p1, p2, p3, n=60):
    return [tuple((1 - t) ** 3 * p0[i] + 3 * (1 - t) ** 2 * t * p1[i] + 3 * (1 - t) * t * t * p2[i] + t ** 3 * p3[i] for i in (0, 1))
            for t in (k / n for k in range(n + 1))]


def brush(d, pts, w0, w1, hairs=None):
    """毛笔一笔：一束笔毛，各自略偏、偶尔断开。"""
    hairs = hairs or max(3, int(w0 * 1.3))
    for _ in range(hairs):
        off, ph = random.uniform(-.5, .5), random.uniform(0, 6)
        tone = random.randint(150, 255)
        line = []
        for i, (x, y) in enumerate(pts):
            t = i / (len(pts) - 1)
            a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
            dx, dy = b[0] - a[0], b[1] - a[1]
            L = math.hypot(dx, dy) or 1
            w = w0 + (w1 - w0) * t
            o = off * w + math.sin(t * 9 + ph) * .5
            line.append(((x - dy / L * o) * S, (y + dx / L * o) * S))
        cut = len(line) if random.random() > .3 else random.randint(len(line) // 2, len(line))
        d.line(line[:cut], fill=tone, width=max(1, int((w0 + w1) / 2 / hairs * 2.6 * S)), joint='curve')


def blob(cx, cy, rx, ry, n=18, j=.35):
    return [(cx + math.cos(i / n * 6.283) * rx * random.uniform(1 - j, 1 + j),
             cy + math.sin(i / n * 6.283) * ry * random.uniform(1 - j, 1 + j)) for i in range(n)]


def lines(p, segs, col, a, blur=.35, dry=0.0):
    """segs: [(点列, 起笔宽, 收笔宽)]"""
    p.strokes(lambda d, S: [brush(d, pts, w0, w1) for pts, w0, w1 in segs], col, a, blur=blur, dry=dry)


def solid(p, polys, col, a, blur=.3, ovals=()):
    """干净的实墨形（人物、球拍、网柱这类不能毛糙的东西）。"""
    def f(d, S):
        for q in polys:
            d.polygon([(x * S, y * S) for x, y in q], fill=255)
        for cx, cy, rx, ry in ovals:
            d.ellipse([(cx - rx) * S, (cy - ry) * S, (cx + rx) * S, (cy + ry) * S], fill=255)
    p.strokes(f, col, a, blur=blur)


def cover(p, fn, col=PAPER, a=1.0, blur=.5):
    """不透明覆盖（留白、球线、衣服底色）。"""
    v, box = p.mask(fn, blur)
    if box is None:
        return
    k = v[..., None] * a
    reg = p.img[box[1]:box[3], box[0]:box[2]]
    reg *= 1 - k
    reg += np.array(col, np.float32) * k


def limb(a, b, wa, wb):
    dx, dy = b[0] - a[0], b[1] - a[1]
    L = math.hypot(dx, dy) or 1
    nx, ny = -dy / L, dx / L
    return [(a[0] + nx * wa / 2, a[1] + ny * wa / 2), (b[0] + nx * wb / 2, b[1] + ny * wb / 2),
            (b[0] - nx * wb / 2, b[1] - ny * wb / 2), (a[0] - nx * wa / 2, a[1] - ny * wa / 2)]


def racket(p, grip, ang, L):
    """球拍按实物比例：全长 68.5cm，拍面 33×26cm，V 形拍喉 + 缠柄。ang 为拍柄指向（度，0 向右，-90 向上）。"""
    c, s_ = math.cos(math.radians(ang)), math.sin(math.radians(ang))
    P = lambda u, v: (grip[0] + (u * c - v * s_) * L, grip[1] + (u * s_ + v * c) * L)
    hc, a, b = .755, .245, .19
    head = [P(hc + a * math.cos(t / 48 * 6.283), b * math.sin(t / 48 * 6.283)) for t in range(49)]
    cover(p, lambda d, S: d.polygon([(x * S, y * S) for x, y in head], fill=255), (246, 243, 233), .55)

    def strings(d, S):
        for k in range(-4, 5):
            v = b * k / 5
            u = a * math.sqrt(1 - (v / b) ** 2)
            d.line([tuple(q * S for q in P(hc - u, v)), tuple(q * S for q in P(hc + u, v))], fill=255, width=2)
        for k in range(-5, 6):
            u = a * k / 6
            v = b * math.sqrt(1 - (u / a) ** 2)
            d.line([tuple(q * S for q in P(hc + u, -v)), tuple(q * S for q in P(hc + u, v))], fill=255, width=2)
    p.strokes(strings, INK, .55, blur=.15)

    def frame(d, S):
        q = lambda pts, w: d.line([(x * S, y * S) for x, y in pts], fill=255, width=max(1, int(w * L * S)), joint='curve')
        q(head + head[1:3], .034)
        q([P(.34, 0), P(.45, -.045), P(.535, -.12)], .028)
        q([P(.34, 0), P(.45, .045), P(.535, .12)], .028)
        d.polygon([(x * S, y * S) for x, y in limb(P(-.02, 0), P(.36, 0), .052 * L, .042 * L)], fill=255)
        d.polygon([(x * S, y * S) for x, y in limb(P(-.035, 0), P(.0, 0), .072 * L, .066 * L)], fill=255)
    p.strokes(frame, INK, .96, blur=.25)


def person(p, x, y, H_, shirt, pose):
    """背影球员。(x,y) 脚下中点，H_ 身高。"""
    P = lambda dx, dy: (x + dx * H_, y - dy * H_)
    serve = pose == 'serve'
    lift = .06 if serve else 0
    Q = lambda dx, dy: P(dx, dy + lift)
    p.wash(blob(x, y + 2, H_ * .2, H_ * .028, 24, .05), INK, .28, rough=1, fine=1, blur=2.5, edge=0)
    skin, dark = (234, 194, 158), INK
    if serve:
        legs = [(Q(-.045, .46), Q(-.085, .24), Q(-.07, .015)), (Q(.045, .46), Q(.095, .27), Q(.155, .09))]
        arms = [(Q(-.1, .74), Q(-.17, .87), Q(-.19, 1.02)), (Q(.105, .745), Q(.21, .81), Q(.19, .95))]
    else:
        legs = [(P(-.05, .45), P(-.13, .25), P(-.17, .015)), (P(.05, .45), P(.13, .25), P(.17, .015))]
        arms = [(P(-.11, .72), P(-.16, .58), P(-.04, .54)), (P(.11, .72), P(.17, .57), P(.07, .53))]
    for hip, knee, foot in legs:
        leg = [limb(hip, knee, H_ * .082, H_ * .055), limb(knee, foot, H_ * .055, H_ * .033)]
        cover(p, lambda d, S: [d.polygon([(u * S, v * S) for u, v in q], fill=255) for q in leg], skin, 1, .3)
        lines(p, [([hip, knee, foot], .8, .8)], (150, 104, 76), .35)
        solid(p, [], dark, .95, ovals=[(foot[0] + H_ * .008, foot[1], H_ * .04, H_ * .022)])
        cover(p, lambda d, S: d.line([((foot[0] - H_ * .026) * S, (foot[1] + H_ * .012) * S), ((foot[0] + H_ * .042) * S, (foot[1] + H_ * .012) * S)], fill=255, width=int(H_ * .012 * S)), (248, 246, 238))
    for sh, el, ha in arms:
        arm = [limb(sh, el, H_ * .052, H_ * .038), limb(el, ha, H_ * .038, H_ * .026)]
        cover(p, lambda d, S: [d.polygon([(u * S, v * S) for u, v in q], fill=255) for q in arm] + [d.ellipse([(ha[0] - H_ * .022) * S, (ha[1] - H_ * .022) * S, (ha[0] + H_ * .022) * S, (ha[1] + H_ * .022) * S], fill=255)], skin, 1, .3)
        lines(p, [([sh, el, ha], .7, .7)], (150, 104, 76), .35)
    torso = [Q(-.125, .765), Q(-.06, .8), Q(.06, .8), Q(.13, .765), Q(.105, .68), Q(.078, .52), Q(-.078, .52), Q(-.1, .68)]
    shorts = [Q(-.08, .53), Q(.08, .53), Q(.105, .39), Q(.015, .39), Q(0, .45), Q(-.015, .39), Q(-.105, .39)]
    for poly_, col in ((shorts, (52, 60, 72)), (torso, shirt)):
        cover(p, lambda d, S: d.polygon([(u * S, v * S) for u, v in poly_], fill=255), col, 1, .35)
        p.wash(poly_, INK, .16, rough=1.2, fine=1, blur=.6, edge=1.2, mott=.8)
        lines(p, [(poly_ + [poly_[0]], 1.5, 1.5)], INK, .6)
    cover(p, lambda d, S: d.polygon([(u * S, v * S) for u, v in limb(Q(0, .79), Q(0, .855), H_ * .045, H_ * .04)], fill=255), skin, 1, .3)
    head = Q(0, .895)
    solid(p, [], dark, .95, ovals=[(*head, H_ * .062, H_ * .068)])
    cover(p, lambda d, S: d.line([((head[0] - H_ * .058) * S, (head[1] - H_ * .018) * S), ((head[0] + H_ * .058) * S, (head[1] - H_ * .018) * S)], fill=255, width=int(H_ * .018 * S)), (248, 246, 238))
    tail = bez(Q(.03, .9), Q(.11, .93), Q(.15, .84), Q(.2, .86) if serve else Q(.1, .79), 20)
    lines(p, [(tail, H_ * .05, H_ * .008)], INK, .9)
    if serve:
        hand = arms[1][2]
        racket(p, (hand[0] + H_ * .006, hand[1] + H_ * .012), -76, H_ * .4)
    else:
        racket(p, P(.045, .53), -152, H_ * .4)


def tower(p, x, w, top, base, col, a, roof=0, win=True):
    """一座楼当一座峰来画：顶上墨浓、脚下化进云里；不透明，前后不叠影。"""
    R = {0: [(0, 0), (1, 0)], 1: [(0, 18), (1, -8)], 2: [(0, 16), (.28, 16), (.28, 0), (.72, 0), (.72, 16), (1, 16)],
         3: [(0, 14), (.5, -20), (1, 14)], 4: [(0, -6), (1, 14)]}[roof]
    pts = [(x + w * u, top + v) for u, v in R] + [(x + w, base), (x, base)]
    m = Image.new('L', (CW, CH), 0)
    ImageDraw.Draw(m).polygon([(u * S, v * S) for u, v in pts], fill=255)
    box = p.box(m, 6)
    x0, y0, x1, y1 = box
    k = (slice(y0, y1), slice(x0, x1))
    a_ = np.asarray(m)
    ix = np.clip(p.xx[k] + p.fx[k] * 2.2 * S, 0, CW - 1).astype(np.int32)
    iy = np.clip(p.yy[k] + p.fy[k] * 2.2 * S, 0, CH - 1).astype(np.int32)
    v = np.asarray(Image.fromarray(a_[iy, ix]).filter(ImageFilter.GaussianBlur(.7 * S)), np.float32) / 255
    depth = np.clip((p.yy[k] / S - top) / (base - top), 0, 1)
    ink = np.clip(a * (1.12 - depth * .72) * (1 + .55 * p.cloud[k] + .22 * p.grain[k]), 0, 1)[..., None]
    paint_ = np.array(PAPER, np.float32) * (1 - ink) + np.array(col, np.float32) * ink
    cov = (v * np.clip((1 - depth) * 2.6, 0, 1))[..., None]
    p.img[k] = p.img[k] * (1 - cov) + paint_ * cov
    # 侧锋提一笔轮廓，顶上点苔般的窗
    lines(p, [([(x + 1, top + R[0][1]), (x + 1.5, top + (base - top) * .62)], 2.6, .4)], INK, a * .8, dry=.55)
    lines(p, [([(u, v_) for u, v_ in pts[:len(R)]], 2, 1.4)], INK, a * .7, dry=.3)
    if win:
        def dots(d, S_):
            for cx in np.arange(x + 7, x + w - 5, 8.5):
                for cy in np.arange(top + 24, top + (base - top) * random.uniform(.25, .6), 11):
                    if random.random() > .34:
                        d.line([cx * S_, cy * S_, (cx + 3.6) * S_, cy * S_], fill=random.randint(120, 255), width=int(2.2 * S_))
        p.strokes(dots, INK, a * .5, blur=.4)
    if roof == 3:
        lines(p, [([(x + w / 2, top - 20), (x + w / 2, top - 58)], 1.8, .5)], INK, a)


def spire(p, x, base, h, a):
    lines(p, [(bez((x - h * .14, base), (x - h * .03, base - h * .3), (x - h * .008, base - h * .55), (x, base - h), 40), 6, .8),
              (bez((x + h * .14, base), (x + h * .03, base - h * .3), (x + h * .008, base - h * .55), (x, base - h), 40), 6, .8),
              ([(x - h * .066, base - h * .2), (x + h * .066, base - h * .2)], 2.2, 2.2), ([(x - h * .03, base - h * .4), (x + h * .03, base - h * .4)], 1.8, 1.8)], INK, a)


def grove(p, x0, x1, y, r, a):
    """脚下的树丛：浓淡点叶，像山脚的苔点。"""
    x = x0
    while x < x1:
        rr = r * random.uniform(.55, 1.3)
        yy_ = y + random.uniform(-7, 9)
        p.wash(blob(x, yy_, rr, rr * .72), random.choice((MOSS, JADE, (48, 66, 62))), a * random.uniform(.6, 1.2), rough=7, fine=5, blur=1.4, edge=1.0, mott=.8)
        x += rr * random.uniform(.9, 1.7)


def station(p, cx, base, k):
    """弗林德斯街车站：雾里露出的穹顶与钟。"""
    Q = lambda dx, dy: (cx + dx * k, base - dy * k)
    body = [Q(-58, 62), Q(58, 62), Q(58, 0), Q(-58, 0)]
    cover(p, lambda d, S_: d.polygon([(u * S_, v * S_) for u, v in body], fill=255), (222, 200, 168), .96, .8)
    p.wash(body, (170, 116, 70), .42, rough=2, fine=1.5, blur=.8, edge=1.0, mott=.6)
    dome = bez(Q(-34, 62), Q(-36, 120), Q(36, 120), Q(34, 62), 30)
    cover(p, lambda d, S_: d.polygon([(u * S_, v * S_) for u, v in dome], fill=255), (130, 164, 150), 1, .6)
    p.wash(dome, (44, 90, 88), .5, rough=1.5, fine=1, blur=.6, edge=.9)
    lines(p, [(dome, 2.4, 2.4), ([Q(-62, 62), Q(62, 62)], 3.6, 3), ([Q(0, 104), Q(0, 132)], 2.6, .6), ([Q(-58, 62), Q(-58, 4)], 2.4, .8), ([Q(58, 62), Q(58, 4)], 2.4, .8),
              (bez(Q(-22, 2), Q(-22, 52), Q(22, 52), Q(22, 2), 24), 2.6, 2.6)], INK, .75)
    c = Q(0, 50)
    cover(p, lambda d, S_: d.ellipse([(c[0] - 9) * S_, (c[1] - 9) * S_, (c[0] + 9) * S_, (c[1] + 9) * S_], fill=255))
    lines(p, [(blob(c[0], c[1], 9, 9, 28, 0) + [(c[0] + 9, c[1])], 1.6, 1.6), ([c, (c[0], c[1] - 6)], 1.4, .8), ([c, (c[0] + 5, c[1] + 1)], 1.4, 1)], INK, .9)


def veil(p, cx, cy, rx, ry, a=.9, blur=20):
    cover(p, lambda d, S_: d.ellipse([(cx - rx) * S_, (cy - ry) * S_, (cx + rx) * S_, (cy + ry) * S_], fill=255), PAPER, a, blur)


def pine(p, x, y, h, lean=0.0, a=.9):
    """松：斜干、层层平展的针叶。"""
    trunk = bez((x, y), (x + lean * h * .1, y - h * .35), (x + lean * h * .5, y - h * .55), (x + lean * h * .55, y - h), 30)
    lines(p, [(trunk, h * .07, h * .012)], INK, a, dry=.35)
    for i, (f, w) in enumerate(((.5, .44), (.66, .36), (.8, .3), (.93, .2), (1.02, .11))):
        tx, ty = trunk[min(30, int(f * 30))]
        side = -1 if i % 2 else 1
        cx, cy = tx + side * h * w * .35, ty - h * .01
        lines(p, [(bez((tx, ty + h * .04), (tx + side * h * w * .2, ty), (cx, cy), (cx + side * h * w * .35, cy + h * .015), 14), h * .016, h * .004)], INK, a)

        def needles(d, S_):
            for _ in range(int(h * w * 2.4)):
                nx = cx + random.uniform(-1, 1) * h * w * .75
                ny = cy + random.gauss(0, h * .016) - (1 - ((nx - cx) / (h * w * .75)) ** 2) * h * .03
                ang = random.uniform(-2.7, -.45)
                L = h * random.uniform(.03, .065)
                d.line([nx * S, ny * S, (nx + math.cos(ang) * L) * S, (ny + math.sin(ang) * L) * S], fill=random.randint(120, 255), width=2)
        p.wash(blob(cx, cy - h * .02, h * w * .7, h * .045), BLUE, .3 * a, rough=7, fine=4, blur=2.5, edge=.3)
        p.strokes(needles, (30, 48, 44), a, blur=.3)


# 大道中线：从画面右下蜿蜒进云里
ROAD = bez((905, 1300), (925, 1080), (560, 1040), (640, 930), 70) + bez((640, 930), (706, 846), (640, 792), (556, 748), 50)[1:]


def road_at(y):
    """(中线 x, 半宽)。越远越窄。"""
    pts = sorted(ROAD, key=lambda q: q[1])
    x = float(np.interp(y, [q[1] for q in pts], [q[0] for q in pts]))
    return x, 4 + 150 * max(0, (y - 748) / 552) ** 1.45


def road(p):
    ys = [q[1] for q in ROAD]
    left = [(road_at(y)[0] - road_at(y)[1], y) for y in ys]
    right = [(road_at(y)[0] + road_at(y)[1], y) for y in ys]
    poly_ = left + right[::-1]
    cover(p, lambda d, S_: d.polygon([(x * S_, y * S_) for x, y in poly_], fill=255), (246, 240, 226), .96, 1.6)
    p.wash(poly_, (206, 156, 96), .16, rough=3, fine=2, blur=2, edge=1.4, mott=.6)
    for side in (left, right):
        lines(p, [(side[:45], 3.6, 1.8), (side[44:90], 1.8, .9), (side[89:], .9, .3)], INK, .52, dry=.4)
    # 电车双轨：贴着路中线，一路到远处
    for k in (-.2, .1):
        rail = [(road_at(y)[0] + road_at(y)[1] * k, y) for y in ys]
        lines(p, [(rail[:60], 1.5, 1), (rail[59:], 1, .3)], INK, .32)
    # 电车：在轨道上，朝城里开
    y = 868
    cx, hw = road_at(y)
    cx -= hw * .05
    w, h = hw * .5, hw * .62
    body = [(cx - w / 2, y), (cx + w / 2, y), (cx + w / 2, y - h * .82), (cx + w * .34, y - h), (cx - w * .34, y - h), (cx - w / 2, y - h * .82)]
    cover(p, lambda d, S_: d.polygon([(u * S_, v * S_) for u, v in body], fill=255), (52, 108, 82), 1, .5)
    cover(p, lambda d, S_: d.rectangle([(cx - w * .36) * S_, (y - h * .74) * S_, (cx + w * .36) * S_, (y - h * .42) * S_], fill=255), (236, 228, 206), 1, .3)
    lines(p, [([(cx, y - h * .74), (cx, y - h * .42)], 1.4, 1.4), (body + [body[0]], 1.3, 1.3), ([(cx, y - h), (cx + w * .2, y - h * 1.32)], 1, .8)], INK, .7)
    # 行道树：沿两侧由近及远
    random.seed(41)
    for yy_ in (1010, 934, 884, 846, 816, 794, 776):
        cx, hw = road_at(yy_)
        for side in (-1, 1):
            x, h = cx + side * (hw + 8 + hw * .12), 10 + hw * .9
            lines(p, [([(x, yy_), (x + random.uniform(-2, 2), yy_ - h * .7)], max(1, h * .06), .6)], INK, .7)
            p.wash(blob(x, yy_ - h * .76, h * .3, h * .32), random.choice((MOSS, JADE, (132, 166, 72))), .62, rough=h * .07, fine=3, blur=1.2, edge=1.0, mott=.8)


def terrace(p):
    """路左侧的山间平台与球场：和大道隔着树与坡，各走各的。"""
    far_l, far_r, near_r, near_l = (150, 956), (386, 952), (470, 1136), (52, 1148)
    # 平台与石坎
    top = [(-40, 938), (150, 916), (420, 926), (508, 1000), (530, 1150), (440, 1180), (200, 1186), (-40, 1180)]
    cover(p, lambda d, S_: d.polygon([(x * S_, y * S_) for x, y in top], fill=255), (240, 236, 224), .97, 5)
    p.wash(top, MOSS, .17, rough=14, fine=6, blur=3, edge=1.1, mott=.7)
    face = [(-40, 1180), (200, 1186), (440, 1180), (530, 1150), (548, 1188), (470, 1232), (330, 1246), (120, 1226), (-40, 1250)]
    p.wash(face, INK, .5, rough=12, fine=7, blur=1.6, edge=1.2, mott=.8, bot=(1180, 1262))
    random.seed(17)
    lines(p, [([(x, y), (x + random.uniform(-9, 9), y + random.uniform(14, 40))], random.uniform(3, 7), .6)
              for x, y in ((random.uniform(0, 530), random.uniform(1184, 1204)) for _ in range(46))], INK, .5, dry=.6)
    # 透视：单位球场 (u 横, v 纵，0=远底线) → 画面
    src, dst = ((0, 0), (1, 0), (1, 1), (0, 1)), (far_l, far_r, near_r, near_l)
    A, b = [], []
    for (u, v), (x, y) in zip(src, dst):
        A += [[u, v, 1, 0, 0, 0, -u * x, -v * x], [0, 0, 0, u, v, 1, -u * y, -v * y]]
        b += [x, y]
    h = np.append(np.linalg.solve(np.array(A, float), np.array(b, float)), 1).reshape(3, 3)

    def q(u, v):
        r = h @ (u, v, 1)
        return (float(r[0] / r[2]), float(r[1] / r[2]))
    p.wash([q(-.1, -.09), q(1.1, -.09), q(1.1, 1.08), q(-.1, 1.08)], (176, 108, 70), .4, rough=3, fine=2, blur=1, edge=1.0, mott=.5)
    p.wash([q(0, 0), q(1, 0), q(1, 1), q(0, 1)], (44, 112, 122), .5, rough=1.2, fine=1, blur=.6, edge=.6, mott=.35)
    L, Wd = 23.77, 10.97
    in_, sv = 1.372 / Wd, 6.4 / L
    segs = [((0, 0), (1, 0)), ((0, 1), (1, 1)), ((0, 0), (0, 1)), ((1, 0), (1, 1)), ((in_, 0), (in_, 1)), ((1 - in_, 0), (1 - in_, 1)),
            ((in_, .5 - sv), (1 - in_, .5 - sv)), ((in_, .5 + sv), (1 - in_, .5 + sv)), ((.5, .5 - sv), (.5, .5 + sv))]
    cover(p, lambda d, S_: [d.line([tuple(c * S_ for c in q(*a)), tuple(c * S_ for c in q(*e))], fill=255, width=int(2.6 * S_)) for a, e in segs], (250, 248, 240), .97, .3)

    def net():
        a, e = q(-.914 / Wd, .5), q(1 + .914 / Wd, .5)
        m = (e[0] - a[0]) / (Wd + 1.83)                       # 每米多少像素
        n = 70
        foot = [(a[0] + (e[0] - a[0]) * i / n, a[1] + (e[1] - a[1]) * i / n) for i in range(n + 1)]
        topl = [(x, y - m * (.914 + .156 * ((i - n / 2) / (n / 2)) ** 2)) for i, (x, y) in enumerate(foot)]
        p.wash(topl + foot[::-1], INK, .12, rough=0, fine=0, blur=.3, edge=0, mott=0)

        def mesh(d, S_):
            for (x0, y0), (x1, y1) in zip(topl, foot):
                d.line([x0 * S_, y0 * S_, x1 * S_, y1 * S_], fill=140, width=2)
            for j in range(1, 6):
                d.line([(x0 * S_, (y1 + (y0 - y1) * j / 6) * S_) for (x0, y0), (x1, y1) in zip(topl, foot)], fill=140, width=2)
        p.strokes(mesh, INK, .7, blur=.2)
        cover(p, lambda d, S_: d.line([(x * S_, y * S_) for x, y in topl], fill=255, width=int(4 * S_), joint='curve'), (250, 248, 240), 1, .25)
        cover(p, lambda d, S_: d.line([(topl[n // 2][0] * S_, topl[n // 2][1] * S_), (foot[n // 2][0] * S_, foot[n // 2][1] * S_)], fill=255, width=int(3 * S_)), (250, 248, 240), 1, .2)
        for i in (0, n):
            x, y = foot[i]
            solid(p, [limb((x, y), (x, y - m * 1.14), 4, 3.6)], INK, .95)
    person(p, *q(.66, .06), 58, (226, 186, 72), 'ready')
    net()
    px, py = q(.3, .98)
    person(p, px, py, 108, (204, 72, 44), 'serve')
    bx, by = px - 108 * .175, py - 108 * 1.34
    ball_ = blob(bx, by, 3.6, 3.6, 24, .02)
    cover(p, lambda d, S_: d.polygon([(u * S_, v * S_) for u, v in ball_], fill=255), (196, 222, 40), 1, .4)


MOSS, JADE = (86, 128, 92), (58, 130, 122)


def paint():
    random.seed(296)
    p = Painter()
    # 晨光
    p.wash(blob(452, 520, 470, 300, 36, .12), (250, 188, 100), .34, rough=60, blur=70, edge=0, mott=.3)
    p.wash(blob(540, 60, 780, 190, 30, .2), (96, 156, 184), .07, rough=70, blur=55, edge=0)
    p.wash(blob(452, 438, 66, 66, 72, 0), (212, 64, 34), .93, rough=.5, fine=1.6, blur=1.0, edge=.3, mott=.2)
    random.seed(61)
    # 远山一层：淡青楼影连绵，中间让出红日
    for x, w, top, roof in ((-12, 40, 600, 0), (30, 30, 556, 2), (206, 34, 560, 0), (244, 26, 604, 4), (274, 40, 632, 0), (318, 30, 668, 1),
                            (352, 44, 640, 0), (520, 30, 646, 2), (556, 42, 598, 0), (690, 30, 560, 1), (724, 44, 622, 0), (772, 32, 586, 3),
                            (808, 40, 668, 0), (852, 36, 700, 4), (892, 50, 676, 0), (1040, 46, 690, 1)):
        tower(p, x, w, top, 800, (96, 122, 142), .46, roof, win=False)
    veil(p, 540, 760, 640, 34, .8, 22)
    # 主峰：左侧楼群层层拔起（后淡前浓）
    for x, w, top, roof, col, a in ((24, 62, 470, 2, (58, 82, 100), .66), (150, 54, 508, 4, (58, 82, 100), .66), (86, 68, 372, 3, (34, 52, 66), .92),
                                    (-16, 58, 548, 1, (40, 66, 74), .84), (168, 62, 590, 0, (38, 58, 70), .86), (60, 46, 602, 0, (30, 46, 56), .9),
                                    (232, 44, 672, 4, (50, 74, 84), .7)):
        tower(p, x, w, top, 880, col, a, roof)
    # 次峰：右侧，让在题字下面
    for x, w, top, roof, col, a in ((796, 46, 706, 2, (58, 84, 96), .62), (962, 58, 718, 3, (38, 58, 70), .86), (920, 48, 738, 1, (44, 68, 80), .8),
                                    (1024, 62, 724, 0, (34, 52, 64), .88), (856, 54, 770, 4, (36, 60, 66), .84)):
        tower(p, x, w, top, 930, col, a, roof)
    spire(p, 640, 768, 250, .66)
    # 云带：虚实相生
    veil(p, 150, 838, 330, 34, .96, 20)
    veil(p, 930, 872, 300, 30, .95, 20)
    veil(p, 520, 770, 300, 22, .85, 14)
    station(p, 352, 830, .95)
    veil(p, 352, 842, 130, 13, .9, 8)
    random.seed(71)
    grove(p, -10, 290, 866, 22, .55)
    grove(p, 420, 500, 802, 11, .34)
    grove(p, 830, 1100, 912, 24, .58)
    veil(p, 250, 915, 300, 22, .85, 16)
    grove(p, 850, 1100, 1096, 30, .42)
    veil(p, 990, 1136, 190, 24, .9, 14)
    road(p)
    terrace(p)
    random.seed(12)
    pine(p, 30, 1028, 150, .5)
    pine(p, 532, 1196, 96, -.35, .8)
    pine(p, 1056, 1150, 130, -.6, .85)
    # 群鸟：朝着日出向上
    random.seed(21)
    for x, y, k in ((548, 414, 1.15), (598, 376, .9), (648, 392, .7), (650, 332, .72), (706, 306, .52), (746, 268, .4)):
        lines(p, [(bez((x - 18 * k, y - 1 * k), (x - 10 * k, y - 12 * k), (x - 3 * k, y - 5 * k), (x, y + 2 * k), 20), .7, 3.4 * k),
                  (bez((x, y + 2 * k), (x + 2 * k, y - 8 * k), (x + 9 * k, y - 16 * k), (x + 19 * k, y - 14 * k), 20), 3.4 * k, .5)], INK, .8)
    veil(p, 540, 1308, 620, 62, .97, 20)
    p.img += (noise(3, 2) * 4.5 + noise(160, 3) * 3)[..., None]
    return Image.fromarray(np.clip(p.img, 0, 255).astype(np.uint8))


def svg():
    _deps()
    buf = io.BytesIO()
    paint().save(buf, 'JPEG', quality=91)
    s = f'<image width="{W}" height="{H}" href="data:image/jpeg;base64,{base64.b64encode(buf.getvalue()).decode()}"/>'
    # 右上竖题
    for i, ch in enumerate('新年新气象'):
        s += f'<path transform="translate(884 {190 + i * 112}) scale(.116 -.116)" fill="#171d25" d="{GLYPHS[ch]}"/>'
    s += f'<g font-family="{SERIF}" font-size="26" font-weight="500" fill="#3f4852" text-anchor="middle">'
    for i, ch in enumerate('二〇二七球场见'):
        s += f'<text x="846" y="{204 + i * 37 + (20 if i > 3 else 0)}">{ch}</text>'
    s += '</g><rect x="831" y="480" width="30" height="30" rx="3" fill="#bd4128"/><circle cx="842" cy="491" r="6.5" fill="#f4efe4"/><circle cx="851" cy="500" r="4" fill="#f4efe4"/>'
    logo = (Path(__file__).parents[1] / 'logos' / '03_点式签名-居中.svg').read_text(encoding='utf-8')
    logo = logo.replace('#FFFFFF', '#0B3B2A').replace('#C6EA3D', '#0B3B2A')
    s += re.sub('<svg ', '<svg x="466" y="1262" width="148" height="63" ', logo, count=1)
    return page(s)
