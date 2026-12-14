from string import ascii_uppercase
from PIL import Image
from py65.devices.mpu6502 import MPU

ABC = ascii_uppercase[:24]
PALETTE = ("000000 ffffff 883932 67b6bd 8b3f96 55a049 40318d bfce72 "
           "8b5429 574200 b86962 505050 787878 94e089 7869c4 9f9f9f")
TYPES = {"D": "DAY", "N": "NIGHT", "S": "SNOW"}
PHASE = 27


def execute(m, start, *stops):
    """Spustí výhradně původní úsek programu na kopii RAM, bez ROM, I/O a IRQ."""
    cpu = MPU(memory=m, pc=start)
    for count in range(200_000):
        if cpu.pc in stops:
            return
        if not (0x8000 <= cpu.pc < 0xA400):
            raise ValueError("Neočekávaný skok na $%04X" % cpu.pc)
        cpu.step()
    raise RuntimeError("Úsek $%04X nedoběhl" % start)


def prepare(original, track):
    m = original.copy()
    m[:256] = bytes(256)  # včetně generátoru dekorací $26–28
    m[0x3B], m[7] = 1, track + 1
    execute(m, 0x8FB8, 0x9098)
    for _ in range(PHASE):
        execute(m, 0x9462, 0x9494)
    assert m[0x6A] == PHASE
    return m


def strip(m):
    image = Image.new("P", (2048, 48))
    image.putpalette(bytes.fromhex(PALETTE))
    shared = [m[0x6B], m[0x3D], m[0x3E]]
    pixels = image.load()
    for pos in range(1536):
        glyph = 0x6800 + m[0xE000 + pos] * 8
        color = m[0xE600 + pos] & 15
        colors = shared + [color & 7] if color & 8 else [shared[0], color]
        for y, row in enumerate(m[glyph:glyph+8]):
            for x in range(8):
                idx = (row >> (6 - (x & 6))) & 3 if color & 8 else (row >> (7 - x)) & 1
                pixels[(pos % 256) * 8 + x, (pos // 256) * 8 + y] = colors[idx]
    return image
