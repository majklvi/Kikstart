; EGA mode 0Dh. Each page uses 8000 bytes per plane. A full 64 KiB EGA
; holds both pages. SS:DB00..E13F is scratch outside the emulated C64 state.
ega_page dw 0
ega_pos dw 0
ega_lut dw 0
ega_buffer equ 0db00h
ega_batch equ 400
; Entry at BX = two VGA indices. Fold to two IRGB nibbles.
ega_palette:
    mov byte [prepared],0
    pusha
    push es
    mov ax,cs
    add ax,7000h
    mov [ega_lut],ax
    mov es,ax
    xor di,di
    xor bx,bx
.outer:
    mov ah,[ega_colors+bx]
    mov si,ega_colors
    mov cx,256
.inner:
    lodsb
    shl al,4
    or al,ah
    stosb
    loop .inner
    inc bl
    jnz .outer
    pop es
    popa
    ret

; Pair bits are spread across two 16-bit registers. One byte per plane.
ega_present:
    mov byte [cs:painted+2],0
    mov word [cs:painted],0
    pusha
    push ds
    push es
    mov si,es
    mov ds,si
    mov es,[cs:ega_lut]
    xor si,si
    call next_pair
    mov [cs:ega_pos],ax
.batch:
    mov bp,ega_buffer+ega_batch
    call ega_groups
    push si
    push ds
    push es
    push ss
    pop ds
    mov ax,0a000h
    mov es,ax
    mov si,ega_buffer
    mov dx,3c4h
    mov ax,0102h
.plane:
    out dx,ax
    mov di,[cs:ega_pos]
    mov cx,ega_batch/2
    rep movsw
    shl ah,1
    cmp ah,16
    jb .plane
    mov [cs:ega_pos],di
    pop es
    pop ds
    pop si
    cmp si,64000
    jb .batch
; Both paths restore the write mask and flip only a complete page.
ega_flip:
    mov ax,0f02h
    out dx,ax
    push cs
    pop ds
    cmp byte [video_race],0
    je .flip
    cmp byte [sync_video],0
    je .flip
    call video_edge
.flip:
    call next_pair
ega_commit:
    mov [ega_page],ax
    inc word [video_log]
    mov dx,3d4h
    mov ax,[ega_page]
    mov al,0ch
    out dx,ax
    pop es
    pop ds
    popa
    ret
next_pair:
    mov ax,[cs:ega_page]
    neg ax
    sbb ax,ax
    not ax
    and ax,2000h
    ret
bits01:
%assign pair 0
%rep 256
    dw ((pair>>4)&1)*2+(pair&1)+256*(((pair>>5)&1)*2+((pair>>1)&1))
%assign pair pair+1
%endrep
bits23:
%assign pair 0
%rep 256
    dw ((pair>>6)&1)*2+((pair>>2)&1)+256*(((pair>>7)&1)*2+((pair>>3)&1))
%assign pair pair+1
%endrep
; /C reads the real page back through the EGA graphics controller.
ghost_ega db 'GHOST.EGA',0
hud_ega db 'HUD0.EGA',0
ega_dump db 'A.EGA',0
ega_capture:
    pusha
    mov [ega_dump],al
    mov dx,ega_dump
    jmp ega_save
ega_save_named:
    pusha
ega_save:
    call create
    push ds
    mov ax,0a000h
    mov ds,ax
    xor si,si
.plane:
    mov dx,3ceh
    mov ax,si
    mov ah,al
    mov al,4
    out dx,ax
    mov cx,8000
    mov dx,[cs:ega_page]
    call write
    inc si
    cmp si,4
    jb .plane
    pop ds
    mov ah,3eh
    int 21h
    popa
    ret

ega_groups:
    mov di,ega_buffer
.next:
    ; Most sky, panels and snow use a repeating pair of colours.
    mov bx,[si]
    cmp bx,[si+2]
    jne .mixed
    cmp bx,[si+4]
    jne .mixed
    cmp bx,[si+6]
    jne .mixed
    mov bl,[es:bx]
    xor bh,bh
    shl bx,1
    imul ax,[cs:bits01+bx],85
    imul dx,[cs:bits23+bx],85
    jmp .store
.mixed:
%assign i 0
%rep 4
%if i > 0
    mov bx,[si+i*2]
%endif
    mov bl,[es:bx]
    xor bh,bh
    shl bx,1
%if i = 0
    mov ax,[cs:bits01+bx]
    mov dx,[cs:bits23+bx]
%else
    shl ax,2
    shl dx,2
    or ax,[cs:bits01+bx]
    or dx,[cs:bits23+bx]
%endif
%assign i i+1
%endrep
.store:
    add si,8
    mov [ss:di],al
    mov [ss:di+ega_batch],ah
    mov [ss:di+2*ega_batch],dl
    mov [ss:di+3*ega_batch],dh
    inc di
    cmp di,bp
    jb .next
    ret
%include "planar.inc"
