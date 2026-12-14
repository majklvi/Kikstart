; The BIOS still owns the keyboard here. Only probe a DSP on explicit request.
audio_menu db 13,10,'  KIKSTART II   /   SOUND SETUP',13,10,13,10
    db '  1   PC speaker  (Enter)',13,10
    db '  2   AdLib FM',13,10
    db '  3   Sound Blaster  (FM + digital effects)',13,10
    db '  4   No sound',13,10,13,10
    db '  Select 1-4 or Esc to quit > $'
sb_error db 13,10,'  Check Sound Blaster and BLASTER (A220/240 I5/7 D1).',13,10,'$'
quiet db 0
sb_on db 0
sb_base dw 220h
sb_irq db 7
sb_vector dd 0
sb_mask db 0
sb_saved db 0
sb_hook db 0
sb_addr dw 0
sb_page db 0
sb_busy db 0
sb_last dw 0
sb_stats times 5 dw 0

choose_sound:
    mov dx,audio_menu
    mov ah,9
    int 21h
.key:
    call bios_key
    cmp al,27
    je quit
    cmp al,13
    je .done
    cmp al,'1'
    je .done
    cmp al,'2'
    je .fm
    cmp al,'4'
    jne .sb
    mov byte [quiet],1
    ret
.sb:
    cmp al,'3'
    jne .key
    call sb_probe
    jnc .done
    mov dx,sb_error
    mov ah,9
    int 21h
    jmp choose_sound
.fm:
    mov byte [adlib],1
.done:
    ret

; Read the DOS environment. Unsupported settings never program the DMA controller.
sb_env db 'BLASTER='
sb_probe:
    pusha
    push es
    mov ax,[2ch]
    test ax,ax
    jz .try
    mov es,ax
    xor di,di
.find:
    cmp byte [es:di],0
    je .try
    mov si,sb_env
    mov cx,8
    repe cmpsb
    je .params
    ; Search from the beginning of this string even if it is short.
    add di,cx
    sub di,8
    xor al,al
    mov cx,-1
    repne scasb
    jmp .find
.params:
    xor bx,bx
.token:
    mov al,[es:di]
    or al,al
    jz .check
    inc di
    cmp al,' '
    jbe .token
    and al,0dfh
    cmp al,'A'
    jne .irq
    cmp byte [es:di],'2'
    jne .bad
    cmp byte [es:di+2],'0'
    jne .bad
    mov al,[es:di+1]
    sub al,'2'
    test al,0fdh
    jnz .bad
    shl al,4
    add al,20h
    mov [sb_base],al
    add di,3
    or bl,1
    jmp .end
.irq:
    cmp al,'I'
    jne .dma
    mov al,[es:di]
    sub al,'5'
    test al,0fdh
    jnz .bad
    add al,5
    mov [sb_irq],al
    inc di
    or bl,2
    jmp .end
.dma:
    cmp al,'D'
    jne .skip
    cmp byte [es:di],'1'
    jne .bad
    inc di
    or bl,4
.end:
    cmp byte [es:di],' '
    ja .bad
.skip:
    cmp byte [es:di],' '
    jbe .token
    inc di
    jmp .skip
.check:
    cmp bl,7
    jne .bad
.try:
    call sb_reset
    jc .bad
    mov byte [adlib],1
    mov byte [sb_on],1
    clc
    jmp .return
.bad:
    stc
.return:
    pop es
    popa
    ret

; Creative DSP reset handshake. All polling loops are bounded.
sb_reset:
    mov dx,[sb_base]
    add dx,6
    mov al,1
    out dx,al
    mov cx,16
.delay:
    in al,dx
    loop .delay
    xor al,al
    out dx,al
    add dx,8
    mov cx,4096
.wait:
    in al,dx
    test al,80h
    jnz .read
    loop .wait
    stc
    ret
.read:
    sub dx,4
    in al,dx
    cmp al,0aah
    jne .fail
    clc
    ret
.fail:
    stc
    ret

sb_cmd:
    push ax
    mov dx,[sb_base]
    add dx,12
    mov cx,4096
.wait:
    in al,dx
    test al,80h
    jz .send
    loop .wait
    pop ax
    stc
    ret
.send:
    pop ax
    out dx,al
    clc
    ret

sb_isr:
    push ax
    push dx
    mov dx,[cs:sb_base]
    add dx,14
    in al,dx
    mov byte [cs:sb_busy],0
    inc word [cs:sb_stats+8]
    mov al,20h
    out 20h,al
    pop dx
    pop ax
    iret

sb_install:
    cmp byte [sb_on],0
    je .done
    pusha
    push es
    mov al,[sb_irq]
    add al,8
    mov ah,35h
    int 21h
    mov [sb_vector],bx
    mov [sb_vector+2],es
    mov al,[sb_irq]
    add al,8
    mov ah,25h
    mov dx,sb_isr
    int 21h
    mov cl,[sb_irq]
    mov ah,1
    shl ah,cl
    mov [sb_mask],ah
    cli
    in al,21h
    mov [sb_saved],al
    not ah
    and al,ah
    out 21h,al
    mov byte [sb_hook],1
    sti
    pop es
    popa
.done:
    ret

sb_remove:
    cmp byte [sb_hook],0
    je .done
    pusha
    call sb_stop
    call sb_reset
    mov al,5
    out 0ah,al
    cli
    ; Replace only our IRQ bit, preserving changes on all other lines.
    in al,21h
    xor al,[sb_saved]
    and al,[sb_mask]
    mov ah,al
    in al,21h
    xor al,ah
    out 21h,al
    sti
    mov al,[sb_irq]
    add al,8
    mov ah,25h
    push ds
    lds dx,[sb_vector]
    int 21h
    pop ds
    mov byte [sb_hook],0
    popa
.done:
    ret

; Four unsigned 8-bit one-shots at 8000 Hz in free translated RAM.
; Pick one of two adjacent 4K slots so no transfer crosses a 64K page.
sb_samples:
    cmp byte [sb_on],0
    je .done
    pusha
    push es
    push fs
    pop es
    mov ax,es
    add ax,10h
    mov di,100h
    mov dx,ax
    and dx,0fffh
    cmp dx,0f00h
    jbe .page
    add ax,100h
    add di,1000h
.page:
    mov dx,ax
    shr dx,12
    mov [sb_page],dl
    shl ax,4
    mov [sb_addr],ax
    mov word [sb_last],0
    mov bx,0ace1h
    xor bp,bp
.next:
    mov si,[sb_pitch+bp]
    xor dx,dx
    mov cx,1024
.sample:
    shr bx,1
    jnc .noise
    xor bx,0b400h
.noise:
    mov al,bl
    cmp bp,4
    jae .rough
    ; Pitched knock or rubber thump, with a noisy attack.
    add dx,si
    dec si
    sar al,2
    mov ah,dh
    xor ah,80h
    sar ah,1
    add al,ah
    jmp .fade
.rough:
    cmp bp,6
    jne .fade
    ; Flame crackle with a slower amplitude pulse.
    test cl,80h
    jnz .fade
    sar al,2
.fade:
    ; Scale by the remaining length, keeping bits 10..17 of DX:AX.
    push dx
    cbw
    imul cx
    shr ax,10
    shl dx,6
    or al,dl
    pop dx
    add al,128
    stosb
    loop .sample
    add bp,2
    cmp bp,8
    jb .next
    pop es
    popa
.done:
    ret
sb_pitch dw 4800,1450,0,0

sb_stop:
    cmp byte [sb_busy],0
    je .done
    pusha
    mov al,0d0h
    call sb_cmd
    mov al,5
    out 0ah,al
    mov byte [sb_busy],0
    popa
.done:
    ret

; New contacts trigger once. Fire and crashes take priority over surfaces.
sb_events:
    pusha
    mov ax,[falls]
    or al,ah
    mov dx,[flames]
    or dl,dh
    mov ah,dl
    mov dx,[sb_last]
    mov [sb_last],ax
    mov si,6
    test ah,ah
    jz .fall
    test dh,dh
    jz .play
.fall:
    mov si,4
    test al,al
    jz .contact
    test dl,dl
    jz .play
.contact:
    mov bx,1
.rider:
    cmp byte [impact+bx],2
    je .hit
    dec bx
    jns .rider
    jmp .out
.hit:
    movzx si,byte [previous_surface+bx]
    dec si
    shl si,1
.play:
    call sb_stop
    mov al,0d1h
    call sb_cmd
    jc .out
    mov al,40h
    call sb_cmd
    jc .out
    mov al,131              ; 1 MHz / (256 - 131) = 8 kHz
    call sb_cmd
    jc .out
    mov bx,si
    shl bx,9
    add bx,[sb_addr]
    pushf
    cli
    mov al,5
    out 0ah,al
    xor al,al
    out 0ch,al
    mov al,49h              ; 8237 channel 1, single transfer, RAM to device
    out 0bh,al
    mov al,bl
    out 2,al
    mov al,bh
    out 2,al
    mov al,[sb_page]
    out 83h,al
    mov al,0ffh
    out 3,al
    mov al,3
    out 3,al
    mov al,1
    out 0ah,al
    popf
    mov byte [sb_busy],1
    mov al,14h
    call sb_cmd
    jc .abort
    mov al,0ffh
    call sb_cmd
    jc .abort
    mov al,3
    call sb_cmd
    jc .abort
    inc word [sb_stats+si]
.out:
    popa
    ret
.abort:
    call sb_stop
    jmp .out
