"""Build the native DOS demo from shared port assets."""
import argparse
import json
import csv
import math
import io
import pack
from functools import lru_cache
from pathlib import Path
import subprocess
import zipfile

from PIL import Image
from translate import translate

HERE = Path(__file__).resolve().parent
import tracks
ROOT = HERE.parent

OUT = HERE / 'bin'
TMP = ROOT / '.work/dos/obj'
ART = ROOT / 'art'
RAM = bytearray(65536)
RAM[0xf100:0xf102] = bytes([0x30, 0x31])  # START columns in the DOS initial state
for file, address in json.loads((ROOT / 'assets/sections.json').read_text()).items():
    start = int(address, 16)
    block = (ROOT / file).read_bytes()
    memoryview(RAM)[start:start+len(block)] = block
PAL = (ART / 'studie-01/dos.pal').read_bytes()
RGB = [tuple(round(c*255/63) for c in PAL[i:i+3]) for i in range(0,768,3)]


@lru_cache(None)
def ink(rgb):
    if isinstance(rgb, str):
        rgb = bytes.fromhex(rgb)
    return min(range(1,256), key=lambda k: sum((a-b)**2 for a,b in zip(rgb, RGB[k])))


def landscape(kind, protected):
    """Allocate weather colours without changing the HUD or sprite indices."""
    pal = bytearray(PAL)
    slots = iter(i for i in range(1,256) if i not in protected)
    night = kind == 'NIGHT'

    def ramp(a,b,n):
        result = []
        for j in range(n):
            i = next(slots)
            for k,(lo,hi) in enumerate(zip(bytes.fromhex(a),bytes.fromhex(b))):
                pal[3*i+k] = round((lo+(hi-lo)*j/(n-1))*63/255)
            result.append(i)
        return result

    sky = ramp('030627','46228d',48) if night else ramp('3978e3','ffcfbe',48)
    rocks = ramp('0a1039','6769bb',32) if night else ramp('143064','b4deff',32)
    light = ramp('373f90','ace2ff',16) if night else ramp('62adf3','ffffff',16)
    water = ramp('08103a','4849aa',8) if night else ramp('174dae','88e4ff',8)
    gold = ramp('aa5817','fff1af',8)
    colors = {0:rocks[:4],5:light[8:],9:rocks[4:20],3:light[2:10],
              6:water,1:light[12:],7:gold,4:gold,2:gold}
    sky_rows = [bytearray(2048) for _ in range(68)]
    # Fixed world coordinates keep highlights stationary under both cameras.
    for x in range(2048):
        ridge = min(58+abs(x%w-w//2)*2-(x//w*17)%h for w,h in ((9,8),(13,6)))
        for y in range(68):
            c = sky[min(y,47)]
            if night and (x*97+y*113+x*y*3)%421==0:
                c = light[14]
            if not night:
                cloud = (x+y*3)%149
                if abs(y-13+int(2*math.sin(x/11))) < (26-abs(cloud-53))/7:
                    c = light[14] if y<12 else sky[39+(y%5)]
            u = (x-205)%512
            if (u-6)**2+(y-15)**2<=18 and (not night or (u-4)**2+(y-14)**2>14):
                c = gold[7]
            for w,base,height in ((64,40,9),(128,45,11)):
                side = (x+w//3)%w-w//2
                edge = base-height*((x+w//3)//w*7%5)/4+abs(side)*0.46
                grain = (x*17+y*23+x*y)%7
                d = y-int(edge)-grain//4
                if d>=0:
                    facet = (x+y*(2 if side<0 else -2))%13
                    shade = (4 if side<0 else 0)+grain//3+facet//5
                    if night:
                        c = rocks[(7 if w==64 else 2)+shade]
                    elif d < (facet//3+1 if side<0 else 2):
                        c = light[10+grain%6]
                    else:
                        c = rocks[(19 if w==64 else 11)+shade]
            if y>=ridge:
                c = rocks[1 if night else 5+(x+y)%5]
            sky_rows[y][x] = c
    return pal,sky_rows,colors,rocks,light,night


def frost(weather,x,y,c,col,depth,decoration,noise):
    _,_,colors,rock,rim,night = weather
    if y>=60 and col not in (140,141):
        if y<62:
            return rim[15-noise//3-(y-60)*6]
        return rock[(x+2*y)%11//2+noise//3]
    if decoration:
        if c==0:
            return rock[2]
        return rock[(8 if night else 17)+noise+(x+y*2)%7]
    if col in (140,141) or (y<60 and col>44 and col<159):
        palette = colors.get(c,colors[9])
        return palette[noise%len(palette)]
    if depth<2:
        return rim[15-noise//3-depth*5]
    # Several oblique planes, separated by thin fractures under the lip.
    facet = (x+2*y+(x//17)*3)%19
    shade = (facet//4 + ((x+2*y)//19*7)%6 + noise//3)
    if depth==2 or facet==0:
        shade = 0
    if night:
        return rock[shade//2]
    return rock[shade+max(0,12-depth//2)]


def course(state, weather, foreground=False):
    """Pack 68 scanlines. Repeat 320 columns on the right to remove the wrap branch."""
    m = state.copy()
    # Use daylight material IDs even when the VIC night palette merges them.
    m[0x6b],m[0x3d],m[0x3e] = 14,5,9
    for p in range(1536):
        m[0xe600+p] = m[0x1460+m[0xe000+p]]
    m[0x6f80:0x6fe8] = bytes(104)  # animated VIC tiles are drawn at run time
    cells = tracks.strip(m).load()
    mat = Image.open(ART / 'studie-01/dos-materialy.png').convert('RGB')
    sky = [[ink(tuple(v//8*8 for v in mat.getpixel((4+5*x,3+int(y*4.86)))))
            for x in range(312)] for y in range(68)]
    terrain = bytearray()
    depths = [0]*2048
    for y in range(68):
        row = bytearray()
        for x in range(2048):
            c = 14 if y < 20 else cells[x,y-20]
            col = m[0xf200+x//8]
            noise = (x*29+y*17+(x*y)%37) % 8
            color = sky[y][min(x%624,623-x%624)]
            if weather:
                color = weather[1][y][x]
            if foreground:
                color = 0
            if c == 14:
                depths[x] = 0
            else:
                depth = depths[x]
                depths[x] += 1
                r = (y-20)//8
                decoration = m[0xe000+r*256+x//8] != RAM[0x800+r*208+col]
                if decoration:
                    depths[x] = 0
                if weather:
                    color = frost(weather,x,y,c,col,depth,decoration,noise)
                elif y >= 60 and col not in (140,141):
                    color = ink(mat.getpixel((5+x%312*5,[613,625,638,662,671,686,704,715][y-60])))
                elif decoration:
                    leaves = ('143524','246322','459a1c','88d30b','ceff36')
                    level = (x%8+noise//2+y%3)//3
                    color = ink(leaves[0 if c==0 else level])
                elif c == 6:
                    color = ink(['9be9ff','22bcff','078be2','0667cf','0649b3','063594'][min(5,max(0,y-62))])
                elif c == 0:
                    color = ink('111827')
                elif c == 5:
                    grass = ('b5f22d','91d53b','70c327','429928','236c23','154725')
                    color = ink(grass[min(5,depth//3+noise//3)])
                elif c == 9:
                    if 1 <= col <= 44:
                        color = ink(mat.getpixel((32+(x%250)*5,342+6*(y-20))))
                    else:
                        timber = ('ffce40','bd661c','a95112','754225','4d271b')
                        grain = (y+x//11+noise//5)%5
                        color = ink(timber[0 if depth==0 else 4 if x%8==7 else 1+grain%3])
                else:
                    color = ink({3:'acddff',4:'ed7121',7:'ffde41',1:'ffffff'}.get(c,'70df39'))
            row.append(color)
        terrain.extend(row+row[:320])
    return terrain


def sprites():
    sheet = Image.open(ROOT / 'assets/graphics/sprites-day.png')
    boom = Image.open(ROOT / 'assets/graphics/explosion-day.png')
    out = bytearray()
    # Helmet centres follow the rotating rider, including inverted poses.
    helmets = [(11,1),(8,4),(2,6),(3,9),(10,4),(15,5),(16,8),
               (14,17),(7,16),(5,8)] + [None]*18 + [(10,2),(9,5),(11,5),(11,5),
              (12,5),(14,5),(15,5),(17,6),(18,5)]
    for player in range(2):
        for i in range(42):
            for y in range(21):
                for x in range(24):
                    p = (sheet.getpixel((i%8*24+x,i//8*21+y)) if i<37
                         else boom.getpixel(((i-37)*24+x,y)))
                    if p == 16:
                        out.append(0)
                        continue
                    if i >= 37:
                        heat = (x-12)**2+(y-10)**2+(x*7+y*13)%31
                        color = ('fffaff','ffdf32','ff7715','ff4412')[min(3,heat//32)]
                    elif 10 <= i < 28:
                        color = {0:'091326',2:'ff5423' if not player else '1285ff',7:'ffce40'}.get(p,'ccd8e2')
                        if p==0:
                            top = not y or sheet.getpixel((i%8*24+x,i//8*21+y-1))==16
                            if top:
                                color = '94bbdc' if y<11 else '637fa1'
                        elif p==7 and (x+y)%5==0:
                            color = 'fff6d8'
                    else:
                        hx,hy = helmets[i]
                        radius = (x-hx)**2+(y-hy)**2
                        if radius<=5:
                            color = '182643' if y==hy and x>=hx else 'fff6d8'
                        elif radius<92:
                            suit = ('ff4c14','ffb638','c42313') if not player else ('1285ff','36f3ff','082c8d')
                            color = suit[1 if (x+y)%4==0 else 2 if radius>60 else 0]
                        else:
                            color = 'e4e6ed' if radius<130 else '202844'
                    out.append(ink(color))
    return out


FLAME = ('ff5523','ff8e14','ffbd32','ffd641','fffaff')


def fire():
    """Expand the eight animated VIC glyphs into a phase table and 16x32 frames."""
    m = tracks.prepare(RAM,0)
    phases = bytearray(192)
    frames = [bytes(512)]
    for _ in range(192):
        tracks.execute(m,0x9462,0x9494)
        pixels = bytearray()
        for y in range(32):
            for x in range(16):
                value = m[0x6f80+y//8*16+x//8*8+y%8]
                color = (value>>(6-(x%8//2)*2))&3
                heat = min(4,2*(color-1)+int(y>=16))
                pixels.append(ink(FLAME[heat]) if color else 0)
        if pixels not in frames:
            frames.append(bytes(pixels))
        phases[m[0x6a]] = frames.index(pixels)
    assert len(frames)==9
    return phases+b''.join(frames)


WATER = ('9be9ff','22bcff','078be2','0667cf','0649b3','063594')
METAL = ('ffbd32','fffaff','244064')


def moving_tiles():
    """Five frame indices per phase for VIC tiles F8..FC, then unique 8x8 tiles."""
    m = tracks.prepare(RAM,0)
    phases = bytearray(192*5)
    frames = []
    for _ in range(192):
        tracks.execute(m,0x9462,0x9494)
        for tile in range(5):
            start = 0x6fc0+8*tile
            pixels = bytearray()
            for y,row in enumerate(m[start:start+8]):
                for x in range(8):
                    c = (row >> (6-2*(x//2))) & 3
                    if tile < 2:
                        lit = y==0 or not (m[start+y-1] & (3 << (6-2*(x//2))))
                        color = WATER[0 if lit else max(1,min(5,y-2-(c==3)))]
                    else:
                        color = METAL[c-1]
                    pixels.append(ink(color) if c else 0)
            if pixels not in frames:
                frames.append(bytes(pixels))
            phases[m[0x6a]*5+tile] = frames.index(pixels)
    return phases+b''.join(frames)


def boundary_cases():
    """Prepare only the input data, leaving the expected outputs in tests.csv."""
    with (ROOT/'assets/tracks/tests.csv').open() as f:
        rows = list(csv.DictReader(f))
    result = []
    for r in rows:
        col = int(r['column'][1:],16)
        height = RAM[0x2950+col]
        result.append(f"dw sub_{r['entry'][1:].lower()}")
        values = (RAM[0x2880+col],height,height-int(r['depth'] or 0),
                  int(r['speed'] or 0),int(r['input_f9'][1:] or 'ff',16),
                  8 if r['depth'] else 7)
        result.append('db '+','.join(map(str,values)))
    return '\n'.join(result)+'\n'


def editor_tables():
    with (ROOT/'assets/tracks/editor.csv').open() as f:
        rows = list(csv.DictReader(f))
    assert len(rows)==64 and ''.join(sorted(r['key'] for r in rows))==''.join(r['key'] for r in rows)
    data = bytearray()
    for key in tracks.ABC:
        group = [r for r in rows if r['key']==key]
        assert 1<=len(group)<=5 and len(group[0]['name'])<16
        data.extend(group[0]['name'].encode().ljust(16,b'\0'))
        data.extend([rows.index(group[0]),len(group)])
    for r in rows:
        ids = bytes.fromhex(r['ids_hex'])
        assert 1<=len(ids)<=15 and max(ids)<=200
        data.extend(bytes([len(ids)])+ids.ljust(15,b'\0'))
    for base in [0x2880,0x2950,0x2a20,0x2af0,0x2bc0]:
        data.extend(RAM[base:base+201])
    with (ROOT/'assets/tracks/columns.csv').open() as f:
        columns = list(csv.DictReader(f))
    assert [int(r['id']) for r in columns]==list(range(201))
    data.extend(ord(r['family'])-65 if r['family']!='START' else 23 for r in columns)
    return data


def editor_art(f,weather):
    # Unobstructed scenery and one transparent 8x48 strip per column ID.
    state = tracks.prepare(RAM,0)
    state[0xe000:0xe600] = bytes(1536)
    f.write(course(state,weather))
    state[0xf200:0xf300] = bytes(range(201))+bytes(55)
    for y in range(6):
        state[0xe000+y*256:0xe000+y*256+201] = RAM[0x800+y*208:0x800+y*208+201]
    atlas = course(state,weather,True)
    for col in range(201):
        for y in range(20,68):
            pos = y*2368+col*8
            f.write(atlas[pos:pos+8])


def menu_buttons(img):
    """Retain the study's pixels for the default state, invert ink for focus."""
    pal = img.getpalette()
    def rgb(i):
        return pal[3*i:3*i+3]
    def recolor(i,src,dst):
        if i in src:
            return dst[src.index(i)]
        a,b = map(rgb,src)
        delta = [y-x for x,y in zip(a,b)]
        t = sum((x-y)*d for x,y,d in zip(rgb(i),a,delta))/sum(d*d for d in delta)
        t = min(1,max(0,t))
        target = [(1-t)*x+t*y for x,y in zip(*map(rgb,dst))]
        return min(range(256),key=lambda j: sum((x-y)**2 for x,y in zip(rgb(j),target)))
    states = [(52,247),(195,14)]
    out = bytearray()
    for selected in (False,True):
        for i in range(5):
            x = 5+31*i
            pixels = img.crop((x,147,x+28,169)).tobytes()
            if selected!=(i==0):
                mapping = {j:recolor(j,states[i==0],states[selected]) for j in set(pixels)}
                # The rounded border shades are not part of the glyph ramp.
                mapping.update({43:24,166:47} if i==0 else {24:43,47:166})
                pixels = bytes(mapping[j] for j in pixels)
            out.extend(pixels)
    return out


def music_tables():
    data = bytearray()
    for base in (0x1ba8,0x1bc8,0x2e00,0x2de0):
        for i in range(16):
            word = RAM[base+i]+256*RAM[base+i+16]
            data.extend(round(word*985248/2**24).to_bytes(2,'little'))
    return data+RAM[0x1be8:0x1fe8]+RAM[0x2200:0x2300]


def start_signal():
    # The last pair on each tick is the active note after the motor reset.
    notes = bytearray()
    for tick in range(97):
        n = 24+tick//3+(0,3,7)[tick%3]
        word = RAM[0x2300+n]+256*RAM[0x2340+n]
        notes.extend(round(word*985248/2**24).to_bytes(2,'little'))
    return notes


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--nasm', default='nasm')
    args = parser.parse_args()
    TMP.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(exist_ok=True)
    nasm = str(Path(args.nasm).resolve()) if Path(args.nasm).exists() else args.nasm
    for file,flags,size in [('patches',[],97),('score',['-DSCORE'],54)]:
        path = TMP/(file+'.bin')
        subprocess.run([nasm,*flags,'-f','bin','-Werror','-o',str(path),str(HERE/'patches.asm')],check=True)
        assert path.stat().st_size == size
    (TMP/'music.bin').write_bytes(music_tables())
    (TMP/'start.bin').write_bytes(start_signal())
    (TMP/'logic.inc').write_text(translate(RAM),encoding='ascii')
    (TMP/'cases.inc').write_text(boundary_cases(),encoding='ascii')
    (TMP/'editor.bin').write_bytes(editor_tables())
    with (ROOT/'assets/tracks/courses.csv').open() as catalog:
        courses = list(csv.DictReader(catalog))
    (TMP/'names.bin').write_bytes(b''.join(
        (r['course']+'  '+r['title']).encode().ljust(24,b'\0') for r in courses))
    (TMP/'fire.bin').write_bytes(fire())
    (TMP/'moving.bin').write_bytes(moving_tiles())
    font = bytearray(RAM[0x6000:0x6180])
    font[27*8:28*8] = bytes.fromhex('7cc6061c30003000')  # ? for hidden courses
    (TMP/'font.bin').write_bytes(font)
    colors = dict(WHITE='fffaff',CYAN='31e7ff',GOLD='ffbd32',RED='ff5523',
                  DARK='081326',STEEL='244064',PALE='a5cbe6',GREEN='97ef41')
    defs = [f'%define {k} {ink(v)}' for k,v in colors.items()]
    defs.append('%define WEATHER_IDS '+','.join(str(('DAY','SNOW','NIGHT').index(r['type'])) for r in courses))
    with io.BytesIO() as f:
        for name in ('title','menu'):
            path = ART/'studie-05'/f'{name}-dos'
            img = Image.open(path.with_suffix('.png'))
            f.write(path.with_suffix('.pal').read_bytes())
            f.write(img.tobytes())
            if name=='menu':
                (TMP/'icons.bin').write_bytes(menu_buttons(img))
                pal=img.getpalette()
                for k,v in colors.items():
                    key=min(range(256),key=lambda j:sum((a-b)**2 for a,b in zip(pal[3*j:3*j+3],bytes.fromhex(v))))
                    defs.append(f'%define M_{k} {key}')
        bikes = sprites()
        f.write(bikes)
        protected = set(bikes) | {ink(v) for v in (*colors.values(),*WATER,*METAL,*FLAME)}
        themes = {k:landscape(k,protected) for k in ('NIGHT','SNOW')}
        maps, seeds, scenes = [], {}, []
        offsets = (7,38,39,40,61,62,107,226,229,230,231)
        for index,row in enumerate(courses):
            state = tracks.prepare(RAM,index)
            ids = state[0xf200:0xf300]
            assert ids == RAM[0xa400+index*256:0xa500+index*256]
            decor = bytearray()
            for y in range(6):
                for x,col in enumerate(ids):
                    tile = state[0xe000+y*256+x]
                    if tile == RAM[0x800+208*y+col]:
                        continue
                    if tile == 151:
                        assert y == 5 and col not in (140,141)
                        continue  # the continuous bottom edge covers this cell
                    assert 48 <= tile <= 102 and y < 5
                    decor.extend((x,y,tile-48))
            tracks.execute(state,0x91ab,0x9215)
            state[0x23],state[0x6a],state[0x71] = 90,97,5
            state[0x42:0x44] = bytes([7,7])
            state[0x4a:0x4c] = bytes([64,64])
            initial = state[:256]+state[0x21d0:0x2540]+state[0xec00:0xf300]
            check = seeds.setdefault(row['type'],initial).copy()
            for k in offsets:
                check[k] = initial[k]
            for y,base in enumerate((0x2950,0x2a20,0x2af0,0x2bc0,0x2880)):
                check[0x470+y*256:0x570+y*256] = bytes(RAM[base+c] for c in ids)
            check[0xa70:] = ids
            assert check == initial
            details = bytes(initial[k] for k in offsets)+bytes([len(decor)//3])+decor
            assert len(details) <= 512
            maps.append((ids, details.ljust(512,b'\0')))
        for theme in ('DAY','SNOW','NIGHT'):
            weather = themes.get(theme)
            scene = io.BytesIO()
            scene.write(weather[0] if weather else PAL)
            editor_art(scene,weather)
            # One transparent 8x8 cell for each scenery glyph used by the maps.
            state = tracks.prepare(RAM,0)
            state[0xe000:0xe600] = bytes(1536)
            state[0xf200:0xf300] = bytes(256)
            state[0xe200:0xe237] = bytes(range(48,103))
            atlas = course(state,weather,True)
            for x in range(55):
                for y in range(36,44):
                    p = 2368*y+x*8
                    scene.write(atlas[p:p+8])
            scenes.append((seeds[theme],scene.getvalue()))
        pack.build(OUT,TMP,f.getvalue(),maps,scenes)
    (TMP/'colors.inc').write_text('\n'.join(defs)+'\n',encoding='ascii')
    for name in pack.PROGRAMS:
        flags = ['-DAT286'] if name == 'KIK286.COM' else []
        subprocess.run([nasm,*flags,'-I',str(HERE)+'/', '-f','bin','-Werror','-o',str(OUT/name),
                        str(HERE/'game.asm')],cwd=TMP,check=True)
    with zipfile.ZipFile(HERE/'KIKDOS.ZIP','w',zipfile.ZIP_DEFLATED) as z:
        for path in (*(OUT/n for n in pack.PROGRAMS+pack.FILES),HERE/'README.TXT'):
            item=zipfile.ZipInfo(path.name)
            item.external_attr=0x20
            data = path.read_bytes()
            if path.suffix == '.TXT':
                data = data.replace(b'\r\n',b'\n').replace(b'\n',b'\r\n')
            z.writestr(item,data,compress_type=zipfile.ZIP_DEFLATED)
    print('Built',HERE/'KIKDOS.ZIP')


if __name__ == '__main__':
    main()
