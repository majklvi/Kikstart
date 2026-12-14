; Race-only EGA layout. Each 2368-byte row holds four sets of 296
; overlapping words AB, BC, CD ... in high-byte-first pixel order.
; The 320 wrapped pixels cover every read at the right edge.
prepared db 0
native db 0
planar_prepare:
    pusha
    push es
    push ds
    mov es,[ega_lut]
    mov ax,cs
    add ax,3000h
    mov ds,ax
    mov cx,68
    mov bp,ega_buffer+STRIDE/8
    xor si,si
.row:
    push cx
    call ega_groups
    push si
    push ds
    push es
    push ds
    pop es
    push ss
    pop ds
    mov di,si
    sub di,STRIDE
    mov si,ega_buffer
    mov dx,4
.plane:
    mov cx,STRIDE/8
.pair:
    lodsw
    xchg al,ah
    stosw
    dec si
    loop .pair
    add si,ega_batch-STRIDE/8
    dec dx
    jnz .plane
    pop es
    pop ds
    pop si
    cmp si,BLOCK
    jb .same
    mov ax,ds
    add ax,1000h
    mov ds,ax
    xor si,si
.same:
    pop cx
    loop .row
    pop ds
    pop es
    popa
    mov word [painted],0
    mov byte [painted+2],0
    call atlas_build
    call bike_runs
    mov byte [prepared],1
    jmp planar_cache

planar_clear:
    call atlas_start
    mov byte [native],1
    cmp byte [fast],0
    jne atlas_clear
    xor ax,ax
    mov bx,4
.plane:
    mov cx,28*20
    rep stosw
    add di,68*40
    mov cx,36*20
    rep stosw
    add di,68*40
    dec bx
    jnz .plane
    ret

planar_rows:
    cmp byte [fast],0
    jne atlas_rows
    push ds
    imul di,bp,104*40
    add di,28*40
    sub si,7
    and si,2047
    mov cx,si
    and cl,7
    neg cl
    add cl,8
    shr si,3
    shl si,1
    mov ax,cs
    add ax,3000h
    mov dx,24
    call .bank
    mov dx,24
    call .bank
    mov dx,20
    call .bank
    pop ds
    ret
.bank:
    mov ds,ax
    push si
.row:
    mov bx,4
.plane:
%rep 39
    lodsw
    shr ax,cl
    stosb
%endrep
    and byte [es:di-39],1
    and byte [es:di-1],0feh
    mov byte [es:di],0
    add si,STRIDE/4-78
    add di,8000-39
    dec bx
    jnz .plane
    sub di,32000-40
    dec dx
    jnz .row
    pop si
    mov ax,ds
    add ax,1000h
    ret

planar_present:
    cmp byte [fast],0
    jne atlas_present
    mov word [painted],0
    mov byte [painted+2],0
    mov byte [native],0
    pusha
    push ds
    push es
    push es
    pop ds
    mov ax,0a000h
    mov es,ax
    xor si,si
    mov dx,3c4h
    mov ax,0102h
.plane:
    out dx,ax
    push ax
    call next_pair
    mov di,ax
    pop ax
    mov cx,4000
    rep movsw
    shl ah,1
    cmp ah,16
    jb .plane
    jmp ega_flip

; Each panel is drawn on black. Steel = 1, pale = 7, red = 12, cyan = 11.
planar_panel:
    pusha
    shr di,3
    add di,40
    mov bx,di
    mov cx,25
.edge:
    mov byte [es:di],1
    mov byte [es:di+13],2
    mov byte [es:di+31],1
    mov byte [es:di+38],2
    add di,40
    loop .edge
    mov di,bx
    call .stripe
    add bx,8000
    call .pale
    add bx,8000
    call .pale
    add bx,8000+25*40
    mov di,bx
    call .stripe
    sub bx,8000
    test bp,bp
    jz .red
    sub bx,8000
    mov di,bx
    call .stripe
    sub bx,8000
.red:
    mov di,bx
    call .stripe
    popa
    ret
.pale:
    mov di,bx
    call .stripe
    mov byte [es:bx],0
    mov byte [es:bx+13],0fdh
    mov byte [es:bx+31],0feh
    mov byte [es:bx+38],0fch
    ret
.stripe:
    mov al,1
    stosb
    mov ax,-1
    mov cx,18
    rep stosw
    stosb
    mov byte [es:di],0feh
    ret

planar_progress:
    jcxz .done
    shr di,3
    mov al,8
.bit:
    or [es:di],al
    or [es:di+8000],al
    or [es:di+24000],al
    ror al,1
    adc di,0
    loop .bit
.done:
    ret

planar_bar:
    pusha
    movzx bx,al
    mov bl,[ega_colors+bx]
    mov cx,di
    and cl,7
    shr di,3
    mov ax,0c000h
    shr ax,cl
    xchg al,ah
.plane:
    shr bl,1
    jnc .next
%assign iy 0
%rep 6
    or [es:di+iy*40],ax
%assign iy iy+1
%endrep
.next:
    add di,8000
    test bl,bl
    jnz .plane
    popa
    test cl,3
    jnz .done
    push di
    add di,2240
    mov al,PALE
    call planar_plot
    pop di
.done:
    ret

planar_tall_glyph:
    pusha
    mov bp,80
    jmp planar_text
planar_glyph:
    pusha
    mov bp,40
planar_text:
    movzx bx,ah
    mov dl,[cs:ega_colors+bx]
    xor ah,ah
    imul si,ax,8
    mov cx,di
    and cl,7
    shr di,3
    mov dh,8
.row:
    mov ah,[cs:font+si]
    inc si
    xor al,al
    shr ax,cl
    xchg al,ah
    test ax,ax
    jz .blank
%macro glyph_plane 1
    test dl,1 << %1
    jz %%next
    or [es:di+8000*%1],ax
    cmp bp,40
    je %%next
    or [es:di+8000*%1+40],ax
%%next:
%endmacro
    glyph_plane 0
    glyph_plane 1
    glyph_plane 2
    glyph_plane 3
.blank:
    add di,bp
    dec dh
    jnz .row
    popa
    add di,8
    ret

planar_plot:
    pusha
    movzx bx,al
    mov bl,[cs:ega_colors+bx]
    mov cx,di
    and cl,7
    shr di,3
    mov al,80h
    shr al,cl
    mov ah,al
    not ah
    mov cx,4
.plane:
    shr bl,1
    jc .set
    and [es:di],ah
    jmp .next
.set:
    or [es:di],al
.next:
    add di,8000
    loop .plane
    popa
    ret

; ES:32000..62219 holds five bytes per group of eight pixels.
; An explicit opacity mask distinguishes transparent from opaque black.
cache_fire equ 32000+84*315
cache_tiles equ cache_fire+9*32*10
planar_cache:
    pusha
    push ds
    mov ax,cs
    add ax,6000h
    mov ds,ax
    xor si,si
    mov di,32000
    mov cx,84*21*3
    call .groups
    push cs
    pop ds
    mov si,fire+192
    mov cx,9*32*2
    call .groups
    mov si,tiles+960
    mov cx,22*8
    call .groups
    pop ds
    popa
    ret
.groups:
    mov dx,8
.pixel:
    movzx bx,byte [si]
    inc si
    cmp bl,1
    cmc
    rcl byte [es:di],1
    mov al,[cs:ega_colors+bx]
%assign ip 1
%rep 4
    shr al,1
    rcl byte [es:di+ip],1
%assign ip ip+1
%endrep
    dec dx
    jnz .pixel
    add di,5
    loop .groups
    ret

; Shift eight opaque/transparent pixels into two adjacent screen bytes.
; DX clips the animated columns at x = 7 and 311.
planar_group:
    lodsb
    test al,al
    jz .empty
    mov ah,al
    xor al,al
    shr ax,cl
    xchg ah,al
    and ax,dx
    cmp byte [cs:fast],0
    jne atlas_group
.ram:
    mov bx,ax
    not bx
%assign ip 0
%rep 4
    lodsb
    mov ah,al
    xor al,al
    shr ax,cl
    xchg ah,al
    and ax,dx
    and [es:di+ip*8000],bx
    or [es:di+ip*8000],ax
%assign ip ip+1
%endrep
    ret
.empty:
    add si,4
    ret

bike_index dw 0
planar_sprite:
    cmp byte [fast],0
    je .draw
    push bx
    push ax
    mov bx,[hud_prev]
    shl bx,1
    cmp bp,5
    jb .mark
    inc bx
.mark:
    mov ax,di
    shr ax,3
    cmp al,[left_col+bx]
    jae .end
    mov [left_col+bx],al
.end:
    add al,4
    cmp al,39
    jbe .bound
    mov al,39
.bound:
    cmp al,[right_col+bx]
    jbe .marked
    mov [right_col+bx],al
.marked:
    pop ax
    pop bx
    cmp ax,179
    ja .draw
    cmp ax,76
    jb .direct
    cmp ax,104
    jae .direct
    cmp byte [center_dirty],0
    jne .center
    mov byte [center_dirty],1
    pusha
    call atlas_clear
    popa
.center:
    mov bx,[hud_prev]
    mov byte [center_key+bx],0
    shl bx,1
    mov byte [last_state+bx+1],255
    mov byte [left_col+bx],0
    mov byte [right_col+bx],39
    jmp .draw
.direct:
    mov si,[bike_index]
    shl si,1
    mov si,[bike_ptr+si]
    jmp bike_draw
.draw:
    push ds
    push es
    pop ds
    mov cx,di
    and cl,7
    shr di,3
    mov dx,-1
    mov bx,21
.line:
    cmp ax,200
    jae .skip
    push bx
    push ax
    push di
    imul ax,40
    add di,ax
    call planar_group
    inc di
    call planar_group
    inc di
    call planar_group
    pop di
    pop ax
    pop bx
    jmp .next
.skip:
    add si,15
.next:
    inc ax
    dec bx
    jnz .line
    pop ds
    ret

planar_tile:
    pusha
    push bx
    mov bx,[hud_prev]
    shl bx,1
    add bx,bp
    pop ax
    push ax
    shr ax,3
    cmp al,[left_col+bx]
    jae .end
    mov [left_col+bx],al
.end:
    add al,2
    cmp al,39
    jbe .clip
    mov al,39
.clip:
    cmp al,[right_col+bx]
    jbe .range
    mov [right_col+bx],al
.range:
    pop bx
    push ds
    mov ax,5
    cmp word [pitch],0
    je .small
    sub si,fire+192
    mov bp,cache_fire
    jmp .offset
.small:
    sub si,tiles+960
    mov bp,cache_tiles
    xor ax,ax
.offset:
    shr si,3
    imul si,5
    add si,bp
    mov bp,cx
    mov cx,di
    and cl,7
    shr di,3
    mov dx,-1
    cmp bx,7
    jge .right
    mov dl,1
.right:
    cmp bx,304
    jl .draw
    mov dx,00feh
.draw:
    push es
    pop ds
.line:
    push ax
    call planar_group
    pop ax
    add si,ax
    add di,40
    dec bp
    jnz .line
    pop ds
    popa
    ret

; Fully visible ghosts use the cached bike masks. Even rows are cyan,
; odd rows white. At the edges the clipped pixel loop handles signed x.
planar_ghost:
    pusha
    shr si,3
    imul si,5
    add si,32000
    imul dx,bp,104
    add dx,28
    mov cx,di
    and cl,7
    shr di,3
    mov bp,21
.line:
    mov bx,ax
    sub bx,dx
    cmp bx,68
    jae .skip
    push ax
    push di
    imul ax,40
    add di,ax
    mov ch,55h
    test bp,1
    jnz .odd
    mov ch,0aah
.odd:
    mov bx,3
.group:
    mov ah,[es:si]
    and ah,ch
    jz .next
    xor al,al
    shr ax,cl
    xchg al,ah
    or [es:di],ax
    or [es:di+8000],ax
    or [es:di+24000],ax
    test bp,1
    jz .cyan
    or [es:di+16000],ax
    jmp .next
.cyan:
    not ax
    and [es:di+16000],ax
.next:
    add si,5
    inc di
    dec bx
    jnz .group
    pop di
    pop ax
    jmp .advance
.skip:
    add si,15
.advance:
    inc ax
    dec bp
    jnz .line
    popa
    ret

%include "latch.inc"
