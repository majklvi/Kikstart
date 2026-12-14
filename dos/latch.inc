; IBM EGA with 256K: 16K per plane for the two display pages, 48K
; per plane for a dictionary of 16x4 source tiles in all eight phases.
; During setup ES is the unused display buffer. The last terrain bank
; takes over the column indices once compressed assets are no longer read.
atlas db 0
atlas_size dw 0
atlas_map equ 20*STRIDE
atlas_tmp equ 0f800h
atlas_build:
    pusha
    push es
    push ds
    mov byte [fast],0
    mov byte [atlas],0
    ; Probe for aliasing on 64/128K cards. Restore the original plane.
    push es
    mov ax,0a000h
    mov es,ax
    mov dx,3ceh
    mov ax,4
    out dx,ax
    mov dx,3c4h
    mov ax,0102h
    out dx,ax
    mov al,[es:0]
    mov ah,[es:8000h]
    mov byte [es:0],1
    mov byte [es:8000h],2
    cmp byte [es:8000h],2
    jne .restore
    cmp byte [es:0],1
.restore:
    mov [es:8000h],ah
    mov [es:0],al
    mov ax,0f02h
    out dx,ax
    pop es
    jne .out
    mov di,0c000h
    xor ax,ax
    mov cx,2048
    rep stosw
    mov [atlas_size],ax
    mov ax,cs
    add ax,3000h
    mov ds,ax
    xor si,si
    mov bp,17
.band:
    mov cx,296
.column:
    mov di,atlas_tmp
    xor bx,bx
    push si
    mov dx,4
.plane:
%rep 4
    lodsw
    stosw
    rol bx,3
    xor bx,ax
    add si,STRIDE-2
%endrep
    sub si,4*STRIDE-STRIDE/4
    dec dx
    jnz .plane
    pop si
    mov ax,bx
    shr ax,11
    xor bx,ax
    shl bx,1
    push ds
    push si
    push cx
    push es
    pop ds
.lookup:
    and bx,4094
    mov di,[bx+0c000h]
    test di,di
    jz .insert
    sub di,4000h
    mov si,atlas_tmp
    mov cx,16
    repe cmpsw
    je .found
    add bx,2
    jmp .lookup
.insert:
    mov di,[cs:atlas_size]
    cmp di,0c000h
    jae .full
    lea ax,[di+4000h]
    mov [bx+0c000h],ax
    mov si,atlas_tmp
    mov cx,16
    rep movsw
    mov [cs:atlas_size],di
.found:
    mov ax,[bx+0c000h]
    mov di,[cs:atlas_ptr]
    stosw
    mov [cs:atlas_ptr],di
    pop cx
    pop si
    pop ds
    add si,2
    dec cx
    jnz .column
    add si,4*STRIDE-STRIDE/4
    cmp si,BLOCK
    jb .same
    mov ax,ds
    add ax,1000h
    mov ds,ax
    xor si,si
.same:
    dec bp
    jnz .band
    push es
    pop ds
    mov ax,cs
    add ax,5000h
    mov es,ax
    mov si,0d000h
    mov di,atlas_map
    mov cx,17*296
    rep movsw
    push ds
    push es
    pop ds
    mov si,atlas_map
    mov cx,17*296
    ; One byte per map entry counts equal consecutive source tiles.
    ; Wrapping after 255 only disables the shortcut for a few groups.
    xor dx,dx
    xor bx,bx
.scan:
    lodsw
    cmp ax,bx
    je .more
    xor dx,dx
.more:
    mov bx,ax
    inc dx
    mov [es:di],dl
    inc di
    loop .scan
    pop ds
    mov ax,0a000h
    mov es,ax
    mov dx,3c4h
    mov ax,0102h
    xor bp,bp
.upload:
    out dx,ax
    push ax
    mov si,bp
    mov di,4000h
.tile:
    mov cx,4
.row:
    lodsw
%rep 8
    xchg ah,al
    stosb
    xchg ah,al
    shl ax,1
%endrep
    loop .row
    add si,24
    cmp si,[cs:atlas_size]
    jb .tile
    pop ax
    add bp,8
    shl ah,1
    cmp ah,16
    jb .upload
    mov ax,0f02h
    out dx,ax
    mov byte [cs:atlas],1
    jmp .out
.full:
    pop cx
    pop si
    pop ds
.out:
    mov word [cs:atlas_ptr],0d000h
    pop ds
    pop es
    popa
    ret
atlas_ptr dw 0d000h

; Write mode 1 transfers all four planes from the read latches.
atlas_rows:
    pusha
    mov bx,[hud_prev]
    shl bx,1
    add bx,bp
    mov dx,bx
    shl bx,1
    mov ax,[last_scroll+bx]
    mov [last_scroll+bx],si
    cmp si,ax
    jne .full
    mov bx,[hud_prev]
    cmp byte [painted+bx],0
    je .full
    mov bx,dx
    mov al,[left_col+bx]
    mov ah,[right_col+bx]
    jmp .store
.full:
    mov ax,2700h
.store:
    mov bx,dx
    mov byte [left_col+bx],39
    mov byte [right_col+bx],0
    mov [col_range],ax
    cmp al,ah
    jb .paint
    popa
    ret
.paint:
    push es
    push ds
    imul di,bp,104*40
    add di,28*40
    add di,[draw_page]
    sub si,7
    and si,2047
    mov bp,si
    and bp,7
    shr si,3
    shl si,1
    add si,atlas_map
    mov ax,cs
    add ax,5000h
    mov ds,ax
    mov ax,0a000h
    mov es,ax
    mov dx,3ceh
    mov ax,0105h
    out dx,ax
    push di
    movzx bx,byte [cs:col_range]
    add di,bx
    shl bx,1
    add si,bx
    movzx ax,byte [cs:col_range+1]
    sub al,[cs:col_range]
    mov [cs:span],ax
    mov cx,17
    cmp ax,39
    jne .partial
.band:
    mov bx,si
    ; Check the run length at the last column of each six-tile group.
    ; In write mode 1 both halves of a word store use the same latches.
    shr si,1
    add si,atlas_map/2+17*296*2+6-1
%macro draw_column 0
    mov si,[bx+col*2]
    mov al,[es:bp+si]
    stosb
    mov al,[es:bp+si+8]
    mov [es:di+39],al
    mov al,[es:bp+si+16]
    mov [es:di+79],al
    mov al,[es:bp+si+24]
    mov [es:di+119],al
%assign col col+1
%endmacro
    mov dx,si
%assign off 0
%rep 39/6
%push group
    mov si,dx
    cmp byte [si+off],6
    jb short %$detail
    mov si,[bx+off*2]
%assign row 0
%rep 4
    mov al,[es:bp+si+row*8]
    mov [es:di+row*40],ax
    mov [es:di+row*40+2],ax
    mov [es:di+row*40+4],ax
%assign row row+1
%endrep
    add di,6
    jmp %$advance
%$detail:
%assign col off
%rep 6
    draw_column
%endrep
%$advance:
%pop
%assign off off+6
%endrep
%assign col 36
%rep 3
    draw_column
%endrep
    add di,121
    lea si,[bx+592]
    dec cx
    jnz .band
    jmp .edges
.partial:
    mov dx,[cs:span]
    push si
    push di
.patch:
    lodsw
    xchg ax,bx
    add bx,bp
    mov al,[es:bx]
    stosb
    mov al,[es:bx+8]
    mov [es:di+39],al
    mov al,[es:bx+16]
    mov [es:di+79],al
    mov al,[es:bx+24]
    mov [es:di+119],al
    dec dx
    jnz .patch
    pop di
    pop si
    add di,160
    add si,592
    loop .partial
.edges:
    mov dx,3ceh
    mov ax,5
    out dx,ax
    pop di
    cmp byte [cs:col_range],0
    jne .right
    mov bx,[cs:hud_prev]
    cmp byte [cs:painted+bx],0
    jne .clip
    push di
    add di,39
    call .edge
    pop di
.clip:
    mov ax,0fe08h
    out dx,ax
    call .edge
    sub di,68*40
.right:
    cmp byte [cs:col_range+1],39
    jne .reset
    add di,38
    mov ax,0108h
    out dx,ax
    call .edge
.reset:
    mov ax,0ff08h
    out dx,ax
    pop ds
    pop es
    popa
    ret
.edge:
    mov cx,17
    xor ax,ax
.blank:
%assign r 0
%rep 4
    mov ah,[es:di+r*40]
    mov [es:di+r*40],al
%assign r r+1
%endrep
    add di,160
    loop .blank
    ret

fast db 0
painted times 3 db 0
last_submit dw 0
last_count dw 0
triple db 0
hud_flags db 0,0
last_speed times 6 db 0
last_state times 6 db 0
last_scroll times 6 dw -1
left_col times 6 db 0
right_col times 6 db 0
col_range dw 0
span dw 0
center_key times 3 db 0
center_dirty db 0
hud_prev dw 0
draw_page dw 0

atlas_start:
    mov byte [fast],0
    cmp byte [atlas],0
    je .done
    mov byte [fast],1
    mov byte [triple],0
    call next_pair
    cmp word [atlas_size],0a000h
    ja .pair
    cmp byte [video_race],0
    je .pair
    cmp byte [sync_video],0
    je .pair
    mov byte [triple],1
    cmp word [ega_page],2000h
    jne .pair
    mov ax,0e000h
    mov [draw_page],ax
    mov ax,2
    jmp .index
.pair:
    mov [draw_page],ax
    shr ax,13
.index:
    mov [hud_prev],ax
    mov bx,ax
    mov byte [center_dirty],1
    xor al,al
    cmp byte [painted+bx],0
    je .new
    cmp byte [finished],0
    jne .new
    cmp byte [paused],0
    jne .new
    cmp word [ready],0
    jne .new
    cmp byte [go_ticks],0
    jne .new
    cmp byte [video_notice],0
    jne .new
    mov al,3
    cmp byte [series],0
    jne .compare
    mov al,[gh_visible]
    inc al
.compare:
    cmp al,[center_key+bx]
    jne .new
    mov byte [center_dirty],0
.new:
    mov [center_key+bx],al
    xor di,di
.done:
    ret

; Each back page retains its panels. Redraw dynamic fields on black.
atlas_panel:
    pusha
    mov bx,[hud_prev]
    cmp byte [painted+bx],0
    je .all
    shl bx,1
    add bx,bp
    mov al,[fs:42h+bp]
    cmp al,[last_state+bx]
    jne .all
    mov al,[fs:4ah+bp]
    cmp al,[last_speed+bx]
    je .steady
    mov ah,al
    xor ah,[last_speed+bx]
    mov [last_speed+bx],al
    mov byte [cs:hud_flags+bp],2
    test ah,0f8h
    jz .partial
    mov byte [cs:hud_flags+bp],6
.partial:
    mov di,dx
    shr di,3
    add di,5*40+10
    xor ax,ax
    mov bx,4
.clear_speed:
    push di
    mov cx,8
.speedrow:
    mov [es:di],ax
    mov [es:di+2],ax
    add di,40
    loop .speedrow
    test byte [cs:hud_flags+bp],4
    jz .skip
    add di,2*40-9
    mov cx,6
.bar:
%assign i 0
%rep 7
    mov [es:di+i],ax
%assign i i+2
%endrep
    add di,40
    loop .bar
.skip:
    pop di
    add di,8000
    dec bx
    jnz .clear_speed
    sub di,32000-3
    mov cx,18
.steel:
    mov byte [es:di],2
    add di,40
    loop .steel
    popa
    jmp .progress
.steady:
    mov byte [cs:hud_flags+bp],0
    popa
    jmp .progress
.all:
    mov di,dx
    shr di,3
    mov bx,4
    xor ax,ax
.blank:
    mov cx,560
    rep stosw
    add di,8000-1120
    dec bx
    jnz .blank
    mov bx,[hud_prev]
    shl bx,1
    add bx,bp
    mov byte [cs:hud_flags+bp],1
    mov al,[fs:42h+bp]
    mov [last_state+bx],al
    mov al,[fs:4ah+bp]
    mov [last_speed+bx],al
    popa
    clc
    ret
.progress:
    mov di,dx
    shr di,3
    push di
    add di,24*40+14
    mov bx,4
    xor ax,ax
.erase:
    mov cx,9
    rep stosw
    add di,8000-18
    dec bx
    jnz .erase
    pop di
    mov byte [es:di+24*40+31],1
    mov di,dx
    add di,24*320+116
    movzx ax,byte [fs:40h+bp]
    add al,6
    shr al,1
    movzx cx,al
    call planar_progress
    stc
    ret

; Hardware bit mask and one read keep the background in the four latches.
atlas_group:
    cmp di,96*40
    jb .lane
    cmp di,104*40
    jae .lane
.panel:
    jmp planar_group.ram
.lane:
    push es
    push dx
    push cx
    push di
    add di,[cs:draw_page]
    mov bx,0a000h
    mov es,bx
    mov bx,ax
    test bl,bl
    jz .right
    call .byte
.right:
    test bh,bh
    jz .done
    inc di
    mov bl,bh
    sub cl,8
    neg cl
    call .low
.done:
    mov dx,3ceh
    mov ax,0ff08h
    out dx,ax
    mov dx,3c4h
    mov ax,0f02h
    out dx,ax
    add si,4
    pop di
    pop cx
    pop dx
    pop es
    ret
.mask:
    mov dx,3ceh
    mov ah,bl
    mov al,8
    out dx,ax
    mov al,[es:di]
    mov dx,3c4h
    ret
%macro draw_byte 1
    call .mask
%assign k 0
%rep 4
    mov ax,(100h << k)+2
    out dx,ax
    mov al,[si+k]
    %1 al,cl
    mov [es:di],al
%assign k k+1
%endrep
    ret
%endmacro
.byte:
    draw_byte shr
.low:
    draw_byte shl

atlas_present:
    mov byte [native],0
    pusha
    push ds
    push es
    mov dx,3c4h
    cmp byte [center_dirty],0
    je .flip
    push es
    pop ds
    mov ax,0a000h
    mov es,ax
    mov si,96*40
    mov ax,0102h
.mid:
    out dx,ax
    mov di,[cs:draw_page]
    add di,96*40
    mov cx,160
    rep movsw
    add si,8000-320
    shl ah,1
    cmp ah,16
    jb .mid
.flip:
    cmp byte [cs:triple],0
    je ega_flip
    mov ax,0f02h
    out dx,ax
    ; The CRTC latches the new start at retrace. With three pages we
    ; can already start the next frame without touching either page.
    push cs
    pop ds
    call atlas_time
    sub ax,[last_submit]
    cmp ax,2
    jae .submit
    imul ax,PIT
    add ax,[last_count]
    sub ax,bx
    ; A 60 Hz refresh takes about 19886 PIT clocks. Allow a margin.
    cmp ax,20100
    jae .submit
    call video_edge
.submit:
    call atlas_time
    mov [last_submit],ax
    mov [last_count],bx
    mov ax,[draw_page]
    jmp ega_commit

atlas_huds:
    pusha
    push ds
    push es
    push es
    pop ds
    mov ax,0a000h
    mov es,ax
    xor bp,bp
    mov dx,3c4h
    mov ax,0102h
.plane:
    out dx,ax
    xor bx,bx
    mov di,[cs:draw_page]
    call .hud
    mov di,[cs:draw_page]
    add di,104*40
    inc bx
    call .hud
    add bp,8000
    shl ah,1
    cmp ah,16
    jb .plane
    mov bx,[cs:hud_prev]
    mov byte [cs:painted+bx],1
    mov ax,0f02h
    out dx,ax
    pop es
    pop ds
    popa
    ret
.hud:
    mov si,bp
    test bx,bx
    jz .upper
    add si,104*40
.upper:
    test byte [cs:hud_flags+bx],1
    jz .timer
    mov cx,28*20
    rep movsw
    ret
.timer:
    test byte [cs:hud_flags+bx],2
    jz .clock
    push si
    push di
    add di,5*40+10
    add si,5*40+10
    mov cx,8
.speed:
    movsw
    movsw
    add di,36
    add si,36
    loop .speed
    test byte [cs:hud_flags+bx],4
    jz .no_bars
    add si,2*40-9
    add di,2*40-9
    mov cx,6
.bar:
%rep 6
    movsw
%endrep
    movsb
    add si,27
    add di,27
    loop .bar
.no_bars:
    pop di
    pop si
.clock:
    add si,24*40+14
    add di,24*40+14
    mov cx,9
    rep movsw
    ret

; Compile the opaque pixels into runs of one colour per eight-pixel group.
; Each entry holds an address delta, an EGA colour and a pixel mask.
bike_ptr times 84 dw 0
bike_runs:
    pusha
    push es
    push ds
    mov ax,cs
    add ax,3000h
    mov es,ax
    add ax,3000h
    mov ds,ax
    xor si,si
    mov di,BLOCK
    mov bp,0
.sprite:
    mov [cs:bike_ptr+bp],di
    xor dx,dx
    mov cx,63
.group:
    xor bx,bx
    push cx
    mov cx,8
.colors:
    movzx bx,byte [si]
    inc si
    test bl,bl
    jz .next
    mov bl,[cs:ega_colors+bx]
    mov al,1
    push cx
    dec cl
    shl al,cl
    pop cx
    or [cs:inkbits+bx],al
.next:
    loop .colors
    xor bx,bx
.ink:
    xor al,al
    xchg al,[cs:inkbits+bx]
    test al,al
    jz .more
    cmp di,65200
    ja .full
    mov ah,bl
    xchg al,dl
    stosw
    mov al,dl
    stosb
    xor dl,dl
.more:
    inc bx
    cmp bx,16
    jb .ink
    pop cx
    inc dl
    inc dh
    cmp dh,3
    jb .advance
    xor dh,dh
    add dl,37
    cmp dl,200
    jb .advance
    sub dl,200
    cmp di,65200
    ja .failed
    mov ax,200
    stosw
    xor al,al
    stosb
.advance:
    dec cx
    jnz .group
    mov ax,-1
    stosw
    add bp,2
    cmp bp,84*2
    jb .sprite
    jmp .done
.full:
    pop cx
.failed:
    mov byte [cs:atlas],0
.done:
    pop ds
    pop es
    popa
    ret
inkbits times 16 db 0

; Draw through EGA mode 2. One latch read and colour write cover four planes.
bike_draw:
    push ds
    push es
    mov cx,di
    and cl,7
    shr di,3
    imul ax,40
    add di,ax
    mov bx,[hud_prev]
    shl bx,1
    cmp bp,5
    jb .top
    inc bx
.top:
    cmp di,28*40
    jb .damage
    cmp di,104*40
    jb .ok
    cmp di,132*40
    jae .ok
.damage:
    mov byte [last_state+bx],255
.ok:
    add di,[draw_page]
    mov ax,0a000h
    mov es,ax
    mov ax,cs
    add ax,3000h
    mov ds,ax
    mov dx,3ceh
    mov ax,0205h
    out dx,ax
    mov al,8
    out dx,al
    inc dx
.run:
    lodsw
    cmp ah,255
    je .end
    mov bl,ah
    xor ah,ah
    add di,ax
    lodsb
    mov ah,al
    xor al,al
    shr ax,cl
    test ah,ah
    jz .right
    xchg al,ah
    out dx,al
    mov bh,[es:di]
    mov [es:di],bl
    xchg al,ah
.right:
    test al,al
    jz .run
    out dx,al
    mov bh,[es:di+1]
    mov [es:di+1],bl
    jmp .run
.end:
    mov al,0ffh
    out dx,al
    dec dx
    mov ax,5
    out dx,ax
    pop es
    pop ds
    ret

; Only the centre strip is shared between the two dashboards.
atlas_clear:
    cmp byte [center_dirty],0
    je .return
    mov di,96*40
    xor ax,ax
    mov bx,4
.plane:
    mov cx,160
    rep stosw
    add di,8000-320
    dec bx
    jnz .plane
.return:
    ret

; The 5 timer glyphs span 6 bytes. Each is white or gold on black,
; so one pass through the EGA map mask can update all 16 rows.
atlas_clock:
    pusha
    push es
    mov ax,0a000h
    mov es,ax
    shr di,3
    add di,[draw_page]
    mov dx,3c4h
    mov ax,0f02h
    cmp byte [fs:42h+bp],3
    jne .mask
    mov ah,14
.mask:
    out dx,ax
    mov bx,si
    movzx si,byte [fs:bx]
    movzx bp,byte [fs:bx+1]
    movzx dx,byte [fs:bx+3]
    movzx bx,byte [fs:bx+4]
    shl si,3
    shl bp,3
    shl dx,3
    shl bx,3
    mov cx,bx
    mov bx,dx
%assign gy 0
%rep 8
    mov ah,[font+si+gy]
    xor al,al
    shl al,1
    shl ah,1
    adc al,0
    test byte [cs:font+bp+gy],80h
    jz short $+4
    inc ah
    mov [es:di],ax
    mov [es:di+40],ax
    mov al,[cs:font+bp+gy]
    mov ah,[font+41*8+gy]
    shl al,1
    shl ah,1
    adc al,0
    test byte [font+bx+gy],80h
    jz short $+4
    inc ah
    mov [es:di+2],ax
    mov [es:di+42],ax
    mov al,[font+bx+gy]
    xchg bx,cx
    mov ah,[font+bx+gy]
    xchg bx,cx
    shl al,1
    shl ah,1
    adc al,0
    mov [es:di+4],ax
    mov [es:di+44],ax
    add di,80
%assign gy gy+1
%endrep
    mov dx,3c4h
    mov ax,0f02h
    out dx,ax
    pop es
    popa
    add di,40
    ret

; The ghost uses the opacity byte from the RAM sprite cache. Keep the
; checkerboard anchored to the sprite even when clipped by a lane edge.
atlas_ghost:
    cmp di,-16
    jl .done
    cmp di,310
    jg .done
    pusha
    push ds
    push es
    mov bx,[cs:hud_prev]
    shl bx,1
    add bx,bp
    mov byte [cs:left_col+bx],0
    mov byte [cs:right_col+bx],39
    push es
    pop ds
    mov bx,0a000h
    mov es,bx
    mov dx,3ceh
    push ax
    mov ax,0205h
    out dx,ax
    mov al,8
    out dx,al
    inc dx
    pop ax
    shr si,3
    imul si,5
    add si,32000
    imul bp,104
    add bp,28
    mov cx,di
    and cl,7
    sar di,3
    mov ch,21
.line:
    mov bx,ax
    sub bx,bp
    cmp bx,68
    jae .skip
    push ax
    push di
    push bp
    imul bp,ax,40
    add bp,[cs:draw_page]
    mov bx,030fh
    test ch,1
    jnz .group
    mov bl,11
.group:
    mov ah,[si]
    and ah,55h
    cmp bl,15
    je .shift
    mov ah,[si]
    and ah,0aah
.shift:
    xor al,al
    shr ax,cl
    xchg al,ah
    call .byte
    inc di
    mov al,ah
    call .byte
    add si,5
    dec bh
    jnz .group
    pop bp
    pop di
    pop ax
    jmp .advance
.skip:
    add si,15
.advance:
    inc ax
    dec ch
    jnz .line
    mov al,0ffh
    out dx,al
    dec dx
    mov ax,5
    out dx,ax
    pop es
    pop ds
    popa
.done:
    ret
.byte:
    cmp di,38
    ja .done
    jb .left
    and al,0feh
.left:
    test di,di
    jnz .mask
    and al,1
.mask:
    test al,al
    jz .done
    out dx,al
    mov al,[es:bp+di]
    mov [es:bp+di],bl
    ret

atlas_time:
    pushf
    cli
    xor al,al
    out 43h,al
    in al,40h
    mov bl,al
    in al,40h
    mov bh,al
    mov ax,[elapsed]
    popf
    ret

; Only the two six-character totals change while a series is underway.
atlas_total:
    pusha
    push es
    shr di,3
    add di,[draw_page]
    mov bx,0a000h
    mov es,bx
    movzx bx,cl
    mov ah,[ega_colors+bx]
    mov al,2
    mov dx,3c4h
    out dx,ax
    mov cx,6
.digit:
    lodsb
    cmp al,':'
    je .colon
    sub al,'0'-28
    jmp .paint
.colon:
    mov al,41
.paint:
    movzx bx,al
    shl bx,3
%assign y 0
%rep 8
    mov al,[font+bx+y]
    mov [es:di+40*y],al
%assign y y+1
%endrep
    inc di
    loop .digit
    mov ax,0f02h
    out dx,ax
    pop es
    popa
    ret
