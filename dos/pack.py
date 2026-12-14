"""One independently decodable LZ stream per destination bank, little endian."""
from struct import pack, unpack_from

BLOCK = 16384
FILES = ('KIKUI.GFX','KIKLAND.GFX','KIKSTART.MAP','KIKSTART.SFX','KIKSTART.MUS')
PROGRAMS = ('KIKSTART.COM','KIK286.COM')


def encode(src):
    # Literal runs store 1..128 bytes. A match copies 3..130 bytes forward.
    out = bytearray()
    last = {}
    i = pending = 0
    while i < len(src):
        key = src[i:i+3]
        pos = last.get(key, -1)
        last[key] = i
        best = dist = 0
        for p in (pos, i-2368, i-320, i-1):
            if p < 0 or src[p:p+3] != key:
                continue
            n = 3
            while n < 130 and i+n < len(src) and src[p+n] == src[i+n]:
                n += 1
            if n > best:
                best, dist = n, i-p
            if n == 130:
                break
        if best >= 4:
            if i > pending:
                out.append(i-pending-1)
                out += src[pending:i]
            out += pack('<BH', best+125, dist)
            i += best
            pending = i
        else:
            i += 1
            if i-pending == 128 or i == len(src):
                out.append(i-pending-1)
                out += src[pending:i]
                pending = i
    return bytes(out)


def decode(data):
    pos = 0
    while pos < len(data):
        size, length = unpack_from('<HH', data, pos)
        pos += 4
        end = pos+size
        buf = bytearray()
        while pos < end:
            code = data[pos]
            pos += 1
            if code < 128:
                buf.extend(data[pos:pos+code+1])
                pos += code+1
            else:
                distance, = unpack_from('<H', data, pos)
                pos += 2
                assert 0 < distance <= len(buf)
                for _ in range(code-125):
                    buf.append(buf[-distance])
        assert pos == end and len(buf) == length <= BLOCK
        yield buf


def unpack(folder, name):
    return b''.join(decode((folder/name).read_bytes()))


EGA = ('000000','0000aa','00aa00','00aaaa','aa0000','aa00aa','aa5500','aaaaaa',
       '555555','5555ff','55ff55','55ffff','ff5555','ff55ff','ffff55','ffffff')


def ega_palette(pal,kind):
    colors = [bytes.fromhex(rgb) for rgb in EGA]
    result = bytearray()
    for i in range(256):
        rgb = [round(c*255/63) for c in pal[3*i:3*i+3]]
        def distance(k):
            return sum(w*(a-b)**2 for w,a,b in zip((3,4,2),rgb,colors[k]))
        result.append(min(range(16),key=distance))
    # Preserve the contrast of small glyphs, lines and team markings.
    overrides = {'menu': {255:15,223:11,195:14,148:12,9:0,47:1,212:7,136:10},
                 'race': {0:0,38:15,57:11,130:14,53:12,41:0,4:1,242:7,25:10}}
    for index,color in overrides.get(kind,{}).items():
        result[index] = color
    return pal+result


LAND = 1024+68*2368+201*384+55*64


def landscape(folder, theme):
    data = unpack(folder,'KIKLAND.GFX')
    return data[theme*LAND:(theme+1)*LAND]


def build(out, tmp, raw, maps_data, scenes):
    files = {name:bytearray() for name in FILES}
    table, boot, bss = [], [], []
    def group(name, label):
        table.extend([label+':', 'dw file'+str(FILES.index(name)), 'dd '+str(len(files[name]))])
    def bank(name, data):
        for i in range(0,len(data),BLOCK):
            src = bytes(data[i:i+BLOCK])
            packed = encode(src)
            assert len(packed) <= 16512
            chunk = pack('<HH',len(packed),len(src))+packed
            assert next(decode(chunk)) == src
            files[name] += chunk

    ui, editor, maps, sound, music = FILES
    for i,name in enumerate(FILES):
        table.append(f"dd LENGTH{i}\nfile{i} db '{name}',0")
    for j,label in enumerate(('title','menu')):
        group(ui,'asset_'+label)
        offset = 64768*j
        bank(ui,ega_palette(raw[offset:offset+768],label))
        bank(ui,raw[offset+768:offset+64768])
    group(ui,'asset_bikes')
    bank(ui,raw[129536:171872])
    for j,(ids,details) in enumerate(maps_data):
        group(maps,'map'+str(j))
        bank(maps,ids)
        bank(maps,details)
    boot += ['call defaults_from_maps']
    for j,(state,_) in enumerate(scenes):
        group(maps,'seed'+str(j))
        bank(maps,state[:0x470])
        bank(maps,state[0x970:0xa70])
    for j,(_,scene) in enumerate(scenes):
        group(editor,'scene'+str(j))
        bank(editor,ega_palette(scene[:768],'race'))
        pos = 768
        for size in (56832,56832,47360,144*384,57*384,55*64):
            bank(editor,scene[pos:pos+size])
            pos += size
        assert pos == len(scene)
    for name, entries in [(maps,('ed_table:editor','names:names')),
                          (music,('music_data:music','menu_patch:score')),
                          (sound,('start_notes:start','instruments:patches')),
                          (ui,('font:font','icons:icons','fire:fire','tiles:moving'))]:
        label = 'boot_'+str(FILES.index(name))
        group(name,label)
        boot += ['mov si,'+label,'call open_asset']
        for entry in entries:
            target,stem = entry.split(':')
            data = (tmp/(stem+'.bin')).read_bytes()
            bank(name,data)
            if target == 'icons':
                # The tail of the second terrain bank is always unused.
                assert len(data) <= 65536 - 24*2368
                bss += ['%ifdef AT286', 'icons equ BLOCK', '%else', f'icons resb {len(data)}', '%endif']
                boot += ['%ifdef AT286', 'push ds', 'mov ax,cs', 'add ax,4000h', 'mov ds,ax', '%endif']
            else:
                bss.append(f'{target} resb {len(data)}')
            boot += ['mov dx,'+target,'mov cx,'+str(len(data)),'call read']
            if target == 'icons':
                boot += ['%ifdef AT286', 'pop ds', '%endif']
    for name, data in files.items():
        (out/name).write_bytes(data)
        print(name,len(data))
    table = [f'%define LENGTH{i} {len(files[n])}' for i,n in enumerate(FILES)] + table
    (tmp/'assets.inc').write_text('\n'.join(table+['load_assets:']+boot+['ret'])+'\n')
    (tmp/'buffers.inc').write_text('\n'.join(bss)+'\n')
