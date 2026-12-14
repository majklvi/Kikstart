; Construction Set. Each draft is a 256-byte track, kept apart from the catalog.
ed_patterns equ ed_table+24*18
ed_flags equ ed_patterns+64*16
ed_heights equ ed_flags+201
weather_ids db WEATHER_IDS
original db 0
detail equ 0d900h
seed_fields db 7,38,39,40,61,62,107,226,229,230,231
ed_themes db 'DAY   ',0,'SNOW  ',0,'NIGHT ',0
ed_undo times 256 db 0
ed_backup db 0
ed_available db 0
ed_active db 0
ed_cache db 255
ed_index db 0
ed_base dw 0
ed_cursor db 16
ed_tool db 0
ed_variant db 0
ed_error db 0
ed_game db '   CUSTOM COURSE',0
ed_title db 'CONSTRUCTION SET    '
ed_letter db 'A',0
ed_position db 'POS',0
ed_caption db ' A  ',0
ed_size db '1 OF 4',0
ed_keys db 'A-X TOOL   1-5 SIZE    ENTER PLACE',0
ed_keys2 db 'INS ADD   DEL REMOVE   F4 UNDO',0
ed_keys3 db 'F2 NEW     F3 ORIGINAL     F6 SKY',0
ed_keys4 db 'F5 TEST   ESC MENU TO SAVE WITH F7',0
ed_limit db 'CANNOT PLACE OR CHANGE HERE',0
ed_help db 'LEFT RIGHT   PGUP PGDN   HOME END',0

editor:
    mov al,[track]
    mov [ed_index],al
    mov byte [ed_available],0
    add al,'A'
    mov [ed_letter],al
    movzx ax,byte [track]
    shl ax,8
    add ax,ed_tracks
    mov [ed_base],ax
    mov byte [ed_cursor],16
    mov al,[series]
    mov [ed_series],al
    mov byte [series],0
    mov byte [ed_active],1
    mov si,asset_bikes
    call open_asset
    mov ax,cs
    add ax,6000h
    mov cx,42*504*2
    call load_segment
editor_resume:
    mov byte [ed_cache],255
ed_changed:
    mov byte [ed_error],0
    call ed_compile
ed_draw:
    call ed_preview
    call ed_input
    mov byte [ed_error],0
    cmp al,27
    je ed_leave
    cmp al,13
    je ed_place
    cmp al,32
    je ed_place
    cmp ah,3ch
    je ed_new
    cmp ah,3dh
    je ed_original
    cmp ah,3eh
    je ed_restore
    cmp ah,3fh
    je ed_play
    cmp ah,40h
    je ed_sky
    cmp ah,52h
    je ed_insert
    cmp ah,53h
    je ed_delete
    cmp ah,4bh
    je .left
    cmp ah,4dh
    je .right
    cmp ah,49h
    je .prev
    cmp ah,51h
    je .next
    cmp ah,47h
    je .home
    cmp ah,4fh
    je .end
    cmp al,'1'
    jb ed_draw
    cmp al,'5'
    jbe .size
    and al,0dfh
    sub al,'A'
    cmp al,24
    jae ed_draw
    mov [ed_tool],al
    mov byte [ed_variant],0
    jmp ed_draw
.size:
    sub al,'1'
    call ed_group
    cmp al,[si+17]
    jae ed_reject
    mov [ed_variant],al
    jmp ed_draw
.left:
    dec byte [ed_cursor]
    jmp ed_draw
.right:
    inc byte [ed_cursor]
    jmp ed_draw
.prev:
    sub byte [ed_cursor],16
    jmp ed_draw
.next:
    add byte [ed_cursor],16
    jmp ed_draw
.home:
    mov byte [ed_cursor],4
    jmp ed_draw
.end:
    mov byte [ed_cursor],255
    jmp ed_draw

ed_series db 0
ed_leave:
    mov byte [ed_active],0
    mov al,[ed_series]
    mov [series],al
    mov al,[ed_index]
    mov [track],al
    jmp seek_menu
ed_play:
    cmp byte [testmode],9
    je ed_test_drive
    jmp loaded

ed_group:
    movzx si,byte [ed_tool]
    imul si,18
    add si,ed_table
    ret
ed_snapshot:
    push ax
    push bx
    push cx
    push si
    push di
    movzx bx,byte [ed_index]
    mov al,[ed_weather+bx]
    mov [ed_backup],al
    call set_reset_record
    mov byte [ed_available],1
    mov si,[ed_base]
    mov di,ed_undo
    mov cx,256
    call copy_local
    pop di
    pop si
    pop cx
    pop bx
    pop ax
    ret
ed_restore:
    cmp byte [ed_available],0
    je ed_draw
    movzx bx,byte [ed_index]
    mov al,[ed_backup]
    mov [ed_weather+bx],al
    call set_restore_record
    mov si,ed_undo
    mov di,[ed_base]
    mov cx,256
    call copy_local
    mov byte [ed_available],0
    jmp ed_changed
ed_new:
    call ed_snapshot
    mov di,[ed_base]
    mov word [di],3130h
    add di,2
    push es
    push cs
    pop es
    mov cx,254
    xor al,al
    rep stosb
    pop es
    jmp ed_changed
ed_original:
    call ed_snapshot
    movzx bx,byte [ed_index]
    mov al,[weather_ids+bx]
    mov [ed_weather+bx],al
    mov [track],bl
    call original_ids
    mov byte [ed_cache],255
    mov si,initial+0a70h
    mov di,[ed_base]
    mov cx,256
    call copy_local
    jmp ed_changed
ed_sky:
    call ed_snapshot
    movzx bx,byte [ed_index]
    inc byte [ed_weather+bx]
    cmp byte [ed_weather+bx],3
    jb ed_changed
    mov byte [ed_weather+bx],0
    jmp ed_changed
ed_place:
    call ed_group
    movzx bx,byte [si+16]
    add bl,[ed_variant]
    imul si,bx,16
    add si,ed_patterns
    movzx cx,byte [si]
    inc si
    movzx di,byte [ed_cursor]
    cmp di,4
    jb ed_reject
    mov ax,di
    add ax,cx
    cmp ax,256
    ja ed_reject
    call ed_snapshot
    mov [ed_cursor],al
    add di,[ed_base]
    call copy_local
    jmp ed_changed
ed_insert:
    movzx bx,byte [ed_cursor]
    cmp bx,2
    jb ed_reject
    cmp bx,255
    je ed_reject
    mov si,[ed_base]
    cmp byte [si+255],0
    jne ed_reject
    call ed_snapshot
    mov cx,255
    sub cx,bx
    add si,254
    mov di,si
    inc di
    std
    call copy_local
    cld
    mov byte [di],0
    jmp ed_changed
ed_delete:
    movzx bx,byte [ed_cursor]
    cmp bx,4
    jb ed_reject
    cmp bx,255
    je ed_reject
    call ed_snapshot
    mov cx,255
    sub cx,bx
    mov di,[ed_base]
    add di,bx
    mov si,di
    inc si
    call copy_local
    mov byte [di],0
    jmp ed_changed
ed_reject:
    mov byte [ed_error],1
    jmp ed_draw

ed_pending db 0
ed_menu db 'F5 EDIT COURSE '
ed_choice db 'A',0

; Borrow race RAM and the unused tail of the sprite bank until init_state.
original_ids:
    movzx si,byte [track]
    imul si,6
    add si,map0
    call open_asset
    mov dx,initial+0a70h
    mov cx,256
    call read
    mov si,initial+0a70h
    mov cx,256
.check:
    lodsb
    cmp al,200
    ja file_error
    loop .check
    ret

load_course:
    call original_ids
    push ds
    push fs
    pop ds
    mov dx,detail
    mov cx,512
    call read
    pop ds
    mov byte [original],1
    mov byte [ed_cache],255
    mov word [ed_base],initial+0a70h
    movzx bx,byte [track]
    movzx bx,byte [weather_ids+bx]
    jmp make_land
ed_compile:
    mov byte [original],0
    movzx bx,byte [ed_index]
    movzx bx,byte [ed_weather+bx]
make_land:
    push bx
    cmp bl,[ed_cache]
    je .scenery
    imul si,bx,6
    add si,seed0
    call open_asset
    mov dx,initial
    mov cx,470h
    call read
    mov dx,initial+970h
    mov cx,100h
    call read
    cmp byte [original],0
    je .scenery
    xor si,si
.fields:
    movzx bx,byte [seed_fields+si]
    mov al,[fs:detail+si]
    mov [initial+bx],al
    inc si
    cmp si,11
    jb .fields
.scenery:
    pop bx
    push bx
    imul si,bx,6
    add si,scene0
    call open_asset
    call palette
    call load_rows
    pop dx
    cmp dl,[ed_cache]
    je .bake
    mov [ed_cache],dl
    add ax,1000h
    set_sprite_bank
    push ds
    push fs
    pop ds
    mov dx,100h
    mov cx,144*384
    call read
    mov dx,42*504*2
    push_bank
    pop ds
    mov cx,57*384
    call read
    mov ax,cs
    add ax,3000h
    mov ds,ax
    mov dx,BLOCK
    mov cx,55*64
    call read
    pop ds
.bake:
    xor bx,bx
.physics:
    mov si,[ed_base]
    movzx si,byte [bx+si]
    mov ax,si
    mov [initial+0a70h+bx],al
    mov [fs:0f200h+bx],al
    mov al,[ed_flags+si]
    mov [initial+870h+bx],al
%assign y 0
%rep 4
    mov al,[ed_heights+201*y+si]
    mov [initial+470h+256*y+bx],al
%assign y y+1
%endrep
    inc bl
    jnz .physics
    push es
.col:
    movzx si,bl
    movzx si,byte [fs:0f200h+si]
    push ds
    push fs
    pop ds
    cmp si,144
    jb .first
    push_bank
    pop ds
    sub si,144
    imul si,384
    add si,42*504*2
    jmp .paint
.first:
    imul si,384
    add si,100h
.paint:
    mov dx,cs
    add dx,3000h
    imul di,bx,8
    add di,20*STRIDE
    mov bp,4
    call .band
    imul di,bx,8
    mov bp,24
    call .band
    imul di,bx,8
    mov bp,20
    call .band
    pop ds
    inc bx
    cmp bx,296
    jb .col
    pop es
    cmp byte [original],0
    jne decorate
    mov byte [fs:6ah],27
    ret
.band:
    mov es,dx
.row:
    mov cx,8
.pixel:
    lodsb
    test al,al
    jz .skip
    mov [es:di],al
.skip:
    inc di
    loop .pixel
    add di,STRIDE-8
    dec bp
    jnz .row
    add dx,1000h
    ret

movable_rows dw 20*STRIDE,4*STRIDE,12*STRIDE,20*STRIDE,4*STRIDE
; Draw a sparse list of C64 scenery cells. Rows may straddle a bank boundary.
decorate:
    push ds
    push es
    mov ax,cs
    add ax,3000h
    mov ds,ax
    movzx cx,byte [fs:detail+11]
    cmp cx,166
    ja file_error
    mov bp,detail+12
.next:
    test cx,cx
    jz .done
    push cx
    movzx bx,byte [fs:bp]
    shl bx,3
    call .cell
    cmp bx,320
    jae .advance
    add bx,2048
    call .cell
.advance:
    pop cx
    dec cx
    add bp,3
    jmp .next
.done:
    pop es
    pop ds
    ret
.cell:
    movzx si,byte [fs:bp+1]
    cmp si,4
    ja file_error
    mov dx,ds
    test si,si
    jz .offset
    add dx,1000h
    cmp si,4
    jne .offset
    add dx,1000h
.offset:
    shl si,1
    mov di,[cs:movable_rows+si]
    add di,bx
    movzx si,byte [fs:bp+2]
    cmp si,55
    jae file_error
    shl si,6
    add si,BLOCK
    mov es,dx
    mov ah,8
.row:
    mov cx,8
.pixel:
    lodsb
    test al,al
    jz .skip
    mov [es:di],al
.skip:
    inc di
    loop .pixel
    add di,STRIDE-8
    cmp di,BLOCK
    jb .continue
    sub di,BLOCK
    add dx,1000h
    mov es,dx
.continue:
    dec ah
    jnz .row
    ret

ed_preview:
    xor di,di
    mov ax,DARK*257
    mov cx,32000
    rep stosw
    mov di,28*320+7
    mov al,[ed_cursor]
    sub al,19
    movzx si,al
    shl si,3
    mov [scroll],si
    mov ax,cs
    add ax,3000h
    mov bx,24
    call rows
    add ax,1000h
    mov bx,24
    call rows
    add ax,1000h
    mov bx,20
    call rows
    xor bp,bp
    call moving
    mov di,24*320+159
    mov ax,GOLD*257
    mov cx,4
    rep stosw
    mov di,98*320+159
    mov cx,4
    rep stosw
    mov di,10*320+12
    mov si,ed_title
    mov al,GOLD
    call text
    movzx bx,byte [ed_index]
    movzx si,byte [ed_weather+bx]
    imul si,7
    add si,ed_themes
    add di,16
    mov al,CYAN
    call text
    mov di,10*320+248
    mov si,ed_position
    mov al,PALE
    call text
    add di,8
    movzx ax,byte [ed_cursor]
    mov bl,100
    div bl
    push ax
    call number
    pop ax
    mov al,ah
    aam
    push ax
    mov al,ah
    call number
    pop ax
    call number
    mov al,[ed_tool]
    add al,'A'
    mov [ed_caption+1],al
    mov di,107*320+12
    mov si,ed_caption
    mov al,GREEN
    call text
    call ed_group
    mov al,[si+17]
    add al,'0'
    mov [ed_size+5],al
    mov al,[ed_variant]
    add al,'1'
    mov [ed_size],al
    mov al,WHITE
    call text
    mov di,107*320+240
    mov si,ed_size
    mov al,GOLD
    call text
    mov di,125*320+24
    mov si,ed_keys
    mov al,CYAN
    call text
    mov di,139*320+24
    mov si,ed_keys2
    mov al,PALE
    call text
    mov di,153*320+24
    mov si,ed_keys3
    mov al,PALE
    call text
    mov di,167*320+24
    mov si,ed_help
    mov al,PALE
    cmp byte [ed_error],0
    je .help
    mov si,ed_limit
    mov al,RED
.help:
    call text
    mov di,184*320+24
    mov si,ed_keys4
    mov al,GOLD
    call text
    jmp present

; /E uses the same key dispatch, course builder and return path as F5.
ed_script dw 3c00h,'A','4',13,'W','2',13,'Q','3',13
          dw 4700h,5100h,5200h,4d00h,5300h
          dw 4f00h,'A',13,4d00h,13,4700h,5100h,4000h,3f00h
          dw 3d00h,3e00h,27,3f00h
ed_script_ptr dw ed_script
ed_shot db 'EDITOR.VGA',0
ed_report db 'EDIT.BIN',0
ed_again db 0
ed_input:
    cmp byte [testmode],9
    je .test
    jmp bios_key
.test:
    mov si,[ed_script_ptr]
    lodsw
    mov [ed_script_ptr],si
    ret
ed_test_drive:
    cmp byte [ed_again],0
    jne .check
    inc byte [ed_again]
    mov dx,ed_shot
    call dump_screen
    mov dx,ed_report
    call create
    mov [pathhandle],bx
    mov dx,initial+470h
    mov cx,700h
    call write
    call close_asset
    call init_state
    mov word [frame],8000
.loop:
    mov al,127
    call step
    mov bx,[pathhandle]
    push ds
    push fs
    pop ds
    mov dx,40h
    mov cx,4
    call write
    pop ds
    cmp byte [finished],1
    je .done
    dec word [frame]
    jnz .loop
    jmp file_error
.done:
    call install
    jmp exit_race
.check:
    mov bx,[pathhandle]
    mov dx,initial+470h
    mov cx,700h
    call write
    mov dx,ed_weather
    mov cx,1
    call write
    mov ah,3eh
    int 21h
    jmp quit
