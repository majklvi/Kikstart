; Keyboard and game port A. Keep settings independent of both score formats.
cfg_name db 'KIKCTRL.'
cfg_suffix db 'A',0
cfg_active db 'B'
cfg_data db 'KKC1'
cfg_gen dd 0
key_set db 77,75,72,57,32,30,17,33
joy_owner db 0
joy_limits dw 0,0,0
cfg_crc dw 0
cfg_size equ $-cfg_data
cfg_buf times cfg_size+1 db 0
cfg_defaults db 77,75,72,57,32,30,17,33,0
    dw 0,0,0
key_draft times 8 db 0
joy_draft db 0
joy_edges dw 0,0,0
key_bits db 128,64,16,32,8,4,1,2
key_chars db '  1234567890     WE  YUIO     ASDF HJKL     ZXCVBN '
key_names db 'HOME  ',0,'UP    ',0,'PGUP  ',0,'MINUS ',0,'LEFT  ',0,'PAD 5 ',0,'RIGHT ',0
          db 'PLUS  ',0,'END   ',0,'DOWN  ',0,'PGDN  ',0,'INS   ',0,'DEL   ',0
key_space db 'SPACE',0
key_single db ' ',0

; Return label in SI or carry for a reserved or unsupported key.
key_label:
    mov si,key_space
    cmp al,57
    je .good
    cmp al,71
    jb .short
    cmp al,83
    ja .bad
    movzx si,al
    sub si,71
    imul si,7
    add si,key_names
    jmp .good
.short:
    cmp al,50
    ja .bad
    movzx si,al
    mov ah,[key_chars+si]
    cmp ah,' '
    je .bad
    mov [key_single],ah
    mov si,key_single
.good:
    clc
    ret
.bad:
    stc
    ret

cfg_load:
    mov byte [cfg_suffix],'A'
    call .try
    mov byte [cfg_suffix],'B'
    call .try
    jmp keys_apply
.try:
    mov dx,cfg_name
    mov ax,3d00h
    int 21h
    jc .out
    mov bx,ax
    mov dx,cfg_buf
    mov cx,cfg_size+1
    mov ah,3fh
    int 21h
    pushf
    push ax
    mov ah,3eh
    int 21h
    pop ax
    popf
    jc .out
    cmp ax,cfg_size
    jne .out
    compare32 cfg_buf,'KKC1'
    jne .out
    mov si,cfg_buf
    mov cx,cfg_size-2
    call checksum_block
    cmp dx,[si]
    jne .out
    newer cfg_buf+4,cfg_gen
    jbe .out
    xor bx,bx
.validate:
    mov al,[cfg_buf+8+bx]
    call key_label
    jc .out
    xor di,di
.unique:
    cmp di,bx
    je .next
    cmp al,[cfg_buf+8+di]
    je .out
    inc di
    jmp .unique
.next:
    inc bx
    cmp bx,8
    jb .validate
    cmp byte [cfg_buf+16],2
    ja .out
    cmp byte [cfg_buf+16],0
    je .accept
    mov ax,[cfg_buf+17]
    test ax,ax
    jz .out
    cmp ax,[cfg_buf+19]
    jae .out
    cmp word [cfg_buf+19],4096
    jae .out
    mov ax,[cfg_buf+21]
    dec ax
    cmp ax,4095
    jae .out
.accept:
    mov si,cfg_buf
    mov di,cfg_data
    mov cx,cfg_size
    call copy_local
    mov al,[cfg_suffix]
    mov [cfg_active],al
.out:
    ret

keys_apply:
    push es
    push ds
    pop es
    mov di,bindings
    xor ax,ax
    mov cx,64
    rep stosw
    pop es
    xor si,si
.loop:
    movzx bx,byte [key_set+si]
    mov al,[key_bits+si]
    mov [bindings+bx],al
    inc si
    cmp si,8
    jb .loop
    mov byte [joy_lost],0
    ret

cfg_save:
    mov si,key_draft
    mov di,key_set
    mov cx,15
    call copy_local
    call keys_apply
    increment32 cfg_gen
    mov si,cfg_data
    mov cx,cfg_size-2
    call checksum_block
    mov [cfg_crc],dx
    mov al,[cfg_active]
    xor al,3
    mov [cfg_suffix],al
    mov dx,cfg_name
    xor cx,cx
    mov ah,3ch
    int 21h
    jc .fail
    mov bx,ax
    mov dx,cfg_data
    mov cx,cfg_size
    mov ah,40h
    int 21h
    pushf
    push ax
    mov ah,3eh
    int 21h
    pop ax
    jc .close_error
    popf
    jc .fail
    cmp ax,cfg_size
    jne .fail
    mov al,[cfg_suffix]
    mov [cfg_active],al
    clc
    ret
.close_error:
    popf
.fail:
    stc
    ret

key_focus db 0
key_note dw 0
key_title db 'CONTROLS',0
key_p1 db 'PLAYER 1',0
key_p2 db 'PLAYER 2',0
key_actions db 'GAS  ',0,'BRAKE',0,'LIFT ',0,'JUMP ',0
key_joy db 'F5 JOYSTICK  ',0
key_cal db 'F6 CALIBRATE',0
key_off db 'OFF',0
key_enter db 'ARROWS SELECT   ENTER CHANGE',0
key_save db 'F2 DEFAULTS   F10 SAVE   ESC CANCEL',0
key_prompt db 'PRESS NEW KEY   ESC CANCEL',0
key_invalid db 'RESERVED KEY - CHOOSE ANOTHER',0
key_swapped db 'KEYS SWAPPED',0
key_failure db 'NOT SAVED - ACTIVE IN MEMORY',0
joy_missing db 'CHECK JOYSTICK AND CALIBRATE',0
joy_ready db 'CALIBRATED - F10 TO SAVE',0
joy_centre db 'CENTRE STICK AND PRESS ENTER',0
joy_left db 'HOLD TOP LEFT AND PRESS ENTER',0
joy_right db 'HOLD BOTTOM RIGHT AND PRESS ENTER',0
joy_lost db 0
joy_samples times 6 dw 0

controls_page:
    mov si,key_set
    mov di,key_draft
    mov cx,15
    call copy_local
    mov byte [key_focus],0
    mov word [key_note],0
    cmp byte [joy_lost],0
    je .draw
    mov word [key_note],joy_missing
.draw:
    call key_screen
    mov word [key_note],0
    call controls_read
    cmp ah,1
    je .exit
    cmp ah,44h
    je .save
    cmp ah,3ch
    je .defaults
    cmp ah,3fh
    je .owner
    cmp ah,40h
    je .cal
    cmp ah,48h
    je .up
    cmp ah,50h
    je .down
    cmp ah,4bh
    je .side
    cmp ah,4dh
    je .side
    cmp ah,1ch
    jne .draw
.ask:
    mov word [key_note],key_prompt
    call key_screen
    call controls_read
    mov word [key_note],0
    cmp ah,1
    je .draw
    mov al,ah
    call key_label
    jc .bad
    movzx bx,byte [key_focus]
    xor si,si
.find:
    cmp al,[key_draft+si]
    je .swap
    inc si
    cmp si,8
    jb .find
    jmp .assign
.swap:
    mov dl,[key_draft+bx]
    mov [key_draft+si],dl
    mov word [key_note],key_swapped
.assign:
    mov [key_draft+bx],al
    jmp .draw
.bad:
    mov word [key_note],key_invalid
    jmp .draw
.up:
    mov al,[key_focus]
    dec al
    jmp .wrap
.down:
    mov al,[key_focus]
    inc al
.wrap:
    and al,3
    and byte [key_focus],4
    ; A carry across the column boundary must stay in the same column.
    or [key_focus],al
    jmp .draw
.side:
    xor byte [key_focus],4
    jmp .draw
.defaults:
    mov si,cfg_defaults
    mov di,key_draft
    mov cx,15
    call copy_local
    jmp .draw
.owner:
    inc byte [joy_draft]
    cmp byte [joy_draft],3
    jb .draw
    mov byte [joy_draft],0
    jmp .draw
.cal:
    call joy_calibrate
    jmp .draw
.save:
    cmp byte [joy_draft],0
    je .commit
    cmp word [joy_edges],0
    jne .commit
    mov word [key_note],joy_missing
    jmp .draw
.commit:
    call cfg_save
    jnc .exit
    mov word [key_note],key_failure
    call key_screen
    call controls_read
.exit:
    ret

key_screen:
    call clear_menu
    mov di,44*320+128
    mov si,key_title
    mov al,M_GOLD
    call text
    mov di,59*320+108
    mov si,key_p1
    mov al,M_CYAN
    call text
    mov di,59*320+220
    mov si,key_p2
    mov al,M_CYAN
    call text
    xor bp,bp
.row:
    imul di,bp,13*320
    add di,72*320+24
    imul si,bp,6
    add si,key_actions
    mov al,M_PALE
    call text
    add di,44
    call .cell
    add bp,4
    add di,112
    call .cell
    sub bp,3
    cmp bp,4
    jb .row
    mov di,128*320+16
    mov si,key_joy
    mov al,M_PALE
    call text
    mov si,key_off
    cmp byte [joy_draft],0
    je .label
    mov si,key_p1
    cmp byte [joy_draft],1
    je .label
    mov si,key_p2
.label:
    mov al,M_CYAN
    call text
    mov di,128*320+208
    mov si,key_cal
    mov al,M_PALE
    call text
    mov di,146*320+16
    mov si,[key_note]
    test si,si
    jz .help
    mov al,M_GOLD
    call text
.help:
    mov di,163*320+16
    mov si,key_enter
    mov al,M_WHITE
    call text
    mov di,180*320+16
    mov si,key_save
    mov al,M_PALE
    call text
    jmp present
.cell:
    push di
    mov al,[cs:key_draft+bp]
    call key_label
    movzx bx,byte [key_focus]
    mov al,M_WHITE
    cmp bx,bp
    jne .text
    push di
    sub di,8
    mov al,M_GOLD
    mov ah,al
    mov al,39
    call glyph
    pop di
    mov al,M_GOLD
.text:
    call text
    pop di
    ret

; Read both RC timers in the same polling loop. A disconnected port
; cannot stall the game. Count using identical code at calibration and play.
stick_raw:
    mov dx,201h
    xor bx,bx
    xor si,si
    mov cx,4096
    out dx,al
.poll:
    in al,dx
    test al,3
    jz .done
    mov ah,al
    shr ah,1
    adc bx,0
    shr ah,1
    adc si,0
    loop .poll
    stc
    ret
.done:
    and al,30h
    test bx,bx
    jz .lost
    test si,si
    jz .lost
    clc
    ret
.lost:
    stc
    ret

stick_input:
    cmp byte [joy_owner],0
    je .out
    cmp byte [joy_lost],0
    jne .out
    mov ah,[players]
    cmp [joy_owner],ah
    ja .out
    push ax
    call stick_raw
    jc .lost
    call stick_bits
    pop ax
    and al,dl
.out:
    ret
.lost:
    pop ax
    mov byte [joy_lost],1
    ret

; BX X, SI Y, AL active-low buttons. Use the same bit order as the C64.
stick_bits:
    mov dl,0ffh
    cmp bx,[joy_limits]
    jae .right
    and dl,0fbh
.right:
    cmp bx,[joy_limits+2]
    jbe .lift
    and dl,0f7h
.lift:
    cmp si,[joy_limits+4]
    jb .up
    test al,20h
    jnz .jump
.up:
    and dl,0feh
.jump:
    test al,10h
    jnz .owner
    and dl,0fdh
.owner:
    cmp byte [joy_owner],1
    jne .out
    rol dl,4
.out:
    ret

joy_calibrate:
    mov word [key_note],joy_centre
    xor bp,bp
.next:
    push bp
    call key_screen
    call controls_read
    pop bp
    cmp ah,1
    je .cancel
    cmp ah,1ch
    jne .next
    cmp byte [testmode],16
    je .test
    ; Smooth small timing variations at each calibration point.
    xor di,di
    xor ax,ax
    mov cx,4
.measure:
    push cx
    push ax
    call stick_raw
    pop ax
    pop cx
    jc .bad
    add di,bx
    add ax,si
    loop .measure
    mov bx,di
    mov si,ax
    shr bx,2
    shr si,2
    jmp .store
.test:
    mov bx,[cs:test_axes+bp]
    mov si,[cs:test_axes+bp+2]
.store:
    mov [cs:joy_samples+bp],bx
    mov [cs:joy_samples+bp+2],si
    add bp,4
    mov word [key_note],joy_left
    cmp bp,4
    je .next
    mov word [key_note],joy_right
    cmp bp,8
    je .next
    ; Check both sides of both axes before replacing working thresholds.
    mov ax,[joy_samples]
    mov dx,[joy_samples+2]
    mov bx,ax
    mov si,dx
    sub bx,4
    jb .bad
    sub si,4
    jb .bad
    cmp bx,[joy_samples+4]
    jb .bad
    cmp si,[joy_samples+6]
    jb .bad
    lea bx,[bx+8]
    lea si,[si+8]
    cmp bx,[joy_samples+8]
    ja .bad
    cmp si,[joy_samples+10]
    ja .bad
    mov bx,ax
    add ax,[joy_samples+4]
    add bx,[joy_samples+8]
    add dx,[joy_samples+6]
    shr ax,1
    shr bx,1
    shr dx,1
    mov [joy_edges],ax
    mov [joy_edges+2],bx
    mov [joy_edges+4],dx
    cmp byte [joy_draft],0
    jne .ok
    mov byte [joy_draft],1
.ok:
    mov word [key_note],joy_ready
    ret
.bad:
    mov word [key_note],joy_missing
    ret
.cancel:
    mov word [key_note],0
    ret

controls_read:
    cmp byte [testmode],16
    jne music_key
    mov si,[test_choices]
    lodsb
    mov [test_choices],si
    mov ah,al
    xor al,al
    ret

test_axes dw 100,110,20,30,180,190
test_choices dw test_keys16
test_keys16:
    db 28,25,28,32,80,28,36,80,77,28,23  ; reject P, swap D, assign J and I
    db 63,64,28,28,28,68                  ; joystick 1, calibrate, save
    db 60,1                               ; reset and cancel
    db 63,68                              ; player 2, save
test_result db 'CONTROL.BIN',0
test_view db 'KEYS.VGA',0
test_raw dw 0,0
         db 0,0
test_combined times 6 db 0
test_vectors:
    dw 100,110,30h,59,110,30h,141,110,30h,60,70,30h,140,110,30h
    dw 100,69,30h,100,110,20h,100,110,10h,141,69,0,59,110,0
test_outputs times 20 db 0
controls_test:
    cmp byte [85h],'R'
    jne .start
    call cfg_load
    mov dx,test_result
    store32 test_result,'LOAD'
    call create
    mov [tracehandle],bx
    call .dump
    jmp .close
.start:
    mov dx,test_result
    call create
    mov [tracehandle],bx
    call stick_raw
    setc byte [test_raw+5]
    mov [test_raw],bx
    mov [test_raw+2],si
    mov [test_raw+4],al
    call controls_page
    call .dump
    mov dx,test_view
    call dump_screen
    call controls_page
    call .dump
    mov al,32
    call scan
    mov al,77
    call scan
    call sample
    mov [test_combined],al
    mov al,160
    call scan
    mov al,23
    call scan
    call sample
    mov [test_combined+1],al
    mov al,151
    call scan
    mov al,205
    call scan
    mov al,36
    call scan
    mov al,164
    call scan
    call sample
    mov [test_combined+2],al
    call sample
    mov [test_combined+3],al
    mov al,25
    call scan
    mov al,[event]
    mov [test_combined+4],al
    mov al,75
    call scan
    call sample
    mov [test_combined+5],al
    xor di,di
    call .vectors
    call controls_page
    call .dump
    mov di,10
    call .vectors
    mov bx,[tracehandle]
    mov dx,test_outputs
    mov cx,20
    call write
    mov dx,test_combined
    mov cx,6
    call write
    mov dx,test_raw
    mov cx,6
    call write
    ; Only change RAM for this last reset.
    mov si,cfg_defaults
    mov di,key_set
    mov cx,15
    call copy_local
    call keys_apply
    call .dump
.close:
    mov bx,[tracehandle]
    mov ah,3eh
    int 21h
    jmp quit
.dump:
    mov bx,[tracehandle]
    mov dx,key_set
    mov cx,15
    call write
    mov dx,bindings
    mov cx,128
    jmp write
.vectors:
    mov bp,test_vectors
    mov cx,10
.each:
    mov bx,[cs:bp]
    mov si,[cs:bp+2]
    mov ax,[cs:bp+4]
    call stick_bits
    mov [test_outputs+di],dl
    inc di
    add bp,6
    loop .each
    ret
