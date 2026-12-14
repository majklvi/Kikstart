"""Static translation of the reachable racing routines for the supplied PRG only."""
from py65.devices.mpu6502 import MPU
from py65.disassembler import Disassembler

# AL, BL and CL are A, X and Y. Upper halves of BX/CX stay zero.
# DH stores carry. DL stores the last N/Z result across calls and stores.
ROOTS = (0x9573, 0x92B8, 0x92F7, 0x9BA5, 0xA179)
# SID calls and the out-of-range screen dispatcher at the end of CPU control.
SKIP = (0x8DCF, 0x8DFA, 0x81EB)


def emit(op, mode, v):
    if op == 'JSR' or op == 'JMP':
        return [('call' if op == 'JSR' else 'jmp') + f' sub_{v:04x}']
    if mode == 'rel':
        r, cond = {'BCC': ('dh','z'), 'BCS': ('dh','nz'), 'BNE': ('dl','nz'),
                   'BEQ': ('dl','z'), 'BMI': ('dl','s'), 'BPL': ('dl','ns')}[op]
        return [f'test {r},{r}', f'j{cond} sub_{v:04x}']
    simple = {'RTS':'ret', 'PHP':'push dx', 'PLP':'pop dx', 'PHA':'push ax',
              'PLA':'pop ax|mov dl,al', 'CLC':'mov dh,0', 'SEC':'mov dh,1',
              'NOP':'nop', 'TAX':'mov bl,al|mov dl,al', 'TAY':'mov cl,al|mov dl,al',
              'TYA':'mov al,cl|mov dl,al', 'DEX':'dec bl|mov dl,bl',
              'DEY':'dec cl|mov dl,cl', 'INY':'inc cl|mov dl,cl'}
    if op in simple:
        return simple[op].split('|')
    if op == 'BIT':
        # $962B falls into BIT $8A, then JSR $81EB and RTS. Flags are dead.
        assert v == 0x8a
        return ['nop']
    pre = []
    m = f'byte [0x{v:x}]'
    if mode == 'imm':
        m = str(v)
    elif mode == 'acc':
        m = 'al'
    elif mode == 'aby':
        pre = ['mov si,cx']
        m = f'byte [si+0x{v:x}]'
    elif mode == 'abx':
        m = f'byte [bx+0x{v:x}]'
    elif mode == 'iny':
        pre = [f'mov si,[{v}]', 'add si,cx']
        m = 'byte [si]'
    else:
        assert mode in ('abs','zpg')
    if op[:2] in ('LD','ST'):
        r = {'A':'al','X':'bl','Y':'cl'}[op[-1]]
        return pre + ([f'mov {r},{m}', f'mov dl,{r}'] if op.startswith('L') else [f'mov {m},{r}'])
    if op in ('CMP','CPX'):
        return pre + ['mov dl,' + ('al' if op=='CMP' else 'bl'), 'sub dl,'+m, 'setnc dh']
    if op in ('ADC','SBC'):
        return pre + ['shr dh,1'] + (['adc al,'+m,'setc dh'] if op=='ADC' else
                                     ['cmc','sbb al,'+m,'setnc dh']) + ['mov dl,al']
    if op in ('ORA','AND','EOR'):
        return pre + [{'ORA':'or','AND':'and','EOR':'xor'}[op]+' al,'+m,'mov dl,al']
    if op in ('INC','DEC'):
        return pre + [op.lower()+' '+m, 'mov dl,'+m]
    if op in ('ASL','LSR','ROL'):
        shift = {'ASL':'shl','LSR':'shr','ROL':'rcl'}[op]
        return pre + (['shr dh,1'] if op=='ROL' else []) + [shift+' '+m+',1','setc dh','mov dl,'+m]
    raise ValueError(op)


def translate(data):
    cpu = MPU(memory=data)
    decoder = Disassembler(cpu)
    pending = list(ROOTS)
    code = {}
    events = {0x9845:'falls',0x9e19:'falls+1',0x9ad2:'flames',0xa0a6:'flames+1'}
    while pending:
        pc = pending.pop()
        if pc in code:
            continue
        if pc in SKIP:
            code[pc] = ['ret']
            continue
        assert 0x92B8 <= pc <= 0xA371, hex(pc)
        op, mode = cpu.disassemble[data[pc]]
        size, line = decoder.instruction_at(pc)
        v = int.from_bytes(data[pc+1:pc+size], 'little')
        if mode == 'rel':
            v = pc + 2 + (v if v < 128 else v-256)
        if mode == 'rel' or op in ('JMP','JSR'):
            pending.append(v)
        if op not in ('JMP','RTS'):
            pending.append(pc+size)
        if pc in events:
            assert op=='JSR' and v in (0x8DCF,0x8DFA)
            code[pc] = ['; '+line, f'mov [cs:{events[pc]}],al']
        else:
            code[pc] = ['; '+line] + emit(op,mode,v)
    return ''.join(f'sub_{pc:04x}:\n    ' + '\n    '.join(code[pc]) + '\n' for pc in sorted(code))
