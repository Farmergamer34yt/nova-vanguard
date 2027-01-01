#!/usr/bin/env python3
"""Regenerates the pixel sprites added since v9.5, the squad portraits, and synthesized audio. Needs numpy + Pillow.
Usage: python3 tools/gen_assets.py [sprites|portraits|audio]   (default: all)

Sprites are half-width ASCII art mirrored left/right, matching the chunky v9 style.
"""
import os, sys, wave
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = {'.': None, 'k': '#0b0d1a', 'w': '#ffffff', 'g': '#5b6480', 'G': '#2f3650', 's': '#a9b4d0',
        'r': '#ff2a4a', 'R': '#8a1230', 'o': '#ff7a1a', 'O': '#a33c08', 'y': '#ffd447', 'Y': '#a87a10',
        'c': '#00ffdd', 'C': '#0b7f86', 'b': '#38a8ff', 'B': '#1b3f8f', 'p': '#a855ff', 'P': '#4b1f86',
        'm': '#ff44ee', 'M': '#8a1a86', 'l': '#7dff2b', 'L': '#2c7a18', 'n': '#7a4a2a', 'N': '#40240f', 'i': '#c8f6ff'}

def rgba(h): return tuple(int(h[i:i+2], 16) for i in (1, 3, 5)) + (255,)

def sprite(path, rows, px=4, swap=None, mirror=True):
    pal = dict(BASE); pal.update(swap or {})
    w = max(len(r) for r in rows); rows = [r.ljust(w, '.') for r in rows]
    if mirror: rows = [r + r[::-1] for r in rows]
    im = Image.new('RGBA', (len(rows[0]), len(rows)), (0, 0, 0, 0))
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if pal.get(ch): im.putpixel((x, y), rgba(pal[ch]))
    im = im.resize((im.width * px, im.height * px), Image.NEAREST)
    for base in ('assets/sprites', 'docs/assets/sprites'):
        out = os.path.join(ROOT, base, path + '.png'); os.makedirs(os.path.dirname(out), exist_ok=True); im.save(out)

def flat(path, rows, px=4, swap=None): sprite(path, rows, px, swap, mirror=False)

def make_sprites():
    # ---------------- SUBTERRA BOSSES ----------------
    sprite('subterra/boss_cryo', ['......i...i', '..i...ib..i', '..bi..bbi.b', '..bb.Bbbbib', '...bBBbbbbb', '.i.BBiiiiii', '.b.BiiwwkBi', 'ibbBiiwckBi', 'bBbBBiiiiii', '.BBBBBbbbbb', '...BBbiiiib', '..bBBbbbbbb', '..iBBBbBBbb', '.i..BB..BBb', '.....i...B.'])
    sprite('subterra/boss_excavator', ['....yyyyyyy', '...yYYYYYYY', '.gyyoooooow', 'gGyokkkkkkk', 'gGyokrrkkkr', 'gGyokkkkkkk', 'gGyyooooooo', 'GGkyyyyyyyy', 'gGkgsgsgsgs', 'GGkGgGgGgGg', 'gG..sgsgsgs', 'GG...GgGgGg', '......sgsgs', '........gGg', '..........w'])
    sprite('subterra/boss_magma', ['.....o..o..', '....oyo.oyo', '..OOooooooo', '.OOOoyyoooy', 'OOkOoywkooo', 'OkOOoykkoOo', 'OOooooooooo', 'OoyoOOOOOOO', 'OooOkyykyyk', 'OOooOkkkkkk', '.OOooOyyoyy', '.kOOooooooo', '..kOOoOOooy', '...OO..OOoo', '..OO....OOO'])
    sprite('subterra/boss_gloom', ['.P.......PP', '.PP....PPPP', '..PP.PPPkPP', '...PPPkkkPP', '..PPkkmmkkP', '.PPkkmwmkkk', 'PPkkkkmkkkP', 'PkkpkkkkkkP', 'P.Pkkwkwkwk', '..PPkkkkkkk', '.P.PPkwkwkw', 'P..PPPkkkkP', '..P..PPPPPP', '.P..P..P.PP', '....P...P..'])
    sprite('subterra/boss_crusher', ['.gggggggggg', 'gsssssssss.'.replace('.', 's'), 'gGGGGGGGGGG', 'gGyyGGyyGGy', 'gGGGGGGGGGG', '.gsrrrssssg', '.gskkrrssss', '.gsssssskkk', '..ggGGGGGGG', '....gsgGGGG', '....gsgGGGG', '..ooooooooo', '.oOOOOOOOOO', 'oykoykoykoy', 'k.kk.kk.kk.'])
    sprite('subterra/boss_leviathan', ['...yy......', '..ynny..nnn', '..ynNnnnnNN', '...nNNNccNN', '.nnNNNcwkNN', 'nNNNNNcckNN', 'nNnnNNNNNNN', 'nn.nnnNNNNN', 'w...wnnnnnn', 'w..w.kRkRkR', 'nw..wkkkkkk', 'nn...wkwkwk', '.nnn..nnnnn', '...nnnnNNNN', '.....nnnnnn'])
    sprite('subterra/leviathan_seg', ['...nnnnn', '.nnNNNNN', 'nNNNNNcc', 'nNNNNcww', 'nNNNNcww', 'nNNNNNcc', '.nnNNNNN', '...nnnnn'])
    sprite('subterra/boss_memory', ['.....yyyyyy', '...yymmmmmm', '..ymMMMMMMM', '.ymMkcckMMM', 'ymMkcwwckMM', 'ymMkcwwckMm', 'ymMMkcckMmw', 'ymMMMMMMMmw', 'ymMkkkkkMMm', '.ymMywywyMM', '..ymMkkkkkk', '...yymmmmmm', '.c...yyyyyy', 'c...c...yMM', '.c.c......y'])
    # monsters + rock
    sprite('subterra/burrower', ['..rrrr', '.rRRRR', 'rRwkRR', 'rRkkRR', 'rRRRRR', '.rwkwk', 'r.rrrr', 'r..r.r'])
    sprite('subterra/wraith', ['..pppp', '.pPPPP', 'pPccPP', 'pPcwPP', 'pPPPPP', 'pPPkkk', 'pPpPPp', 'p..p..'])
    sprite('subterra/spitter', ['.l..ll', 'll.lLL', 'lLlwkL', '.LLkkL', 'lLLLLL', 'lLooyy', '.lLLLL', '.l..l.'])
    sprite('subterra/boulder', ['..gggg', '.gssgg', 'gssggg', 'gsgggG', 'ggggGg', 'gggGgg', '.gGggG', '..GGGG'])
    # drill rigs face right
    rig = ['..yyyyy.....', '.yyoooyy....', 'kycccoyyss..', 'kycwcooygsw.', 'kyyooooygssw', 'kyyyyyyygsw.', '.kgkgkgyss..', '.gkgkgkg....']
    flat('subterra/rig_mole', rig)
    flat('subterra/rig_titan', ['.kkkkkkkk...', 'krrrrrrrkss.', 'krccrRRrgssw', 'krcwrRRrgsww', 'krrrrRRrgsww', 'kRRRRRRRgssw', 'kgkgkgkgkss.', 'gkgkgkgkg...'])
    flat('subterra/rig_glacier', rig, swap={'y': '#9deaff', 'o': '#3a8ad0', 's': '#e6fbff'})
    flat('subterra/rig_magmoth', rig, swap={'y': '#ff5522', 'o': '#7a1508', 's': '#ffc04d', 'c': '#ffe44d'})
    flat('subterra/rig_quasar', ['....ppp.....', '..ppPPpp.m..', '.pcccPPpmmm.', 'ppcwcPPPmwmm', 'pppPPPPPmwmm', '.ppppppPmmm.', '..mcmcm..m..', '.c.c.c......'])
    # ---------------- DRIFT: REAR-VIEW VEHICLES ----------------
    car = ['....GGGGGG', '...GbbbbbB', '..GbBBBBBB', '.ppppppppp', 'pPPPPPPPPP', 'prryPPPPkk', 'prrPPPPkww', 'pPPPPPPPkk', 'kkkkkGGGGG', 'kkk.......', '.kk.......']
    sprite('drift/car_comet', car)
    sprite('drift/car_ronin', ['..........', 'rrrrrrrrrr', 'r...GGGGGG', '..rGbbbbbb', '.rrRRRRRRR', 'rRRRRRRRRR', 'ryyRRRRRkk', 'ryyRRRkkww', 'rRRRRRRRkk', 'kkkkksGGss', 'kkk.......'])
    sprite('drift/car_bulwark', ['..ggggggg.', '..gGbbbbbb', '..gbBBBBBB', '.llllllllll'[:10], 'lLLLLLLLLL', 'lrrLLLLLLL', 'lrrLLLkkkk', 'lLLLLLkwww', 'sssssssss.'.replace('.', 's'), 'kkkkkGGGGG', 'kkkk......'])
    sprite('drift/car_mirage', car, swap={'p': '#00ffdd', 'P': '#0a6f78'})
    sprite('drift/car_eclipse', ['...yyyyyyy', '....kkkkkk', '...kbbbbbb', '..kkkkkkkk', 'ykkkkkkkkk', 'ykmmmmmmmm', 'ykkkkkkkyy', 'ykkkkkkyww', 'yyyyyyyyyy', 'kkkkkGcGcG', 'kkk.......'])
    sprite('drift/traffic_a', car, swap={'p': '#5b6480', 'P': '#363d58'})
    sprite('drift/traffic_b', ['..ssssssss', '.sGGGGGGGG', '.sGssssssG', '.sGssssssG', '.sGssssssG', '.sGGGGGGGG', '.syysssssy', '.srrssssss', '.kkkkkkkkk', '.kkkk.....', '..kk......'])
    sprite('drift/phantom_racer', car, swap={'p': '#dff6ff', 'P': '#6fa0ff', 'r': '#ff44ee', 'y': '#ffffff'})
    sprite('drift/apc', ['...LLLLLLL', '..LlllllLL', '..LlkkkklL', '.LLLLLLLLL', 'LlllllllLL', 'LyylllllLL', 'LllllkkkkL', 'LLLLLLLLLL', 'kkkkkLLLLL', 'kkkk......'])
    sprite('drift/boss_warden', ['.....cccccc', '..m..cBBBBB', '.mm.cBbbbbb', '.m.mmmmmmmm', 'mmmMMMMMMMM', 'mccMMMkkkkk', 'mccMMkcwcwc', 'mMMMMMkkkkk', 'mmmmmmmmmmm', 'cMMcMMcMMcM', 'kkkkkGGGGGG', 'kkkk.......'])
    sprite('drift/boss_blitz', ['..s.ssssssss', '..s.sGGGGGGG', '..s.sGyyGGyy', '..ssGGGGGGGG', '.oooooooooooo'[:12], 'oOOOOOOOOOOO', 'orrOOOkkkkkk', 'orrOOkryryry', 'oOOOOOkkkkkk', 'ssssssssssss', 'kkkkkGoyGGoy', 'kkkkkG......', 'kkkk........'])
    sprite('drift/boss_hydra', ['.p....p....p', 'pmp..pmp..pm', 'pPp..pPp..pP', '.pPp.pPppppP', '..pPpPPPPPPP', '..ppPPPPPPPP', '.pPPkkkkPPPP', 'pccPkmmkPPPP', 'pccPPkkPPPkk', 'pPPPPPPPPkmm', 'kkkkkPPPPPkk', 'kkkk........'])
    sprite('drift/boss_spectre', ['......iiiii', '....iibbbbb', '...ibBBBBBB', '.iiiiiiiiii', 'ibbbbbbbbbb', 'immbbiiiiii', 'immbikwkwkw', 'ibbbbiiiiii', '.i.bbbbbbbb', 'i.i.i.b.b.b', '..i...i..i.'])
    sprite('drift/boss_juggernaut', ['gg..oooooooo', 'gG.oOOOOOOOO', 'gG.oObbbbbbb', 'gGrrrrrrrrrr', 'gGrRRRRRRRRR', 'gGryyRRkkkkk', 'gGryyRkoyoyo', 'gGrRRRRkkkkk', 'ssssssssssss', 'ssGssGssGssG', 'kkkkkkGGGGGG', 'kkkkk.......'])
    sprite('drift/boss_ravager', ['w..w..w..w..', 'gw.gw.gw.gw.', 'ggggggggggggg'[:12], 'gRRRRRRRRRRR', 'gRrrRRkkkkkk', 'gRrrRkrrkrrk', 'gRRRRRkkkkkk', 'gwRwRwRwRwRw', 'kkkgGGGGGGGG', 'kGkkgGGGGGGG', 'ksGkgg......', 'kGkk........'])
    sprite('drift/boss_infernal', ['o...y..o...y', 'yo.oyo.yo.oy', 'oyooOOoooOOO', '.oOOOkkkkkkk', 'oOOrrrrrrrrr', 'oOryyrkkkkkk', 'oOryyrkywywy', 'oOrrrrrkkkkk', 'ooOOOOOOOOOO', 'kkkkkOoyOOoy', 'kkkkk.o..o..', 'kkkk........'])
    # ---------------- ROVER: 6 BESPOKE SURFACE BOSSES ----------------
    sprite('rovers/boss_ignis', ['....y..o..y', '...oyooyooy', '..OOOoooooo', '.OokkOooyyy', 'OookkkOoykk', 'OoOyyOooyyy', 'OOOOOoooooo', 'oyOOooyyyoo', 'oyO.Ooyywyy', 'oyO.OOoyyyy', 'OO..OOooooo', '....OkO..Ok', '...OOk..OOk', '..kkkk.kkkk'])
    sprite('rovers/boss_hivemind', ['..l......l.', '..Ll....lLy', '...LlllllLL', '..lLLmmLLLL', '.lLLmwkmLLL', '.lLLmmmmLLl', 'lLLLLLLLLLl', 'lL.lLmLmLmL', 'l.lLLLLLLLL', 'l.lLyLyLyLy', '..l.LLLLLLL', '.l..l.LLLLL', 'l..l..l..LL', 'l..l..l..l.'])
    sprite('rovers/boss_bastion', ['....bbbbbbb', '...bBBBBBBB', '..bBBccccBB', '.sssBBBBBBB', 'swwsbbbbbbb', 'swssbBByyBB', 'swssbBByyBB', 'sws.bBBBBBB', 'sws.bbbbbbb', 'sws..gG..gG', 'sss..gG..gG', '.ss..gG..gG', '....ggg.ggg', '...kkkk.kkk'])
    sprite('rovers/boss_aegis', ['.c..ccccc..', 'ccc.cCCCCCC', '.c.cCCwwwCC', '.ccCCCCCCCC', '.cCCyyCCCCC', 'ssCCyyCCkkk', 'sGCCCCCkwcw', 'sGcCCCCCkkk', 'sGccccccccc', '..gGgg..gGg', '..gG....gG.', '.ggGg..ggGg', '.kkkk..kkkk'])
    sprite('rovers/boss_artillery', ['s..........', 'ss.........', '.ss..yyyyyy', '..ssyYYYYYY', '...sYYrrYYY', '..yyYYrrYYY', '.yYYYYYYYYY', '.yYkkkkkkkk', '.yYkoykoyko', '.yyyyyyyyyy', '..gG.gG..gG', '.gG..gG..gG', '.kkk.kkk.kk'])
    sprite('rovers/boss_warmaster', ['..y...yy..y', '..yy.yRRyyR', '...yRRRRRRR', '.r.RRyyRRRR', 'rrrRRywRRRR', 'rRrRRRRRRkk', 'rRrRRkkkkyk', 'rRRRRRRRRkk', 'rryyyyyyyyy', '.rRRRRcwcRR', '.r.RRRRcRRR', '...gG.gG.gG', '..ggG.gG.gG', '.kkkkkkkkkk'])
    sprite('subterra/bomber', ['...y..', '..gy..', '.gRRRR', 'gRrrrr', 'gRwkrr', 'gRkkrr', '.gRRRR', '.g.g.g'])
    sprite('labyrinth/ghost_king', ['.y..yy', '.yy.yy', '.yyyyy', '.pmmmm', 'pmmmmm', 'pmwwmm', 'pmwkmm', 'pmmmmm', 'pmmmmm', 'pmmmmm', 'pm.pmm', 'p...pm'])
    sprite('drift/patrol', ['....rrrbbb'[:10], '...GbbbbbB', '..GbBBBBBB', '.wwwwwwwww', 'wsssssssss', 'wrrsssskkk', 'wrrssskwww', 'wssssssskk', 'kkkkkGGGGG', 'kkk.......', '.kk.......'])
    # ---------------- CROSSING ----------------
    kit = ['..kkkk..', '.kkkkkk.', '.kffffk.', '.fkffkf.', '.ffffff.', '..ffff..', '.jjjjjj.', 'jjJjjJjj', 'fjJjjJjf', '.jjjjjj.', '.GGGGGG.', '.GG..GG.', '.ww..ww.']
    for name, j, J, hat in [('courier', '#44ff99', '#128a50', '#0b0d1a'), ('guard', '#ffb347', '#e8eeff', '#ffd447'), ('runner', '#38a8ff', '#1b3f8f', '#1b3f8f'), ('signal', '#ff5a7a', '#8a1230', '#2f3650'), ('lantern', '#ffd447', '#a87a10', '#7a4a2a')]:
        flat('crossing/kit_' + name, kit, swap={'j': j, 'J': J, 'f': '#e0a878', 'k': hat})
    sprite('crossing/boss_gridlock', ['....yyrryyy', '...kkkkkkkk', '..ooooooooo', '.oObbbbOOOO', '.oObwbbOOkk', 'ooObbbbOkww', 'oOOOOOOOkwr', 'oyyOOOOOOkk', 'oyyOggggggg', 'oOOOgkskskk', 'kkkOgkkkkkk', 'kggkggggggg', 'kkkk..kkkkk'])
    sprite('crossing/boss_conductor', ['......RRRRR', '.....Rrrrrr', '....Ryyyyyy', '....kkkkkkk', '...gsssssss', '..gssrwssss', '..gssrrsskk', '.gGsssssskk', 'gGGGsswwwww', 'gGrrGGGGGGG', 'gGrrrryyyyy', '.gGrrrrrrrr', '..kkskkskks'])
    sprite('crossing/boss_undertow', ['..i........', '.ibi..iiiii', 'ibbi.ibbbbb', 'iBbiibBBBBB', '.iBbbBBiiBB', '..iBBBiwkBB', 'i.iBBBikkBB', 'biibBBBBBBB', 'bbBBBBwkwkw', 'iBBBBkkkkkk', '.iBBBBwkwkw', '..ibBBBBBBB', 'i..iibbbbbb', '.ii...iiiii'])
    sprite('crossing/boss_faultline', ['.....n..nnn', '...nnNnnNNN', '..nNNNNNNNN', '.nNNyNNNyNN', 'nNNyyyNNNNN', 'nNNNkykNNNy', 'nNyNkkkNNyy', 'NNNyNNNNyNN', 'nNNNyyyyNNN', '.nNNkwkwkwk', '.NNNkkkkkkk', 'nNyNNNyNNNN', 'nNN.NNN.NNN'])
    sprite('crossing/boss_deadsignal', ['..........y', '.......PPyy', '.....PPpppp', '....Pppkkkk', '...Ppkkkmkk', '...PpkkmwmK'.replace('K', 'k'), 'w..Ppkkkmkk', '.w.Pppkkkkk', '..wPPpppkwk', 'w.w.PPppkkk', '.w...PPpppp', '......gGGGG', '......gGGGG', '.....ggGGGG'])
    # ---------------- ORBITAL ----------------
    sprite('bosses/solar_cherub_core', ['y.........yy', 'yy..w...yyyy', 'ywy.ww.yyooo', '.ywywwyyoooo', '..ywwwyoowww', 'y.yywyoowwcc', 'yyyyyyoowccc', '..yyyyoowwcc', '...wyyyoowww', '..ww.yyyoooo', '.ww...y.yyoo', '.w...y...yyy', '....y.....yy', '...........y'], px=5)
    sprite('bosses/eclipse_carrier', ['.............kr', '....P.....PPPPP', '...PPP..PPkkkkk', '.PPPkPPPPkkrrkk', 'PPkkkkkkkkkrwrk', 'PkmmkkmmkkkkrrK'.replace('K', 'k'), 'PPkkkkkkkkkkkkk', '.PPPyPPPyPPPyPP', '..kk.PPkkkkkkkk', '..m...PPPrrPPPP', '......m..PPkkkk', '..........mPPPP', '............m..'], px=5)
    sprite('ships/x2_fighter', ['.........w', '........ww', '........wc', '.......wcc', '...y...wcC', '...w..wwwC', '..ww..wbww', '..wb.wwbbw', '.wwbwwwbbw', 'wwbbwyybbw', 'wbb.wwwyyw', 'wb...ww.ww', 'y....oo.oo', '......y..y'], px=4)

# ---------------- SQUAD PORTRAITS: 32x32, 7 expressions ----------------
HEROES = {
 'pilot':   (['................','....cccccccc....','...cccccccccc...','..ccddddddddcc..','..cddvvvvvvddc..','..cdvvvvvvvvdc..','..cddvvvvvvddc..','...cffffffffc...','...cffffffffc...','....ffffffff....','...hhiiiiiihh...','..hhcccccccchh..','.hhhcccddccchhh.','.hhhcccccccchhh.','.hhhhhhhhhhhhhh.','................'],
             {'c':'#e02848','d':'#f2f6ff','v':'#1c6fb8','f':'#f0b892','h':'#2a3558','i':'#ffd447'}, '#ff3355', (10,9,18,9), 17, '#9fe8ff'),
 'soldier': (['................','...cccccccccc...','..cccccccccccc..','..ccddddddddcc..','..cceeeeeeeecc..','...ceeeeeeeec...','...ceeeeeeeec...','...ceeggggeec...','....eeggggee....','....dddddddd....','..bbccccccccbb..','.bbbccchhcccbbb.','.bbbccccccccbbb.','.dddccccccccddd.','.dddddddddddddd.','................'],
             {'b':'#18c9b2','c':'#2f7868','d':'#1d2b38','e':'#e2a882','g':'#6b4432','h':'#ffd447'}, '#00ffdd', (10,10,18,10), 16, '#ffffff'),
 'hacker':  (['................','...cccccccccc...','..cccccccccccc..','..ccddddddddcc..','..cddeeeeeeddc..','..cdbbbbbbbbdc..','..cdbbbbbbbbdc..','..cdbbbbbbbbdc..','...deeeeeeeed...','....eeeeeeee....','..cchhhhhhhhcc..','.cccchhhhhhcccc.','.cccchhbbhhcccc.','.ddddhhhhhhdddd.','.dddddddddddddd.','................'],
             {'b':'#ffe038','c':'#6a34b0','d':'#1a1230','e':'#f4c2a2','h':'#2b3b6e'}, '#ffe038', (10,12,18,12), 18, '#ffffff'),
 'miner':   (['................','.....cccccc.....','...ccccddcccc...','..cccceeeecccc..','..ffffffffffff..','...fggggggggf...','...fggggggggf...','...fggggggggf...','...fiiiiiiiif...','...iiiiiiiiii...','..ffiiiiiiiiff..','.fffkkkkkkkkfff.','.fffkkkcckkkfff.','.kkkkkkkkkkkkkk.','.kkkkkkkkkkkkkk.','................'],
             {'c':'#ffd447','d':'#00ffdd','e':'#fff7d8','f':'#e06a18','g':'#dba07a','i':'#5e3b24','k':'#3a3346'}, '#ff9922', (10,12,18,12), 18, '#ffffff'),
 'rook':    (['................','....cccccccc....','...cccccccccc...','..ccddddddddcc..','..cddvvvvvvddc..','..cdvvvvvvvvdc..','..cddvvvvvvddc..','...cffffffffc...','...cffffffffc...','....ffffffff....','...hhiiiiiihh...','..hhcccccccchh..','.hhhcccddccchhh.','.hhhcccccccchhh.','.hhhhhhhhhhhhhh.','................'],
             {'c':'#2f86d8','d':'#e6f4ff','v':'#d8842a','f':'#c98d68','h':'#1c2b4a','i':'#9fe8ff'}, '#58c8ff', (10,9,18,9), 17, '#fff0c0'),
 'driver':  (['................','....cccccccc....','...cccccccccc...','..cccddddddccc..','..cceeeeeeeecc..','..cffffffffffc..','..cffffffffffc..','..cffffffffffc..','...eeeeeeeeee...','....eeeeeeee....','..cchhhhhhhhcc..','.ccccddddddcccc.','.cccdffffffdccc.','.dddddddddddddd.','.dddddddddddddd.','................'],
             {'c':'#9a4dff','d':'#1c1230','e':'#e8b08e','f':'#ff2a85','h':'#f4f0ff'}, '#a855ff', (10,12,18,12), 18, '#00ffdd'),
}
def mul(c, k): return tuple(max(0, min(255, int(v*k))) for v in c[:3]) + (255,)
def portrait(name, expr, bust=False):
    rows, pal, accent, (lx, ly, rx, ry), my, eye = HEROES[name]
    im = Image.new('RGBA', (32, 32)); a = rgba(accent)
    for y in range(0 if bust else 32):
        for x in range(32):
            d = ((x-16)**2 + (y-13)**2) ** .5 / 20; im.putpixel((x, y), mul(a, max(.07, .42 - d*.36)))
    ch = lambda x, y: rows[y//2][x//2] if 0 <= x < 32 and 0 <= y < 32 else '.'
    for y in range(32):
        for x in range(32):
            c = ch(x, y)
            if c == '.':
                if any(ch(x+dx, y+dy) != '.' for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))): im.putpixel((x, y), rgba('#07060f'))
                continue
            k = 1.0
            if ch(x, y-1) != c: k = 1.28
            elif ch(x-1, y) != c: k = 1.12
            if ch(x, y+1) != c: k = .72
            elif ch(x+1, y) != c: k = .82
            if x > 18: k *= .92
            im.putpixel((x, y), mul(rgba(pal[c]), k))
    px = lambda x, y, c: im.putpixel((x, y), rgba(c)) if 0 <= x < 32 and 0 <= y < 32 else None
    dark = '#120d1c'
    for s, (ex, ey) in enumerate(((lx, ly), (rx, ry))):
        inner = 3 if s == 0 else 0; outer = 3 - inner
        if expr == 'blink':
            for i in range(4): px(ex+i, ey+2, dark)
        elif expr == 'happy':
            for i, dy in enumerate((2, 1, 1, 2)): px(ex+i, ey+dy, eye if eye != '#ffffff' else dark)
        else:
            h = 4 if expr == 'shock' else 3
            for j in range(h):
                for i in range(4): px(ex+i, ey+j, eye)
            pw = 1 if expr == 'shock' else 2
            for j in range(1, h if expr != 'shock' else 3):
                for i in range(pw): px(ex+1+i, ey+j, dark)
            if expr == 'sad': px(ex+inner, ey, dark); px(ex+(2 if s == 0 else 1), ey, dark); px(ex+inner, ey-1, dark)
            if expr == 'angry': px(ex+outer, ey, dark); px(ex+(1 if s == 0 else 2), ey, dark)
    lip = '#5a1f2c'
    M = {'neutral': [(14, 0), (15, 0), (16, 0), (17, 0)], 'blink': [(14, 0), (15, 0), (16, 0), (17, 0)], 'happy': [(12, -1), (13, 0), (14, 1), (15, 1), (16, 1), (17, 1), (18, 0), (19, -1)],
         'talk': [(x, y) for x in range(14, 18) for y in range(0, 3)], 'shock': [(x, y) for x in (15, 16) for y in range(0, 3)], 'angry': [(x, 0) for x in range(13, 19)] + [(12, 1), (19, 1)], 'sad': [(13, 1), (14, 0), (15, 0), (16, 0), (17, 0), (18, 1)]}[expr]
    for x, dy in M: px(x, my+dy, lip)
    if expr == 'happy':
        for x in (14, 15, 16, 17): px(x, my, '#ffffff')
    if expr == 'angry':
        for x in (14, 15, 16, 17): px(x, my, '#f0e8e8')
    for i in range(0 if bust else 32):
        for q in ((i, 0), (i, 31), (0, i), (31, i)): im.putpixel(q, a)
    return im.resize((96, 96), Image.NEAREST)
def make_portraits():
    for n in HEROES:
        for e in ('neutral', 'talk', 'blink', 'happy', 'angry', 'shock', 'sad'):
            for base in ('assets/sprites', 'docs/assets/sprites'):
                tail = n + ('' if e == 'neutral' else '_' + e) + '.png'
                portrait(n, e).save(os.path.join(ROOT, base, 'portraits', tail))
                os.makedirs(os.path.join(ROOT, base, 'busts'), exist_ok=True); portrait(n, e, True).save(os.path.join(ROOT, base, 'busts', tail))

SR = 16000
def note(n): return 440.0 * 2 ** ((n - 69) / 12)
def env(n, a=.005, r=.08):
    e = np.ones(n); A = max(1, int(a*SR)); R = min(n-1, max(1, int(r*SR)))
    e[:A] = np.linspace(0, 1, A)[:n]; e[-R:] *= np.linspace(1, 0, R); return e
def osc(kind, f, n, duty=.5):
    ph = (np.cumsum(np.full(n, f)) if np.isscalar(f) else np.cumsum(f)) / SR % 1
    if kind == 'sq': x = np.where(ph < duty, 1., -1.)
    elif kind == 'saw': x = 2*ph - 1
    elif kind == 'tri': x = 4*np.abs(ph - .5) - 1
    else: x = np.sin(2*np.pi*ph)
    return x
def lp(x, a):
    k = max(1, int(a)); return np.convolve(x, np.ones(k)/k, 'same')
def save(path, x, peak=.82):
    x = x / (np.max(np.abs(x)) + 1e-9) * peak
    out = os.path.join(ROOT, 'assets/audio', path + '.wav')
    with wave.open(out, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x*32767).astype('<i2').tobytes())

def song(path, bpm, chords, sections, lead_scale, style, seed):
    """chords: list of (root midi, intervals). sections: list of layer strings (one per 4 bars): k s h b a l p"""
    rng = np.random.default_rng(seed); st = 60/bpm/4; S = int(st*SR); total = S*16*4*len(sections)
    mix = np.zeros(total + SR)
    noise = rng.uniform(-1, 1, SR)
    def add(i, x, v): mix[i:i+len(x)] += x*v
    kick = np.sin(2*np.pi*np.cumsum(np.linspace(150, 42, int(.16*SR)))/SR) * env(int(.16*SR), .001, .12)
    snare = (noise[:int(.14*SR)]*.8 + osc('tri', 190, int(.14*SR))*.4) * np.exp(-np.linspace(0, 6, int(.14*SR)))
    hat = np.diff(noise[:int(.04*SR)+1]) * np.exp(-np.linspace(0, 7, int(.04*SR)))
    motifs = [[rng.integers(0, len(lead_scale)) if rng.random() < style.get('dens', .55) else None for _ in range(16)] for _ in range(3)]
    for si, layers in enumerate(sections):
        for bar in range(4):
            root, iv = chords[(si*4 + bar) % len(chords)]
            for q in range(16):
                i = S*(si*64 + bar*16 + q)
                if 'k' in layers and q in style['kick']: add(i, kick, .95)
                if 's' in layers and q in style['snare']: add(i, snare, .5)
                if 'h' in layers and q % style.get('hat', 2) == 0: add(i, hat, .22 if q % 4 else .32)
                if 'b' in layers and q in style['bass']:
                    n = int(S*style.get('blen', 1.7)); f = note(root - 24 + (12 if style.get('oct') and q % 4 == 2 else 0))
                    add(i, lp(osc(style.get('bw', 'saw'), f, n), 5)*env(n), .42)
                if 'a' in layers and q % style.get('arpdiv', 1) == 0:
                    n = int(S*1.4); add(i, osc('sq', note(root + iv[(q//style.get('arpdiv', 1)) % len(iv)] + (12 if (q//4) % 2 else 0)), n, .25)*env(n, .003, .06), .13)
                if 'l' in layers:
                    m = motifs[(bar + si) % 3 if bar < 3 else 0][q]
                    if m is not None and (q % 2 == 0 or style.get('fast')):
                        n = int(S*style.get('llen', 2.6)); f = note(root//12*12 + 12 + lead_scale[m] + style.get('ltr', 0))
                        vib = f*(1 + .006*np.sin(2*np.pi*5.5*np.arange(n)/SR)); y = lp(osc(style.get('lw', 'sq'), vib, n, .4), 3)*env(n, .008, .14)
                        add(i, y, .2)
                        if i + 3*S + n < len(mix): add(i+3*S, y, .07)
            if 'p' in layers:
                n = S*16; i = S*(si*64 + bar*16)
                for k in iv: add(i, lp(osc('saw', note(root + k), n) + osc('saw', note(root + k)*1.006, n), 9)*env(n, .18, .3), .075)
    mix[:SR] += mix[total:total+SR]; save('bgm/' + path, np.tanh(mix[:total]*.9))

def make_audio():
    mn, mj, sus = [0, 3, 7, 12], [0, 4, 7, 12], [0, 5, 7, 12]
    four = {'kick': [0, 4, 8, 12], 'snare': [4, 12], 'bass': [0, 2, 4, 6, 8, 10, 12, 14]}
    song('bgm_subterra', 104, [(50, mn), (46, mj), (48, mj), (45, mn)], ['pb', 'pbkh', 'abkhs', 'lpbkhs', 'labkhs', 'pa'], [0, 2, 3, 5, 7, 10], {'kick': [0, 6, 10], 'snare': [4, 12], 'bass': [0, 3, 6, 10, 14], 'bw': 'tri', 'blen': 2.4, 'arpdiv': 2, 'lw': 'tri', 'llen': 3.5, 'dens': .4}, 11)
    song('bgm_subterra_boss', 142, [(45, mn), (45, mn), (41, mj), (44, mj)], ['bk', 'abkhs', 'labkhs', 'lpbkhs', 'abkh', 'lapbkhs'], [0, 1, 3, 5, 7, 8], {'kick': [0, 3, 6, 8, 11, 14], 'snare': [4, 12], 'bass': [0, 1, 3, 4, 6, 7, 8, 9, 11, 12, 14, 15], 'blen': .9, 'lw': 'saw', 'fast': True, 'dens': .45}, 12)
    song('bgm_drift_highway', 118, [(45, mn), (41, mj), (48, mj), (43, mj)], ['pbk', 'apbkh', 'lpbkhs', 'labkhs', 'apbh', 'lapbkhs'], [0, 2, 4, 7, 9, 11], {**four, 'oct': True, 'hat': 1, 'llen': 3.2, 'dens': .5}, 13)
    song('bgm_drift_boss', 150, [(40, mn), (43, mj), (45, mn), (47, mj)], ['bkh', 'abkhs', 'lbkhs', 'labkhs', 'pabk', 'lapbkhs'], [0, 3, 5, 6, 7, 10], {**four, 'oct': True, 'hat': 1, 'blen': .95, 'lw': 'saw', 'fast': True, 'dens': .5}, 14)
    song('bgm_crossing', 108, [(50, mj), (47, mn), (43, mj), (45, mj)], ['pb', 'pbkh', 'lpbkhs', 'abkhs', 'lpbh', 'lapbkhs'], [0, 2, 4, 7, 9], {**four, 'arpdiv': 2, 'lw': 'tri', 'llen': 2.8, 'dens': .5}, 17)
    song('bgm_crossing_boss', 138, [(47, mn), (43, mj), (45, mn), (42, mj)], ['bkh', 'abkhs', 'labkhs', 'lpbkhs', 'abkh', 'lapbkhs'], [0, 2, 3, 5, 7, 8], {**four, 'hat': 1, 'blen': .95, 'lw': 'saw', 'fast': True, 'dens': .45}, 18)
    song('bgm_interlude', 74, [(53, [0, 4, 7, 11]), (50, [0, 3, 7, 10]), (46, [0, 4, 7, 11]), (48, [0, 5, 7, 9])], ['p', 'pa', 'pal', 'pl'], [0, 2, 4, 7, 9], {'kick': [], 'snare': [], 'bass': [0, 8], 'arpdiv': 2, 'lw': 'sin', 'llen': 5, 'dens': .35, 'ltr': 0}, 15)
    song('bgm_credits', 126, [(48, mj), (43, mj), (45, mn), (41, mj)], ['pa', 'pabk', 'lpbkhs', 'lapbkhs', 'pal', 'lapbkhs'], [0, 2, 4, 7, 9], {**four, 'oct': True, 'llen': 3.4, 'dens': .55}, 16)
    rng = np.random.default_rng(3); nz = lambda d: rng.uniform(-1, 1, int(d*SR)); T = lambda d: np.arange(int(d*SR))/SR
    sweep = lambda k, a, b, d: osc(k, np.geomspace(a, b, int(d*SR)), int(d*SR))
    save('sfx/dig', lp(nz(.09), 4)*np.exp(-T(.09)*30) + .3*sweep('sq', 120, 70, .09)*np.exp(-T(.09)*25), .5)
    save('sfx/gem', np.concatenate([osc('tri', f, int(.06*SR))*env(int(.06*SR)) for f in (1046, 1318, 1760)]), .55)
    save('sfx/sonar', (np.sin(2*np.pi*880*T(.8)) + .4*np.sin(2*np.pi*1320*T(.8)))*np.exp(-T(.8)*5), .5)
    save('sfx/pressure_wave', sweep('saw', 420, 90, .18)*env(int(.18*SR)) + .6*lp(nz(.18), 6)*env(int(.18*SR)), .6)
    save('sfx/rock_fall', lp(nz(.55), 14)*np.exp(-T(.55)*5)*3 + .6*sweep('sin', 95, 38, .55)*np.exp(-T(.55)*4), .85)
    save('sfx/overheat', np.concatenate([osc('sq', f, int(.1*SR))*env(int(.1*SR)) for f in (620, 440, 620, 440)]), .45)
    n = int(.5*SR); save('sfx/tire_screech', (osc('saw', 1150 + 160*np.sin(2*np.pi*23*T(.5)), n)*.4 + np.diff(nz(.5), prepend=0)*.5)*env(n, .02, .2), .42)
    save('sfx/nitro', (lp(nz(.7), 5) + .5*sweep('saw', 90, 520, .7))*env(int(.7*SR), .05, .3), .7)
    save('sfx/car_crash', lp(nz(.5), 3)*np.exp(-T(.5)*8) + .6*sweep('sq', 180, 40, .5)*np.exp(-T(.5)*7), .85)
    save('sfx/emp', (sweep('sin', 1800, 60, .6) + .4*osc('sq', 55, int(.6*SR)))*env(int(.6*SR), .005, .35), .7)
    save('sfx/assist', np.concatenate([(osc('saw', f, int(.09*SR)) + osc('sq', f*2, int(.09*SR))*.4)*env(int(.09*SR)) for f in (392, 523, 659)] + [(osc('saw', 784, int(.4*SR)) + osc('saw', 790, int(.4*SR)))*env(int(.4*SR), .005, .3)]), .6)
    save('sfx/rank_up', np.concatenate([osc('tri', f, int(.05*SR))*env(int(.05*SR)) for f in (660, 880, 1320)]), .4)
    save('sfx/wipe', lp(nz(.3), 7)*env(int(.3*SR), .08, .16) + .15*sweep('sin', 300, 900, .3)*env(int(.3*SR), .05, .15), .4)
    save('sfx/thunder', lp(nz(1.1), 20)*np.exp(-T(1.1)*3.2)*3 + nz(1.1)*np.exp(-T(1.1)*26)*.7, .8)
    save('sfx/star_get', np.concatenate([osc('tri', f, int(.07*SR))*env(int(.07*SR)) for f in (784, 988, 1175, 1568)]), .5)
    n = int(1.4*SR); save('sfx/hyper_beam', (osc('saw', 110, n) + osc('saw', 111.3, n) + .8*sweep('sq', 220, 880, 1.4) + .4*lp(nz(1.4), 3))*env(n, .06, .4), .8)

what = sys.argv[1] if len(sys.argv) > 1 else 'all'
if what in ('sprites', 'all'): make_sprites()
if what in ('portraits', 'all'): make_portraits()
if what in ('audio', 'all'): make_audio()
