; Five 28x22 indexed buttons. The first bank is idle, the second is selected.
focus db 0
action_names dw action_start,action_times,action_editor,action_players,action_name
action_start db 'START',0
action_times db 'RECORDS',0
action_editor db 'EDITOR',0
action_players db 'PLAYERS',0
action_name db 'NAME '
name_digit db '1',0
icon_keys db 'UP DOWN   ENTER',0
icon_file db 'ICON'
icon_num db '0.VGA',0
hud_file db 'HUD'
hud_num db '0.VGA',0

draw_actions:
    xor bx,bx
.button:
    imul si,bx,28*22
    add si,icons
    cmp bl,[focus]
    jne .idle
    add si,5*28*22
.idle:
    imul di,bx,31
    add di,149*320+16
%ifdef AT286
    push ds
    mov ax,cs
    add ax,4000h
    mov ds,ax
%endif
    mov dx,22
.row:
    move_pixels 28
    add di,320-28
    dec dx
    jnz .row
%ifdef AT286
    pop ds
%endif
    inc bx
    cmp bx,5
    jb .button
    mov al,[players]
    add al,'0'
    mov [name_digit],al
    movzx bx,byte [focus]
    shl bx,1
    mov si,[action_names+bx]
    mov di,150*320+184
    mov al,M_GOLD
    call text
    mov si,icon_keys
    mov di,163*320+184
    mov al,M_PALE
    call text
    ret

; Each running total excludes this leg's old split, including after a retry.
series_strip:
    xor bp,bp
.rider:
    mov si,7c5eh
    test bp,bp
    jz .read
    add si,208h
.read:
    call read_clock
    cmp ax,9999
    jne .sum
    dec ax
.sum:
    movzx cx,byte [leg]
    mov si,bp
    shl si,1
    jcxz .show
.add:
    add ax,[splits+si]
    add si,4
    loop .add
.show:
    mov di,96*320+8
    mov cl,RED
    test bp,bp
    jz .left
    mov di,96*320+240
    mov cl,CYAN
.left:
%ifdef AT286
    cmp byte [native],0
    je .labels
    cmp byte [fast],0
    je .labels
    cmp byte [center_dirty],0
    jne .labels
    add di,24
    jmp .total
.labels:
%endif
    push ax
    mov al,28
    mov ah,cl
    call glyph
    mov ax,bp
    add al,29
    mov ah,cl
    call glyph
    add di,8
    pop ax
.total:
    call print_score
    inc bp
    cmp bp,2
    jb .rider
%ifdef AT286
    cmp byte [native],0
    je .slots
    cmp byte [fast],0
    je .slots
    cmp byte [center_dirty],0
    jne .slots
    ret
.slots:
%endif
    xor bx,bx
    mov di,96*320+108
.slot:
    mov al,[sequence+bx]
    inc al
    mov ah,GREEN
    cmp bl,[leg]
    jb .paint
    mov ah,GOLD
    je .current
    mov ah,PALE
    cmp byte [hidden],0
    je .paint
    mov al,27
    jmp .paint
.current:
    push di
    sub di,3
    mov cx,8
.band:
%ifdef AT286
    cmp byte [native],0
    je .indexed
    push ax
    mov al,GOLD
    call planar_plot
    inc di
    call planar_plot
    add di,11
    call planar_plot
    inc di
    call planar_plot
    sub di,13
    pop ax
    jmp .advance
.indexed:
%endif
    mov word [es:di],GOLD*257
    mov word [es:di+12],GOLD*257
%ifdef AT286
.advance:
%endif
    add di,320
    loop .band
    pop di
.paint:
    call glyph
    add di,16
    inc bx
    cmp bx,5
    jb .slot
    ret
