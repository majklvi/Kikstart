; PAL sound events are consumed once per logic tick, even on a dropped frame.
adlib db 0
last_pit dw 0
sound_state:
engines dw 0
falls dw 0
flames dw 0
parity db 0
voices times 9 dw 0
sound_bytes equ $-sound_state

; AL = OPL2 register, AH = data. Wait after address and data on the ISA bus.
opl_write:
    push ax
    push dx
    push cx
    mov dx,388h
    out dx,al
    mov cx,6
.address:
    in al,dx
    loop .address
    inc dx
    mov al,ah
    out dx,al
    dec dx
    mov cx,35
.data:
    in al,dx
    loop .data
    pop cx
    pop dx
    pop ax
    ret

op_offsets db 0,1,2,8,9,10,16,17,18
wood_notes equ instruments+81
tyre_notes equ wood_notes+8

sound_setup:
    cmp byte [adlib],0
    je .done
    mov ax,0bdh
    call opl_write
    mov si,instruments
    xor bx,bx
.channel:
    call program_channel
    inc bx
    cmp bx,9
    jb .channel
.done:
    ret

program_channel:
    mov al,0b0h
    add al,bl
    xor ah,ah
    call opl_write
    mov dl,[op_offsets+bx]
    add dl,20h
    mov cx,4
.operator:
    lodsb
    mov ah,al
    mov al,dl
    call opl_write
    lodsb
    mov ah,al
    mov al,dl
    add al,3
    call opl_write
    add dl,20h
    loop .operator
    lodsb
    mov ah,al
    mov al,0c0h
    add al,bl
    jmp opl_write

; BX = channel, AX = Hz. Keep envelopes running while the engine changes pitch.
sound_out:
    cmp byte [quiet],0
    jne .silent
    pushad
    mov si,bx
    shl si,1
    cmp [voices+si],ax
    je .exit
    mov [voices+si],ax
    cmp byte [adlib],0
    je .speaker
    test ax,ax
    jz .key
%ifdef AT286
    ; Rounded (Hz << 20) / 49716 using two 16-bit divisions.
    shl ax,4
    xor dx,dx
    mov cx,49716
    div cx
    mov di,ax
    mov ax,24858
    div cx
    mov dx,2000h
.block:
    test di,di
    jnz .down
    cmp ax,1023
    jbe .pitch
.down:
    add ax,1
    adc di,0
    shr di,1
    rcr ax,1
    add dx,400h
    jmp .block
%else
    movzx eax,ax
    shl eax,20
    add eax,24858
    xor edx,edx
    mov ecx,49716
    div ecx
    mov dx,2000h
.block:
    cmp eax,1023
    jbe .pitch
    inc eax
    shr eax,1
    add dx,400h
    jmp .block
%endif
.pitch:
    or ax,dx
    mov dl,ah
    mov ah,al
    mov al,0a0h
    add al,bl
    call opl_write
    mov ah,dl
.key:
    mov al,0b0h
    add al,bl
    call opl_write
    jmp .exit
.speaker:
    test ax,ax
    jz .off
    mov bx,ax
    mov dx,18
    mov ax,13534
    div bx
    cmp ax,[last_pit]
    je .exit
    mov [last_pit],ax
    mov al,0b6h
    out 43h,al
    mov ax,[last_pit]
    out 42h,al
    mov al,ah
    out 42h,al
    in al,61h
    or al,3
    out 61h,al
    jmp .exit
.off:
    mov word [last_pit],0
    in al,61h
    and al,0fch
    out 61h,al
.exit:
    popad
.silent:
    ret

silence:
    call sb_stop
    xor ax,ax
    xor bx,bx
.loop:
    call sound_out
    inc bx
    cmp bx,9
    jb .loop
    ret

; Index 0..96 matches writes 1..97 from the supplied machine's SID.
start_sound:
    cmp byte [mute],0
    jne silence
    mov ax,97
    sub ax,[ready]
    mov si,ax
    shl si,1
    mov bl,3
    div bl
    movzx bx,ah
    cmp byte [adlib],0
    jne .fm
    xor bx,bx
    jmp .play
.fm:
    ; The zero-speed motor clears voice 0 before every start note.
    push bx
    xor bx,bx
    xor ax,ax
    call sound_out
    pop bx
.play:
    mov ax,[start_notes+si]
    jmp sound_out


; Optional DOS percussion: use the same material column as $9975.
previous_surface dw 0
impact dw 0
impact_pitch dw 0,0
contacts:
    xor bx,bx
.rider:
    xor ax,ax
    cmp byte [fs:42h+bx],7
    jne .type
    mov al,[fs:40h+bx]
    add al,7
    mov si,ax
    mov al,[fs:0f200h+si]
    ; IDs $35..3A and $5D..60 are timber, $BD..BE tyres.
    cmp al,35h
    jb .none
    cmp al,3ah
    jbe .timber
    cmp al,5dh
    jb .none
    cmp al,60h
    jbe .timber
    sub al,0bdh
    cmp al,1
    ja .none
    mov al,2
    jmp .type
.timber:
    mov al,1
    jmp .type
.none:
    xor al,al
.type:
    cmp al,[previous_surface+bx]
    je .same
    mov [previous_surface+bx],al
    mov byte [impact+bx],0
    test al,al
    jz .same
    mov byte [impact+bx],3
.same:
    movzx si,byte [impact+bx]
    test si,si
    jz .pitch
    dec byte [impact+bx]
.pitch:
    shl si,1
    cmp al,2
    je .tyre
    mov ax,[wood_notes+si]
    jmp .save
.tyre:
    mov ax,[tyre_notes+si]
.save:
    imul si,bx,2
    mov [impact_pitch+si],ax
    inc bx
    cmp bx,2
    jb .rider
    ret

; The C64 alternates engines via $23. FM gives each rider a separate operator pair.
audio:
    cmp byte [mute],0
    jne silence
    cmp byte [finished],0
    jne silence
    call contacts
    cmp byte [sb_on],0
    je .motors_only
    call sb_events
.motors_only:
    movzx si,byte [parity]
    movzx ax,byte [engines]
    test ax,ax
    jz .second
    add ax,86
.second:
    movzx dx,byte [engines+1]
    test dx,dx
    jz .fall
    imul dx,3
    shr dx,2
    add dx,65
.fall:
    movzx cx,byte [falls+si]
    jcxz .alternate
    jmp .whistle
.alternate:
    xor si,1
    mov cl,[falls+si]
    xor si,1
.whistle:
    imul cx,15
    shr cx,2
    movzx di,byte [flames+si]
    test di,di
    jnz .fire
    xor si,1
    movzx di,byte [flames+si]
    xor si,1
    test di,di
    jz .mix
.fire:
    ; $8DFA descending noise bands, with alternate phases per video tick.
    sub di,32
    shl di,1
    or di,si
    xor di,15
    inc di
    imul di,54
.mix:
    cmp byte [adlib],0
    je .mono
    mov bx,3
    call sound_out
    inc bx
    mov ax,dx
    call sound_out
    inc bx
    mov ax,cx
    call sound_out
    inc bx
    mov ax,di
    call sound_out
    inc bx
    mov ax,[impact_pitch]
    call sound_out
    inc bx
    mov ax,[impact_pitch+2]
    jmp sound_out
.mono:
    xor bx,bx
    test di,di
    jz .check_fall
    mov ax,di
    jmp sound_out
.check_fall:
    test cx,cx
    jz .engine
    mov ax,cx
    jmp sound_out
.engine:
    mov cx,[impact_pitch]
    test cx,cx
    jnz .click
    mov cx,[impact_pitch+2]
    test cx,cx
    jz .rpm
.click:
    mov ax,cx
    jmp sound_out
.rpm:
    cmp word [mono_note],0
    je .motors
    mov ax,[mono_note]
    jmp sound_out
.motors:
    test ax,ax
    jz .lower
    test dx,dx
    jz sound_out
    test si,si
    jz sound_out
.lower:
    mov ax,dx
    jmp sound_out

; /A and /A FM: real-time output and a logic trace without disk I/O under IRQs.
sound_file db 'PC'
           db 'SOUND.BIN',0
sound_pos dw 0
sound_trace equ 4000h
sb_report db 'SBDMA.BIN',0
sound_test:
    cmp word [85h],'SB'
    jne .check_fm
    call sb_probe
    jc file_error
    mov word [sound_file],'SB'
    jmp .begin
.check_fm:
    cmp word [85h],'FM'
    jne .begin
    mov byte [adlib],1
    mov word [sound_file],'FM'
.begin:
    call init_state
    call sound_setup
    call install
    mov byte [ticks],0
    mov word [ready],97
.tick:
    cmp byte [ticks],0
    jne .run
    hlt
    jmp .tick
.run:
    dec byte [ticks]
    cmp word [ready],0
    je .moving
    call start_sound
    dec word [ready]
    jmp .store
.moving:
    mov ax,[sound_pos]
    sub ax,97
    jnz .ramp
    call silence
    xor ax,ax
.ramp:
    cmp ax,200
    jae .ride
    xor dx,dx
    cmp ax,100
    jb .sample
    sub ax,100
    inc dx
.sample:
    ; Four plateaus of 25 PAL ticks per motor.
    mov bx,[sound_pos]
    and bl,1
    mov [parity],bl
    mov bl,25
    div bl
    and al,3
    shl al,6
    add al,48
    mov word [engines],0
    mov bx,dx
    mov [engines+bx],al
    jmp .emit
.ride:
    cmp ax,400
    jae .surface
    mov al,127
    call step
    jmp .emit
.surface:
    cmp ax,440
    jae .mute
    store32 engines,0
    mov word [flames],0
    mov word [fs:40h],0a00h
    mov word [fs:42h],0707h
    mov byte [fs:0f207h],35h
    mov byte [fs:0f211h],0
    cmp ax,410
    jb .emit
    mov byte [fs:0f207h],0
    mov byte [fs:0f211h],0bdh
    cmp ax,420
    jb .emit
    mov byte [fs:0f207h],5dh
    mov byte [fs:42h],8
    cmp ax,430
    jb .emit
    mov byte [fs:42h],7
    jmp .emit
.mute:
    mov byte [mute],1
.emit:
    call audio
.store:
    imul di,word [sound_pos],sound_bytes
    add di,sound_trace
    push es
    push fs
    pop es
    mov si,sound_state
    mov cx,sound_bytes
    rep movsb
    pop es
    inc word [sound_pos]
    cmp word [sound_pos],562
    jb .tick
    call silence
    call uninstall
    cmp byte [sb_on],0
    je .trace
    mov dx,sb_report
    call create
    mov dx,sb_stats
    mov cx,10
    call write
    mov ah,3eh
    int 21h
.trace:
    mov dx,sound_file
    call create
    push ds
    push fs
    pop ds
    mov dx,sound_trace
    mov cx,562*sound_bytes
    call write
    pop ds
    mov ah,3eh
    int 21h
    jmp quit
