; Two live tracks occupy unused gaps in the translated race RAM.
; The previous best lives above the sprites in GS after course compilation.
GH_FIRST equ 2600h
GH_SECOND equ 8000h
GH_BASE equ 0a600h
GH_TIME equ GH_BASE+262
GH_COUNT equ GH_TIME+2
GH_DATA equ GH_COUNT+2
GH_LIMIT equ 5000
GH_MAX equ GH_DATA-GH_BASE+4*GH_LIMIT+2

gh_active db 0
gh_visible db 1
gh_slot db 'B'
gh_name db 'KGH'
gh_letter db 'A'
gh_hash db '0000.'
gh_suffix db 'A',0
gh_best dw 9999
gh_frames dw 0
gh_tick dw 0
gh_length dw 0,0
gh_hex db '0123456789ABCDEF'
gh_label db 'G GHOST  '
gh_clock db '00:00',0
gh_hidden db 'G GHOST OFF',0
gh_empty db 'G GHOST   SET FIRST TIME',0
gh_memory db 'GHOST IN MEMORY ONLY',0
gh_failed db 0

ghost_open:
    mov byte [gh_active],0
    cmp byte [practice],0
    jne .out
    cmp byte [ed_active],0
    jne .out
    cmp byte [testmode],0
    je .start
    cmp byte [testmode],3
    je .start
    cmp byte [testmode],15
    jne .out
.start:
    mov byte [gh_active],1
    mov word [gh_best],9999
    mov byte [gh_slot],'B'
    mov word [gh_frames],0
    mov byte [gh_failed],0
    mov ax,cs
    add ax,6000h
    set_sprite_bank
    push es
    push_bank
    pop es
    store32 es:GH_BASE,'KGH1'
    movzx bx,byte [track]
    mov al,bl
    add al,'A'
    mov [gh_letter],al
    mov ah,[weather_ids+bx]
    cmp byte [custom],0
    je .id
    or al,80h
    mov ah,[ed_weather+bx]
.id:
    mov [es:GH_BASE+4],ax
    mov di,GH_BASE+6
    mov si,initial+0a70h
    mov cx,256
    rep movsb
    pop es
    push ds
    push_bank
    pop ds
    mov si,GH_BASE+4
    mov cx,258
    call checksum_block
    pop ds
    mov di,gh_hash
    mov cx,4
.hex:
    rol dx,4
    mov bx,dx
    and bx,15
    mov al,[gh_hex+bx]
    mov [di],al
    inc di
    loop .hex
    mov byte [gh_suffix],'A'
    call ghost_read
    mov byte [gh_suffix],'B'
    jmp ghost_read
.out:
    ret

; Check the whole layout in addition to the file name and CRC.
ghost_read:
    mov dx,gh_name
    mov ax,3d00h
    int 21h
    jc .out
    mov bx,ax
    push ds
    push es
    push fs
    pop ds
    push_bank
    pop es
    mov dx,GH_FIRST
    mov cx,GH_MAX+1
    mov ah,3fh
    int 21h
    pushf
    push ax
    mov ah,3eh
    int 21h
    pop ax
    popf
    jc .end
    cmp ax,272
    jb .end
    cmp ax,GH_MAX
    ja .end
    mov bp,ax
    mov si,GH_FIRST
    mov di,GH_BASE
    mov cx,262
    repe cmpsb
    jne .end
    mov bx,[si]
    cmp bx,[cs:gh_best]
    jae .end
    test bx,bx
    jz .end
    mov di,[si+2]
    cmp di,GH_LIMIT
    ja .end
    imul ax,di,4
    add ax,268
    cmp ax,bp
    jne .end
    mov cx,bp
    sub cx,2
    mov si,GH_FIRST
    call checksum_block
    cmp dx,[si]
    jne .end
    mov [cs:gh_best],bx
    mov [cs:gh_frames],di
    mov si,GH_FIRST
    mov di,GH_BASE
    mov cx,bp
    rep movsb
    mov al,[cs:gh_suffix]
    mov [cs:gh_slot],al
.end:
    pop es
    pop ds
.out:
    ret

ghost_reset:
    mov word [gh_tick],0
    store32 gh_length,0
    ret

; Record simulation ticks, including skipped paints. Store absolute progress,
; height and the original signed bike lean. 127 hides a dismounted rider.
ghost_capture:
    cmp byte [gh_active],0
    je .out
    mov bx,[gh_tick]
    cmp bx,GH_LIMIT
    jae .out
    inc word [gh_tick]
    shl bx,2
    add bx,GH_FIRST
    xor bp,bp
.next:
    cmp byte [fs:42h+bp],0
    je .skip
    mov ax,[gh_tick]
    mov si,bp
    shl si,1
    mov [gh_length+si],ax
    mov al,[fs:40h+bp]
    add al,6
    movzx ax,al
    shl ax,3
    movzx dx,byte [fs:54h+bp]
    add ax,dx
    mov [fs:bx],ax
    mov al,[fs:48h+bp]
    mov ah,[fs:4eh+bp]
    cmp byte [fs:42h+bp],7
    jb .hide
    cmp byte [fs:42h+bp],8
    jbe .store
.hide:
    mov ah,127
.store:
    mov [fs:bx+2],ax
.skip:
    add bx,GH_SECOND-GH_FIRST
    inc bp
    cmp bp,2
    jb .next
.out:
    ret

ghost_finish:
    cmp byte [gh_active],0
    je .out
    mov si,7c5eh
    call read_clock
    mov bp,ax
    mov di,GH_FIRST
    mov cx,[gh_length]
    cmp byte [players],2
    jne .choose
    mov si,7e66h
    call read_clock
    cmp ax,bp
    ja .choose
    mov bp,ax
    mov di,GH_SECOND
    mov cx,[gh_length+2]
.choose:
    cmp bp,[gh_best]
    jae .out
    jcxz .out
    mov [gh_best],bp
    mov [gh_frames],cx
    push ds
    push es
    push fs
    pop ds
    push_bank
    pop es
    mov [es:GH_TIME],bp
    mov [es:GH_COUNT],cx
    mov si,di
    mov di,GH_DATA
    shl cx,1
    rep movsw
    pop es
    push_bank
    pop ds
    mov si,GH_BASE
    mov cx,di
    sub cx,si
    call checksum_block
    mov [si],dx
    pop ds
    cmp byte [testmode],15
    je ghost_save
    call uninstall
    call ghost_save
    call install
    mov byte [controls],255
    mov byte [lastkey],0
.out:
    ret

ghost_save:
    mov byte [gh_failed],1
    mov al,[gh_slot]
    xor al,3
    mov [gh_suffix],al
    mov dx,gh_name
    xor cx,cx
    mov ah,3ch
    int 21h
    jc .out
    mov bx,ax
    push ds
    push_bank
    pop ds
    mov dx,GH_BASE
    imul cx,[cs:gh_frames],4
    add cx,268
    mov ah,40h
    int 21h
    pop ds
    jc .close
    cmp ax,cx
    jne .close
    mov ah,3eh
    int 21h
    jc .out
    mov al,[gh_suffix]
    mov [gh_slot],al
    mov byte [gh_failed],0
    ret
.close:
    mov ah,3eh
    int 21h
.out:
    ret

ghost_strip:
    cmp byte [gh_active],0
    je present
    mov di,96*320+64
    mov al,CYAN
    mov si,gh_memory
    cmp byte [gh_failed],0
    jne .text
    mov si,gh_hidden
    cmp byte [gh_visible],0
    je .text
    mov si,gh_empty
    cmp word [gh_frames],0
    je .text
    mov ax,[gh_best]
    mov bl,100
    div bl
    push ax
    call .pair
    mov [gh_clock],ax
    pop ax
    mov al,ah
    call .pair
    mov [gh_clock+3],ax
    mov si,gh_label
    mov al,CYAN
.text:
    call text
    jmp present
.pair:
    aam
    xchg al,ah
    add ax,3030h
    ret

; Reuse the C64 tables for the bike and helmet positions, behind live sprites.
ghost_draw:
    push ds
    push_bank
    pop ds
    cmp byte [cs:gh_active],0
    je .out
    cmp byte [cs:gh_visible],0
    je .out
    mov si,[cs:gh_tick]
    dec si
    cmp si,[cs:gh_frames]
    jae .out
    shl si,2
    add si,GH_DATA
    mov al,[si+3]
    cbw
    cmp al,127
    je .out
    add ax,8
    jns .positive
    xor ax,ax
.positive:
    cmp ax,16
    jbe .bounded
    mov ax,16
.bounded:
    cmp ax,8
    jb .half
    inc ax
.half:
    shr ax,1
    mov bx,ax
    xor bp,bp
.lane:
    mov al,[fs:40h+bp]
    add al,6
    movzx ax,al
    shl ax,3
    movzx di,byte [fs:54h+bp]
    add ax,di
    mov di,[si]
    cmp di,2047
    ja .out
    sub di,ax
    movzx ax,byte [fs:2380h+bx]
    add di,ax
    sub di,24
    mov al,[fs:2390h+bx]
    add al,92h
    sub al,[si+2]
    movzx ax,al
    sub ax,50
    test bp,bp
    jz .paint
    add ax,104
.paint:
    push si
    imul si,bx,1008
    add si,5040
    call ghost_mask
    add si,504
    call ghost_mask
    movzx dx,byte [fs:23a0h+bx]
    sub ax,dx
    imul si,bx,504
    add si,28*504
    call ghost_mask
    pop si
    inc bp
    movzx ax,byte [cs:players]
    cmp bp,ax
    jb .lane
.out:
    pop ds
    ret

ghost_mask:
%ifdef AT286
    cmp byte [cs:native],0
    je .clip
    cmp byte [cs:fast],0
    jne atlas_ghost
    cmp di,7
    jl .clip
    cmp di,287
    jle planar_ghost
.clip:
%endif
    cmp di,-16
    jl .done
    cmp di,310
    jg .done
    pusha
    imul dx,bp,104
    add dx,28
    mov bx,21
.line:
    mov cx,ax
    sub cx,dx
    cmp cx,68
    jae .skip
    push di
    imul bp,ax,320
    mov cx,24
.dot:
    cmp di,7
    jb .next
    cmp di,311
    jae .next
    cmp byte [si],0
    je .next
    test cx,1
    jz .even
    test bx,1
    jz .next
%ifdef AT286
    cmp byte [cs:native],0
    je .indexedWHITE
    push ax
    add di,bp
    mov al,WHITE
    call planar_plot
    sub di,bp
    pop ax
    jmp .next
.indexedWHITE:
%endif
    mov byte [es:bp+di],WHITE
    jmp .next
.even:
    test bx,1
    jnz .next
%ifdef AT286
    cmp byte [cs:native],0
    je .indexedCYAN
    push ax
    add di,bp
    mov al,CYAN
    call planar_plot
    sub di,bp
    pop ax
    jmp .next
.indexedCYAN:
%endif
    mov byte [es:bp+di],CYAN
.next:
    inc si
    inc di
    loop .dot
    pop di
    jmp .advance
.skip:
    add si,24
.advance:
    inc ax
    dec bx
    jnz .line
    popa
.done:
    ret

; /G in a fresh test directory. First follow the VICE input against the CPU,
; then let a faster second human win, reload and repeat a slower race.
gh_file db 'GHOST.VGA',0
gh_bare db 'NOGHOST.VGA',0
gh_log db 'GHOST.BIN',0
gh_recover db 'GHLOAD.BIN',0
gh_pass db 0
ghost_test:
    mov byte [gh_name],'T'
    cmp byte [85h],'R'
    jne .new
    mov byte [gh_name],'R'
    call ghost_open
    mov dx,gh_recover
    call create
    mov [tracehandle],bx
    call .log
    jmp .close
.new:
    mov dx,gh_log
    call create
    mov [tracehandle],bx
.run:
    call ghost_open
    call .log
    call init_state
    call ghost_reset
    mov word [frame],1394
.loop:
    mov bx,[frame]
    call reference
    cmp byte [gh_pass],1
    jne .step
    mov al,0f7h
    cmp bx,1435
    jb .step
    mov al,77h
.step:
    call step
    call ghost_capture
    cmp byte [gh_pass],1
    jne .next
    cmp word [frame],1509
    jne .next
    call render
    mov dx,gh_file
    call dump_screen
    mov byte [gh_visible],0
    call render
    mov dx,gh_bare
    call dump_screen
    mov byte [gh_visible],1
%ifdef AT286
    call planar_prepare
    call render
    mov dx,ghost_ega
    call ega_save_named
    mov byte [prepared],0
%endif
.next:
    inc word [frame]
    cmp word [frame],9400
    jae file_error
    cmp byte [finished],0
    je .loop
    call ghost_finish
    call .log
    mov byte [players],2
    inc byte [gh_pass]
    cmp byte [gh_pass],3
    jb .run
    mov byte [custom],1
    call ghost_open
    call .log
    mov byte [practice],1
    call ghost_open
    call .log
.close:
    mov bx,[tracehandle]
    mov ah,3eh
    int 21h
    jmp quit
.log:
    mov bx,[tracehandle]
    mov dx,gh_best
    mov cx,4
    call write
    mov dx,gh_active
    mov cx,1
    jmp write
